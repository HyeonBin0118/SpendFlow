import { validRecurring } from './recurring';
import { validCalendar } from './calendarStyle';
import { displayOptions, validLayout } from './navigation';
import { hashPassword, verifyPassword, generateSessionToken, hashSessionToken } from './auth';
import { validCategory } from './plans';

const fail = (error: string, status = 400) => Response.json({ error }, { status });
const success = () => Response.json({ ok: true });
type Account = { id: string; is_master: number };
const validInvite = 'slot=1 AND code_hash=? AND expires_at>? AND (SELECT COUNT(*) FROM users)=1';
const idPattern = /^[a-z0-9_.-]{4,32}$/;

export async function personal(request: Request, db: D1Database, user: Account | null, path: string) {
	if (request.method !== 'POST') return fail('잘못된 요청입니다.', 405);
	if (request.headers.get('Origin') !== new URL(request.url).origin) return fail('허용되지 않은 요청입니다.', 403);
	if (!user && path !== '/api/join') return fail('로그인이 필요합니다.', 401);
	if (Number(request.headers.get('Content-Length')) > 110000) return fail('입력이 너무 큽니다.');
	const body = await request.json<Record<string, unknown>>().catch(() => null);
	if (!body || typeof body !== 'object') return fail('입력을 확인하세요.');
	const field = (key: string) => (typeof body[key] === 'string' ? body[key].trim() : '');
	const username = field('username').toLowerCase();
	const password = body.password;
	if (path === '/api/join' || path === '/api/credentials') {
		if (!idPattern.test(username) || typeof password !== 'string' || password.length < 12 || password.length > 256 || !password.trim())
			return fail('아이디 형식과 비밀번호 길이를 확인하세요.');
	}
	if (path === '/api/join') {
		const code = await hashSessionToken(field('code'));
		const invalid = () => fail('초대코드가 만료되었거나 사용할 수 없습니다.', 403);
		if (
			!(await db
				.prepare('SELECT slot FROM invitation WHERE ' + validInvite)
				.bind(code, new Date().toISOString())
				.first())
		)
			return invalid();
		const id = crypto.randomUUID();
		const token = generateSessionToken();
		const name = field('name') || username;
		if (name.length > 30) return fail('이름은 30자 이내로 입력하세요.');
		const passwordHash = await hashPassword(password as string);
		// 한 트랜잭션에서 인원 및 유효기간 재검사 후 실제 생성된 계정에만 토큰 지급
		const [created] = await db.batch([
			db
				.prepare(
					'INSERT INTO users(id,email,username,password_hash,display_name) SELECT ?,?,?,?,? FROM invitation WHERE ' +
						validInvite +
						' ON CONFLICT(username) DO NOTHING',
				)
				.bind(id, id + '@invite.invalid', username, passwordHash, name, code, new Date().toISOString()),
			db
				.prepare('INSERT INTO api_tokens(id,user_id,token_hash) SELECT ?,id,? FROM users WHERE id=?')
				.bind(crypto.randomUUID(), await hashSessionToken(token), id),
			db.prepare('DELETE FROM invitation WHERE EXISTS(SELECT 1 FROM users WHERE id=?)').bind(id),
		]);
		if (!created.meta.changes) return fail('초대코드 또는 아이디를 확인하세요.', 409);
		return Response.json({ token }, { status: 201 });
	}
	if (!user) return fail('로그인이 필요합니다.', 401);
	if (path === '/api/invite') {
		if (!user.is_master) return fail('마스터만 초대할 수 있습니다.', 403);
		if (body.cancel === true) {
			await db.prepare('DELETE FROM invitation WHERE slot=1').run();
			return success();
		}
		const code = generateSessionToken().slice(0, 32);
		const expires = new Date(Date.now() + 86400000).toISOString();
		const result = await db
			.prepare('INSERT OR REPLACE INTO invitation(slot,code_hash,expires_at) SELECT 1,?,? WHERE (SELECT COUNT(*) FROM users)=1')
			.bind(await hashSessionToken(code), expires)
			.run();
		if (!result.meta.changes) return fail('이미 두 명이 사용 중입니다.', 409);
		return Response.json({ code, expires });
	}
	if (path === '/api/credentials' || path === '/api/token') {
		const account = await db.prepare('SELECT password_hash FROM users WHERE id=?').bind(user.id).first<{ password_hash: string }>();
		if (
			!account?.password_hash ||
			typeof body.current !== 'string' ||
			body.current.length > 256 ||
			!(await verifyPassword(body.current, account.password_hash))
		)
			return fail('현재 비밀번호가 올바르지 않습니다.', 403);
		if (path === '/api/token') {
			const token = generateSessionToken();
			const [added] = await db.batch([
				db
					.prepare('INSERT INTO api_tokens(id,user_id,token_hash) SELECT ?,id,? FROM users WHERE id=? AND password_hash=?')
					.bind(crypto.randomUUID(), await hashSessionToken(token), user.id, account.password_hash),
				db
					.prepare(
						'UPDATE api_tokens SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND token_hash<>? AND revoked_at IS NULL AND EXISTS(SELECT 1 FROM users WHERE id=? AND password_hash=?)',
					)
					.bind(user.id, await hashSessionToken(token), user.id, account.password_hash),
			]);
			if (!added.meta.changes) return fail('다시 로그인하세요.', 401);
			return Response.json({ token });
		}
		const replacement = await hashPassword(password as string);
		const [changed] = await db.batch([
			db
				.prepare(
					'UPDATE users SET username=?,password_hash=? WHERE id=? AND password_hash=? AND NOT EXISTS(SELECT 1 FROM users WHERE username=? AND id<>?)',
				)
				.bind(username, replacement, user.id, account.password_hash, username, user.id),
			db
				.prepare('DELETE FROM sessions WHERE user_id=? AND EXISTS(SELECT 1 FROM users WHERE id=? AND password_hash=?)')
				.bind(user.id, user.id, replacement),
		]);
		if (!changed.meta.changes) return fail('사용할 수 없는 아이디이거나 계정이 변경됐습니다.', 409);
		return success();
	}
	if (path === '/api/navigation') {
		if ('recurring' in body) {
			if (!validRecurring(body.recurring)) return fail('고정 지출 설정을 확인하세요.');
			await db
				.prepare("UPDATE users SET hidden_menus=json_set(hidden_menus,'$.recurring',json(?)) WHERE id=?")
				.bind(JSON.stringify(body.recurring), user.id)
				.run();
			return success();
		}
		if ('calendarStyle' in body) {
			if (!validCalendar(body.calendarStyle)) return fail('달력 색상과 표시 설정을 확인하세요.');
			await db
				.prepare("UPDATE users SET hidden_menus=json_set(hidden_menus,'$.calendarStyle',json(?)) WHERE id=?")
				.bind(JSON.stringify(body.calendarStyle), user.id)
				.run();
			return success();
		}
		if ('monthlyColor' in body) {
			const color = body.monthlyColor;
			if (color !== null && (typeof color !== 'string' || !/^#[a-f0-9]{6}$/i.test(color))) return fail('월간 소비 금액 색상을 확인하세요.');
			await db.prepare("UPDATE users SET hidden_menus=json_set(hidden_menus,'$.monthlyColor',?) WHERE id=?").bind(color, user.id).run();
			return success();
		}
		if ('dashboard' in body) {
			if (!validLayout(body.dashboard)) return fail('대시보드 구성을 확인하세요.');
			await db.prepare('UPDATE users SET dashboard=? WHERE id=?').bind(JSON.stringify(body.dashboard), user.id).run();
			return success();
		}
		const { key, hidden } = body;
		if (typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(displayOptions, key) || typeof hidden !== 'boolean')
			return fail('메뉴 설정을 확인하세요.');
		await db
			.prepare('UPDATE users SET hidden_menus=json_set(hidden_menus,?,json(?)) WHERE id=?')
			.bind('$.' + key, JSON.stringify(hidden), user.id)
			.run();
		return success();
	}
	if (path === '/api/cycle') {
		const day = body.day;
		if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 31) return fail('시작일은 1일부터 31일까지 선택하세요.');
		await db.prepare('UPDATE users SET cycle_start=? WHERE id=?').bind(day, user.id).run();
		return success();
	}
	if (path === '/api/dark' && typeof body.dark === 'boolean') {
		await db.prepare('UPDATE users SET dark=? WHERE id=?').bind(Number(body.dark), user.id).run();
		return success();
	}
	if (path === '/api/profile') {
		const name = field('name'),
			headline = field('headline'),
			theme = field('theme'),
			avatar = field('avatar');
		if (
			!name ||
			name.length > 30 ||
			headline.length > 60 ||
			(!['blue', 'green', 'purple', 'pink', 'orange', 'sky', 'brown', 'gray'].includes(theme) && !/^#[a-f0-9]{6}$/i.test(theme)) ||
			typeof body.dark !== 'boolean'
		)
			return fail('프로필 설정을 확인하세요.');
		if (
			avatar.length > 90000 ||
			!(/^[\p{Extended_Pictographic}]$/u.test(avatar) || /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(avatar))
		)
			return fail('사진 또는 이모지를 다시 선택하세요.');
		await db
			.prepare('UPDATE users SET display_name=?,headline=?,theme=?,avatar=?,dark=? WHERE id=?')
			.bind(name, headline, theme, avatar, Number(body.dark), user.id)
			.run();
		return success();
	}
	if (path !== '/api/manual') return fail('잘못된 요청입니다.');
	const income = body.kind === 'income';
	if (body.kind !== undefined && body.kind !== 'expense' && !income) return fail('거래 종류를 확인하세요.');
	const date = field('date'),
		time = field('time'),
		category = field('category'),
		method = field('method'),
		merchant = field('merchant'),
		memo = field('memo'),
		amount = body.amount;
	if (
		!/^\d{4}-\d\d-\d\d$/.test(date) ||
		date < '1900-01-01' ||
		date > '9999-12-31' ||
		!Number.isFinite(Date.parse(date)) ||
		new Date(date).toISOString().slice(0, 10) !== date ||
		(time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) ||
		merchant.length > 100 ||
		memo.length > 500 ||
		(income ? !!merchant || !(await validCategory(db, user.id, category, true)) : !(await validCategory(db, user.id, category))) ||
		!(income ? ['현금', '계좌이체'] : ['현금', '카드', '계좌이체']).includes(method) ||
		typeof amount !== 'number' ||
		!Number.isSafeInteger(amount) ||
		amount < 1 ||
		amount > 1000000000 ||
		!/^[-a-f0-9]{36}$/.test(field('key'))
	)
		return fail('금액과 날짜, 입력값을 확인하세요.');
	await db
		.prepare(
			"INSERT INTO transactions(id,user_id,event_id,card_company,merchant,amount,transaction_date,transaction_time,payment_type,category,memo,method,manual,is_income) VALUES(?,?,?,'',?,?,?,?,'lump_sum',?,?,?,1,?) ON CONFLICT(user_id,event_id) DO NOTHING",
		)
		.bind(crypto.randomUUID(), user.id, 'manual:' + field('key'), merchant, amount, date, time, category, memo, method, Number(income))
		.run();
	return success();
}
