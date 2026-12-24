import { incomeTypes } from './income';
import { categories } from './classifier';

type Group = { id: string; title: string; icon: string; amount: number; categories: string[] };
const fail = (error: string, status = 400) => Response.json({ error }, { status });
export async function validCategory(db: D1Database, userId: string, name: string, income = false) {
	const table = income ? 'income_categories' : 'custom_categories';
	const row = await db
		.prepare(`SELECT archived FROM ${table} WHERE user_id=? AND name COLLATE BINARY=?`)
		.bind(userId, name)
		.first<{ archived: number }>();
	return row ? !row.archived : (income ? incomeTypes : categories).includes(name);
}
const revisionSQL = 'SELECT COALESCE(MAX(revision),0) AS version FROM budget_plans WHERE user_id=?';
export async function readPlan(db: D1Database, userId: string, month: string) {
	const row = await db
		.prepare(
			`
 SELECT month,recurring,items FROM budget_plans
 WHERE user_id=? AND (month=? OR (recurring=1 AND month<?))
 ORDER BY month DESC,revision DESC LIMIT 1`,
		)
		.bind(userId, month, month)
		.first<{ month: string; recurring: number; items: string }>();
	// 기존 단일 예산이 설정된 달은 명시적으로 전환하기 전까지 보존한다.
	const legacy =
		row?.month === month
			? null
			: await db
					.prepare('SELECT amount FROM monthly_budgets WHERE user_id=? AND month=?')
					.bind(userId, month)
					.first<number>('amount');
	return {
		items: (legacy || !row ? [] : JSON.parse(row.items)) as Group[],
		legacy,
		source: legacy ? month : (row?.month ?? null),
		recurring: !legacy && !!row?.recurring,
	};
}
async function readCategories(db: D1Database, id: string, income: boolean) {
	const table = income ? 'income_categories' : 'custom_categories';
	const defaults = income ? incomeTypes : categories;
	const preferences = (
		await db
			.prepare(
				`SELECT name, emoji, archived, display_name, color FROM ${table} WHERE user_id=? ORDER BY name`,
			)
			.bind(id)
			.all<{ name: string; emoji: string; archived: number; display_name: string; color: string }>()
	).results;
	const custom = preferences
		.filter((row) => !row.archived && !defaults.includes(row.name))
		.map((row) => row.name);
	const archived = preferences.filter((row) => row.archived).map((row) => row.name);
	const emojis = Object.fromEntries(
		preferences.filter((row) => row.emoji).map((row) => [row.name, row.emoji]),
	);
	const names = Object.fromEntries(
		preferences.filter((row) => row.display_name).map((row) => [row.name, row.display_name]),
	);
	const colors = Object.fromEntries(
		preferences.filter((row) => row.color).map((row) => [row.name, row.color]),
	);

	return { preferences, catalog: { custom, archived, emojis, names, colors } };
}
export async function handlePlans(request: Request, db: D1Database, id: string) {
	const url = new URL(request.url);
	const month = url.searchParams.get('month') ?? '';
	if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return fail('잘못된 월입니다.');
	if (request.method === 'GET') {
		const version = await db.prepare(revisionSQL).bind(id).first<number>('version');

		const expense = await readCategories(db, id, false);
		const income = await readCategories(db, id, true);
		return Response.json({
			...(await readPlan(db, id, month)),
			...expense.catalog,
			income: income.catalog,
			version,
		});
	}
	if (request.method !== 'POST') return fail('지원하지 않는 요청입니다.', 405);
	if (request.headers.get('Origin') !== url.origin) return fail('요청 출처를 확인하세요.', 403);
	const data = await request
		.json<{
			kind?: string;
			name?: string;
			action?: string;
			emoji?: string;
			displayName?: string;
			color?: string;
			items?: Group[];
			recurring?: boolean;
			version?: number;
		}>()
		.catch(() => null);
	if (!data) return fail('입력을 확인하세요.');
	if (data.kind !== undefined && data.kind !== 'income' && data.kind !== 'expense')
		return fail('종류를 확인하세요.');
	const income = data.kind === 'income';
	if (income && data.name === undefined) return fail('수입 카테고리를 확인하세요.');
	const table = income ? 'income_categories' : 'custom_categories';
	const defaults = income ? incomeTypes : categories;
	const {
		preferences,
		catalog: { custom, archived },
	} = await readCategories(db, id, income);
	if (data.name !== undefined) {
		const name =
			typeof data.name === 'string'
				? income && data.action && data.action !== 'add'
					? data.name
					: data.name.normalize('NFKC').trim()
				: '';
		const { action = 'add', emoji = '' } = data;
		const existing = preferences.find((row) => row.name === name);
		const limit = income ? 30 : 16;
		if (!name || name.length > limit || /[\x00-\x1f]/.test(name) || (name === '전체' && !existing))
			return fail(`중복되지 않는 1~${limit}자 이름을 입력하세요.`);
		if (
			typeof emoji !== 'string' ||
			emoji.length > 48 ||
			(emoji &&
				!/^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u.test(
					emoji,
				))
		)
			return fail('이모지 한 개를 입력하세요.');
		const builtin = defaults.includes(name);
		const display =
			data.displayName === undefined
				? existing?.display_name || name
				: typeof data.displayName === 'string'
					? data.displayName.normalize('NFKC').trim()
					: '';
		const color = data.color ?? existing?.color ?? '';
		if (typeof color !== 'string' || (color !== '' && !/^#[0-9a-f]{6}$/i.test(color)))
			return fail('배경색을 확인하세요.');
		if (action === 'add' || action === 'edit') {
			if (!display || display.length > limit || /[\x00-\x1f]/.test(display) || display === '전체')
				return fail(`이름은 1~${limit}자로 입력하세요.`);
			const reserved = [
				...defaults.filter((c) => c !== name),
				...preferences.filter((row) => row.name !== name).flatMap((row) => [row.name, row.display_name]),
			];
			if (
				reserved.some(
					(other) =>
						other.toLowerCase() === display.toLowerCase() || other.toLowerCase() === name.toLowerCase(),
				)
			)
				return fail('이미 사용 중이거나 삭제된 카테고리 이름입니다.', 409);
		}
		if (action !== 'add') {
			if (!builtin && !preferences.some((row) => row.name === name))
				return fail('카테고리를 찾을 수 없습니다.', 404);
			if (action === 'archive' && name === (income ? '기타 수입' : '미분류'))
				return fail('기본 대체 항목은 삭제할 수 없습니다.');
			if (action === 'edit') {
				await db
					.prepare(
						`INSERT INTO ${table}(user_id,name,emoji,display_name,color) VALUES(?,?,?,?,?) ON CONFLICT(user_id,name) DO UPDATE SET emoji=excluded.emoji, display_name=excluded.display_name, color=excluded.color`,
					)
					.bind(id, name, emoji, display === name ? '' : display, color)
					.run();
			} else if (action === 'emoji') {
				await db
					.prepare(
						`INSERT INTO ${table}(user_id,name,emoji) VALUES(?,?,?) ON CONFLICT(user_id,name) DO UPDATE SET emoji=excluded.emoji`,
					)
					.bind(id, name, emoji)
					.run();
			} else if (action === 'archive' || action === 'restore') {
				await db
					.prepare(
						`INSERT INTO ${table}(user_id,name,archived) VALUES(?,?,?) ON CONFLICT(user_id,name) DO UPDATE SET archived=excluded.archived`,
					)
					.bind(id, name, Number(action === 'archive'))
					.run();
			} else return fail('잘못된 요청입니다.');
			return Response.json({ name });
		}
		if (builtin) return fail('기본 카테고리입니다. 삭제한 항목은 설정에서 복원하세요.');
		const result = await db
			.prepare(`INSERT OR IGNORE INTO ${table}(user_id,name,emoji,color) VALUES(?,?,?,?)`)
			.bind(id, name, emoji, color)
			.run();
		return result.meta.changes ? Response.json({ name }) : fail('이미 있는 카테고리입니다.', 409);
	}
	const { items, recurring, version } = data;
	if (
		!Array.isArray(items) ||
		typeof recurring !== 'boolean' ||
		typeof version !== 'number' ||
		!Number.isSafeInteger(version)
	)
		return fail('예산 설정을 확인하세요.');
	const allowed = new Set([...categories, ...custom, ...archived]),
		used = new Set<string>(),
		titles = new Set<string>(),
		ids = new Set<string>();
	const clean: Group[] = [];
	for (const g of items) {
		if (
			!g ||
			typeof g.id !== 'string' ||
			!/^[-a-f0-9]{36}$/.test(g.id) ||
			ids.has(g.id) ||
			typeof g.title !== 'string' ||
			!g.title.trim() ||
			g.title.length > 30 ||
			titles.has(g.title.trim().toLowerCase()) ||
			typeof g.icon !== 'string' ||
			!g.icon ||
			g.icon.length > 12 ||
			!Number.isSafeInteger(g.amount) ||
			g.amount < 1 ||
			g.amount > 100000000 ||
			!Array.isArray(g.categories) ||
			!g.categories.length
		)
			return fail('제목, 금액, 연결할 카테고리를 확인하세요.');
		for (const c of g.categories) {
			if (!allowed.has(c) || used.has(c)) return fail('카테고리는 한 예산에만 연결할 수 있습니다.');
			used.add(c);
		}
		ids.add(g.id);
		titles.add(g.title.trim().toLowerCase());
		clean.push({ id: g.id, title: g.title.trim(), icon: g.icon, amount: g.amount, categories: g.categories });
	}
	// 같은 달만 적용하는 예외와 반복 기준을 분리한다. 다른 기기에서 먼저 바뀌면 덮어쓰지 않는다.
	const result = await db
		.prepare(
			`INSERT OR REPLACE INTO budget_plans(user_id,month,recurring,items)
 SELECT ?,?,?,? WHERE (${revisionSQL})=?`,
		)
		.bind(id, month, Number(recurring), JSON.stringify(clean), id, version)
		.run();
	if (!result.meta.changes)
		return fail('다른 화면에서 예산이 변경됐습니다. 새로고침 후 다시 시도하세요.', 409);
	return Response.json({ ok: true });
}
