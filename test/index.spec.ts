import { editMoney, formatMoneyInput } from '../frontend/src/money';
import { forMonth } from '../src/recurring';
import { getKoreanDate, ledgerTitle } from '../frontend/src/ledgerTitle';
import { monthGrid, adjacentDay, swipeDirection, showEmptyDay } from '../frontend/src/calendarDays';
import { splitLedger } from '../frontend/src/ledger';
import { resolveCategory } from '../src/classifier';
import { periodMonth, spendingPeriod, shiftMonth } from '../src/period';
import { env, SELF, applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { it, expect, beforeAll } from 'vitest';
import { hashPassword, generateSessionToken, hashSessionToken } from '../src/auth';
import { parseSamsungSMS } from '../src/sms';
import { budgetStats, budgetRows, dailyAllowance, type Plan } from '../frontend/src/budget';

import type { Transaction } from '../frontend/src/transaction';
const origin = 'https://example.com';
const db = env.DB;
const password = generateSessionToken();
const bearer = generateSessionToken();
const path = '/api/budget?month=2026-12';
function call(url: string, cookie = '', method = 'GET', body?: unknown, source = origin) {
	return SELF.fetch(origin + url, {
		method,
		headers: { origin: source, cookie },
		body: body instanceof FormData ? body : JSON.stringify(body),
	});
}
async function login(id: string, remember = false, secret = password) {
	const form = new FormData();
	form.set('email', id + '@example.com');
	form.set('password', secret);
	if (remember) form.set('remember', 'on');
	return call('/api/login', '', 'POST', form);
}
let a: string, b: string;
beforeAll(async () => {
	await applyD1Migrations(db, (env as typeof env & { MIGRATIONS: D1Migration[] }).MIGRATIONS);
	for (const id of ['a', 'b']) {
		await db
			.prepare('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)')
			.bind(id, id + '@example.com', await hashPassword(password))
			.run();
	}
	await db
		.prepare("INSERT INTO api_tokens(id,user_id,token_hash) VALUES('1','a',?)")
		.bind(await hashSessionToken(bearer))
		.run();
	a = (await login('a')).headers.get('set-cookie')!.split(';')[0];
	b = (await login('b')).headers.get('set-cookie')!.split(';')[0];
});
it('로그인 유지 및 로그아웃', async () => {
	expect((await login('a', false, generateSessionToken())).status).toBe(401);
	for (const remember of [false, true]) {
		const r = await login('a', remember);
		expect(r.status).toBe(204);
		const header = r.headers.get('set-cookie')!;
		for (const flag of ['HttpOnly', 'SameSite=Lax', 'Secure', 'Max-Age=' + (remember ? 2592000 : 604800)]) expect(header).toContain(flag);
		const cookie = header.split(';')[0];
		expect((await call('/api/me', cookie)).status).toBe(200);
		await call('/logout', cookie, 'POST');
		expect((await call('/api/me', cookie)).status).toBe(401);
	}
});
it('인증과 출처 확인', async () => {
	for (const url of [path, '/api/me', '/api/rules', '/api/transactions']) expect((await call(url)).status).toBe(401);
	expect((await call(path, a, 'PUT', { amount: 3 }, 'https://other.invalid')).status).toBe(403);
	expect((await call('/api/sms', a, 'POST')).status).toBe(401);
});
it('예산 검증과 사용자 및 월 격리', async () => {
	for (const amount of [-1, 0, 1.2, 100000001, '3']) expect((await call(path, a, 'PUT', { amount })).status).toBe(400);
	expect((await call(path + '1', a)).status).toBe(400);
	for (const amount of [30, 500]) {
		expect((await call(path, a, 'PUT', { amount })).status).toBe(200);
		expect(await (await call(path, a)).json()).toMatchObject({ amount });
	}
	expect(await (await call(path, b)).json()).toMatchObject({ amount: null });
	expect(await (await call(path.replace('12', '11'), a)).json()).toMatchObject({ amount: null });
	await call(path, b, 'DELETE');
	expect(await (await call(path, a)).json()).toMatchObject({ amount: 500 });
	await call(path, a, 'DELETE');
	expect(await (await call(path, a)).json()).toMatchObject({ amount: null });
});
const sms = '삼성1234승인 홍*동\n12,000원 3개월\n01/01 13:20 커피';
function send(message: string) {
	return SELF.fetch(origin + '/api/sms', {
		method: 'POST',
		headers: { authorization: 'Bearer ' + bearer },
		body: JSON.stringify({ message }),
	});
}
it('합성 승인·취소 중복 방지와 규칙 격리', async () => {
	expect((await send('미지원')).status).toBe(422);
	for (const msg of [sms, sms.replace('승인', '승인취소')]) {
		expect(await (await send(msg)).json()).toMatchObject({ duplicate: false });
		expect(await (await send(msg.replaceAll('\n', '\r\n'))).json()).toMatchObject({ duplicate: true });
	}
	const url = '/api/transactions?month=' + parseSamsungSMS(sms).transaction_date.slice(0, 7);
	const rows = (await (await call(url, a)).json<{ transactions: { id: string; transaction_type: string }[] }>()).transactions;
	expect(rows.map((r) => r.transaction_type).sort()).toEqual(['approval', 'cancellation']);
	expect(await (await call(url, b)).json()).toMatchObject({ transactions: [] });
	const item = '/api/transactions/' + rows.find((r) => r.transaction_type === 'approval')!.id;
	for (const method of ['PATCH', 'DELETE']) expect((await call(item, b, method, {})).status).toBe(404);
	expect((await call(item, a, 'PATCH', { category: '기타', memo: '기록', remember: true })).status).toBe(200);
	const rule = '/api/rules/' + (await (await call('/api/rules', a)).json<{ rules: { id: string }[] }>()).rules[0].id;
	expect(await (await call('/api/rules', b)).json()).toEqual({ rules: [] });
	for (const method of ['PATCH', 'DELETE']) expect((await call(rule, b, method, { category: '식비' })).status).toBe(404);
	expect((await call(rule, a, 'PATCH', { category: '식비' })).status).toBe(200);
	expect(await (await send(sms.replace('13:20', '13:21'))).json()).toMatchObject({
		transaction: { category: '식비' },
	});
	expect((await call(rule, a, 'DELETE')).status).toBe(200);
	expect((await call(item, a, 'DELETE')).status).toBe(200);
});
it('한국 연도 및 잘못된 문자', () => {
	expect(parseSamsungSMS(sms.replace('01/01', '12/31'), Date.parse('2026-12-31T15:00Z')).transaction_date).toBe('2026-12-31');
	for (const value of ['02/30', '13/01']) expect(() => parseSamsungSMS(sms.replace('01/01', value))).toThrow();
	expect(() => parseSamsungSMS(sms.replace('승인', '승인거절'))).toThrow();
});
it('전체 초과와 별개로 항목별 잔액을 집계 기간의 남은 일수로 나눈다', () => {
	const total = budgetStats('2026-12', '2027-01-26', 300000, 330000, 29);
	expect(total.daily).toBe(0);
	expect(dailyAllowance(100000 - 20000, total.days)).toBe(26666);
	expect(dailyAllowance(0, total.days)).toBe(0);
	expect(dailyAllowance(-5000, total.days)).toBe(0);
	expect(dailyAllowance(20000, 0)).toBeNull();
});
it('윤년과 월말 및 예산 소진', () => {
	const stats = (today: string, spent = 90) => budgetStats('2028-02', today, 100, spent);
	expect(stats('2028-01-31')).toMatchObject({ days: 29, status: '소진 임박' });
	expect(stats('2028-02-29')).toMatchObject({ days: 1, daily: 10 });
	expect(stats('2028-03-01').daily).toBeNull();
	expect(stats('2028-02-15', 101)).toMatchObject({ daily: 0, status: '예산 초과' });
});

it('문자 재등록 미리보기와 단축어 중복 검사', async () => {
	const message = sms.replace('3개월', '일시불');
	const url = '/api/replay';
	expect((await call(url, '', 'POST', { message })).status).toBe(401);
	expect((await call(url, a, 'POST', { message }, 'https://other.invalid')).status).toBe(403);
	expect(await (await call(url, a, 'POST', { message })).json()).toMatchObject({ preview: true });
	const confirmedDate = parseSamsungSMS(message).transaction_date;
	expect(await (await call(url, a, 'POST', { message, confirmedDate })).json()).toMatchObject({
		duplicate: false,
	});
	expect(await (await send(message)).json()).toMatchObject({ duplicate: true });
	expect(await (await call(url, b, 'POST', { message, confirmedDate })).json()).toMatchObject({
		duplicate: false,
	});
});
it('다른 탭에서 계정이 바뀌면 저장 거부', async () => {
	const res = await SELF.fetch(origin + path, {
		method: 'PUT',
		headers: { origin, cookie: b, 'X-SpendFlow-User': 'a' },
		body: JSON.stringify({ amount: 999 }),
	});
	expect(res.status).toBe(401);
});
it('만료된 세션은 사용 불가', async () => {
	const token = generateSessionToken();
	await db
		.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES('expired','a',?,'2000-01-01T00:00:00.000Z')")
		.bind(await hashSessionToken(token))
		.run();
	expect((await call(path, 'session=' + token)).status).toBe(401);
});

it('취소 거절과 모호한 복수 거래는 기록하지 않음', () => {
	for (const message of [
		sms.replace('승인', '승인취소 거절'),
		sms + '\n' + sms,
		sms.replace('3개월', '0개월'),
		sms.replace('13:20', '24:00'),
		sms.replace('12,000', '1,20'),
	])
		expect(() => parseSamsungSMS(message)).toThrow();
});
it('동시 전송에도 한 건만 저장하고 폐기한 토큰 거부', async () => {
	const message = sms.replace('13:20', '13:25');
	const responses = await Promise.all([send(message), send(message)]);
	const values = await Promise.all(responses.map((r) => r.json<{ duplicate: boolean }>()));
	expect(values.filter((v) => !v.duplicate)).toHaveLength(1);
	const revoked = generateSessionToken();
	await db
		.prepare("INSERT INTO api_tokens(id,user_id,token_hash,revoked_at) VALUES('revoked','a',?,CURRENT_TIMESTAMP)")
		.bind(await hashSessionToken(revoked))
		.run();
	expect(
		(
			await SELF.fetch(origin + '/api/sms', {
				method: 'POST',
				headers: { authorization: 'Bearer ' + revoked },
				body: JSON.stringify({ message }),
			})
		).status,
	).toBe(401);
});

it('월간 소비 기준일, 연말 경계, 예산 잔여일', () => {
	const period = spendingPeriod('2026-12', 29);
	expect(period.start).toBe('2026-12-29');
	expect(period.end).toBe('2027-01-28');
	expect(period.contains('2026-12-28')).toBe(false);
	expect(period.contains('2027-01-29')).toBe(false);
	expect(periodMonth('2027-01-28', 29)).toBe('2026-12');
	expect(budgetStats('2026-12', '2027-01-27', 100, 20, 29)).toMatchObject({ days: 2, daily: 40 });
	expect(budgetStats('2026-12', '2027-01-29', 100, 20, 29).days).toBe(0);
	expect(spendingPeriod('2028-02', 1).dates.length).toBe(29);
	expect(spendingPeriod('2027-02', 29).start).toBe('2027-02-28');
	expect(spendingPeriod('2028-02', 31).start).toBe('2028-02-29');
});
it('모든 기준일에 대해 윤년과 평년의 각 날짜가 정확히 한 기간에 속함', () => {
	for (let day = 1; day <= 31; day++) {
		const dates = [];
		for (let offset = 0; offset < 24; offset++) {
			const month = shiftMonth('2027-01', offset);
			const period = spendingPeriod(month, day);
			expect(periodMonth(period.start, day)).toBe(month);
			expect(periodMonth(period.end, day)).toBe(month);
			dates.push(...period.dates);
		}
		expect(dates.length).toBe(731);
		expect(new Set(dates).size).toBe(731);
	}
});
it('월간 시작일 검증 및 계정 격리', async () => {
	const set = (cookie: string, day: unknown) => call('/api/cycle', cookie, 'POST', { day });
	expect((await set('', 29)).status).toBe(401);
	for (const invalid of [0, 32, 1.5, '29', null]) expect((await set(a, invalid)).status).toBe(400);
	expect((await set(a, 29)).status).toBe(200);
	expect(await (await call('/api/me', a)).json()).toMatchObject({ cycle_start: 29 });
	expect(await (await call('/api/me', b)).json()).toMatchObject({ cycle_start: 1 });
	expect((await set(a, 1)).status).toBe(200);
});
it('메뉴 설정은 계정별로 저장하며 고정 메뉴는 숨길 수 없음', async () => {
	const change = (cookie: string, key: string, hidden: unknown) => call('/api/navigation', cookie, 'POST', { key, hidden });
	const read = async (cookie: string) => (await call('/api/me', cookie)).json();
	expect((await change('', 'calendar', true)).status).toBe(401);
	for (const key of ['dashboard', 'settings', '__proto__', 'history.extra']) expect((await change(a, key, true)).status).toBe(400);
	expect((await change(a, 'calendar', 'true')).status).toBe(400);
	for (const key of [
		'calendar',
		'history',
		'analysis',
		'theme',
		'logout',
		'monthly',
		'today',
		'average',
		'totalMeter',
		'totalDaily',
		'groupDaily',
		'incomeTotal',
		'netIncome',
	])
		expect((await change(a, key, true)).status).toBe(200);
	expect((await change(a, 'netIncome', false)).status).toBe(200);
	expect((await change(a, 'history', false)).status).toBe(200);
	expect((await change(a, 'today', false)).status).toBe(200);
	expect((await change(a, 'groupDaily', false)).status).toBe(200);
	expect(await read(a)).toMatchObject({
		hidden_menus: {
			calendar: true,
			history: false,
			analysis: true,
			theme: true,
			logout: true,
			monthly: true,
			today: false,
			average: true,
			totalMeter: true,
			totalDaily: true,
			groupDaily: false,
			incomeTotal: true,
			netIncome: false,
		},
	});
	expect(((await read(b)) as { hidden_menus: object }).hidden_menus).toEqual({});
});
const planPath = (month = '2026-12') => '/api/plans?month=' + month;
it('대시보드 순서, 제거, 다시 추가 및 사용자 격리', async () => {
	const save = (dashboard: unknown) => call('/api/navigation', a, 'POST', { dashboard });
	for (const invalid of [['recent', 'recent'], ['logout'], ['__proto__'], null, {}, 'calendar'])
		expect((await save(invalid)).status).toBe(400);
	for (const dashboard of [
		['calendar', 'today', 'budget'],
		[],
		['today', 'monthly', 'recent', 'average', 'calendar', 'budget', 'categories'],
	]) {
		expect((await save(dashboard)).status).toBe(200);
		expect(await (await call('/api/me', a)).json()).toMatchObject({ dashboard });
		expect(await (await call('/api/me', b)).json()).toMatchObject({ dashboard: null });
	}
});
it('표시 이름과 그래프 색상을 개인별로 저장하며 분류 키를 유지함', async () => {
	const edit = (displayName: string, color: string) =>
		call(planPath(), a, 'POST', { action: 'edit', name: '주유비', displayName, color, emoji: '🚘' });
	expect((await edit('자동차 연료', '#ace321')).status).toBe(200);
	expect((await edit('식비', '#ace321')).status).toBe(409);
	expect((await edit('자동차 연료', 'url(test)')).status).toBe(400);
	expect((await call(planPath(), a, 'POST', { name: '자동차 연료' })).status).toBe(409);
	expect(await (await call(planPath(), a)).json()).toMatchObject({
		names: { 주유비: '자동차 연료' },
		colors: { 주유비: '#ace321' },
		emojis: { 주유비: '🚘' },
	});
	const other = await (await call(planPath(), b)).json<Plan>();
	expect(other.names).toEqual({});
	expect(other.colors).toEqual({});
	expect(await resolveCategory(db, 'a', 'GS칼텍스')).toBe('주유비');
});
it('카테고리 추가, 이모지 변경, 삭제 후 기존 내역 유지 및 복원', async () => {
	const name = '반려동물';
	const save = (cookie: string, action: string, emoji = '', target = name) =>
		call(planPath(), cookie, 'POST', { name: target, action, emoji });
	const get = async (cookie: string) => (await call(planPath(), cookie)).json<Plan>();
	expect((await save('', 'add')).status).toBe(401);
	expect((await save(a, 'add', '🐶')).status).toBe(200);
	expect((await save(a, 'add', '🐶')).status).toBe(409);
	expect((await save(b, 'archive')).status).toBe(404);
	expect((await get(b)).custom).not.toContain(name);
	expect((await save(a, 'emoji', '🐱🐱')).status).toBe(400);
	expect((await save(a, 'emoji', '👩🏽‍⚕️')).status).toBe(200);
	expect((await get(a)).emojis?.[name]).toBe('👩🏽‍⚕️');
	const entry = {
		date: '2027-03-01',
		amount: 5000,
		category: name,
		method: '계좌이체',
		key: crypto.randomUUID(),
	};
	expect((await call('/api/manual', a, 'POST', entry)).status).toBe(200);
	expect((await save(a, 'archive')).status).toBe(200);
	expect((await get(a)).custom).not.toContain(name);
	expect((await get(a)).archived).toContain(name);
	expect((await call('/api/manual', a, 'POST', { ...entry, key: crypto.randomUUID() })).status).toBe(400);
	const rows = (await (await call('/api/transactions?month=2027-03', a)).json<{ transactions: Transaction[] }>()).transactions;
	const row = rows.find((t) => t.category === name)!;
	expect(row.amount).toBe(5000);
	expect((await call('/api/transactions/' + row.id, a, 'PATCH', { memo: '보존' })).status).toBe(200);
	expect((await save(a, 'restore')).status).toBe(200);
	expect((await get(a)).emojis?.[name]).toBe('👩🏽‍⚕️');
	expect((await save(a, 'archive', '', '미분류')).status).toBe(400);
});
it('기본 카테고리 삭제와 복원이 해당 계정의 자동 분류에만 적용됨', async () => {
	const change = (action: string) => call(planPath(), a, 'POST', { name: '주유비', action });
	expect((await change('archive')).status).toBe(200);
	expect(await resolveCategory(db, 'a', 'GS칼텍스')).toBe('미분류');
	expect(await resolveCategory(db, 'b', 'GS칼텍스')).toBe('주유비');
	expect((await change('restore')).status).toBe(200);
	expect(await resolveCategory(db, 'a', 'GS칼텍스')).toBe('주유비');
});
const planOf = async (cookie: string, month?: string) => (await call(planPath(month), cookie)).json<Plan>();
const food = {
	id: crypto.randomUUID(),
	title: '식생활비',
	amount: 500000,
	icon: '🍚',
	categories: ['식비', '카페'],
};
const car = {
	id: crypto.randomUUID(),
	title: '자동차',
	amount: 300000,
	icon: '🚗',
	categories: ['주유비', '차량 유지비'],
};
it('반복 예산, 한 달 예외, 이전 달 보존, 반복 종료', async () => {
	const save = async (month: string, recurring: boolean, items: Plan['items']) => {
		const { version } = await planOf(a, month);
		expect((await call(planPath(month), a, 'POST', { version, recurring, items })).status).toBe(200);
	};
	await save('2026-12', true, [food, car]);
	expect((await planOf(a, '2026-11')).items).toEqual([]);
	expect((await planOf(a, '2027-01')).items).toEqual([food, car]);
	await save('2027-01', false, [food]);
	expect((await planOf(a, '2027-01')).items).toEqual([food]);
	expect((await planOf(a, '2027-02')).items).toEqual([food, car]);
	await save('2027-02', true, []);
	expect((await planOf(a, '2027-03')).items).toEqual([]);
	expect((await planOf(a)).items).toEqual([food, car]);
	expect((await planOf(b)).items).toEqual([]);
});
it('예산 중복 연결, 비인가, 교차 출처 및 오래된 수정 차단', async () => {
	const data = { items: [food], recurring: false, version: (await planOf(a)).version };
	const save = (items: Plan['items']) => call(planPath(), a, 'POST', { ...data, items });
	expect((await call(planPath())).status).toBe(401);
	expect((await call(planPath(), a, 'POST', data, 'https://other.example')).status).toBe(403);
	expect((await save([food, { ...car, categories: ['카페'] }])).status).toBe(400);
	expect((await save([{ ...food, amount: 0 }])).status).toBe(400);
	expect((await save([food])).status).toBe(200);
	expect((await save([car])).status).toBe(409);
});
it('개인 카테고리와 거래별 예산 지정', async () => {
	const name = '공과금';
	const utility = { ...car, categories: [name] };
	expect((await call(planPath(), a, 'POST', { name })).status).toBe(200);
	expect((await planOf(b)).custom).toEqual([]);
	const data = { items: [food, utility], version: (await planOf(a)).version, recurring: false };
	expect((await call(planPath(), b, 'POST', data)).status).toBe(400);
	expect((await call(planPath(), a, 'POST', data)).status).toBe(200);
	const entry = {
		amount: 1000,
		method: '현금',
		date: '2026-12-31',
		merchant: '관리사무소',
		category: name,
		key: crypto.randomUUID(),
	};
	expect((await call('/api/manual', b, 'POST', entry)).status).toBe(400);
	expect((await call('/api/manual', a, 'POST', entry)).status).toBe(200);
	const rows = async () => (await (await call('/api/transactions?month=2026-12', a)).json<{ transactions: Transaction[] }>()).transactions;
	const path = '/api/transactions/' + (await rows()).find((t) => t.merchant === '관리사무소')!.id;
	expect((await call(path, a, 'PATCH', { budget_override: crypto.randomUUID() })).status).toBe(400);
	expect((await call(path, a, 'PATCH', { budget_override: food.id, category: name, remember: true })).status).toBe(200);
	expect(
		budgetRows(
			data.items,
			(await rows()).filter((t) => t.merchant === '관리사무소'),
		).rows[0].spent,
	).toBe(1000);
	expect((await rows()).find((t) => t.merchant === '관리사무소')!.category).toBe(name);
	expect((await call(path, a, 'PATCH', { budget_override: null })).status).toBe(200);
	expect(
		budgetRows(
			data.items,
			(await rows()).filter((t) => t.merchant === '관리사무소'),
		).rows[1].spent,
	).toBe(1000);
});
it('기존 월 예산과 마이그레이션 호환', async () => {
	await call('/api/budget?month=2026-10', a, 'PUT', { amount: 123456 });
	expect((await planOf(a, '2026-10')).legacy).toBe(123456);
});
it('카테고리 묶음, 취소, 미지정, 거래별 예외를 각 한 번만 합산', () => {
	const tx = (category: string, amount: number, budget_override: string | null = null) =>
		({
			category,
			amount: Math.abs(amount),
			transaction_type: amount < 0 ? 'cancellation' : 'approval',
			budget_override,
		}) as Transaction;
	const { rows, unassigned } = budgetRows(
		[food, car],
		[
			tx('카페', 15000),
			tx('식비', 8000),
			tx('카페', -3000),
			tx('주유비', 5000),
			tx('기타', 500),
			tx('카페', 100, 'none'),
			tx('카페', 900, car.id),
		],
	);
	expect(rows.map((g) => g.spent)).toEqual([20000, 5900]);
	expect(unassigned.spent).toBe(600);
});

it('수입 등록, 중복 방지, 사용자 격리, 수정과 삭제', async () => {
	const entry = {
		kind: 'income',
		category: '급여',
		date: '2027-04-15',
		amount: 3000000,
		method: '계좌이체',
		key: crypto.randomUUID(),
		memo: '첫 급여',
	};
	const url = '/api/transactions?month=2027-04';
	for (const invalid of [{ kind: 'unknown' }, { method: '카드' }, { amount: -1 }, { category: '' }, { category: '가'.repeat(31) }]) {
		expect((await call('/api/manual', a, 'POST', { ...entry, ...invalid })).status).toBe(400);
	}
	for (let i = 0; i < 2; i++) expect((await call('/api/manual', a, 'POST', entry)).status).toBe(200);
	const { transactions } = await (await call(url, a)).json<{ transactions: Transaction[] }>();
	expect(transactions).toHaveLength(1);
	const row = transactions[0];
	expect(row).toMatchObject({ is_income: 1, category: '급여', amount: 3000000 });
	expect(await (await call(url, b)).json()).toMatchObject({ transactions: [] });
	const item = '/api/transactions/' + row.id;
	for (const verb of ['PATCH', 'DELETE']) expect((await call(item, b, verb, { memo: 'x' })).status).toBe(404);
	for (const invalid of [{ budget_override: 'none' }, { remember: true }]) expect((await call(item, a, 'PATCH', invalid)).status).toBe(400);
	expect((await call(item, a, 'PATCH', { category: '부수입', memo: '수정', budget_override: null })).status).toBe(200);
	expect(await (await call(url, a)).json()).toMatchObject({
		transactions: [{ category: '부수입', memo: '수정', is_income: 1 }],
	});
	const mixed: Transaction[] = [
		row,
		{ ...row, is_income: 0, amount: 9000 },
		{ ...row, is_income: 0, amount: 1000, transaction_type: 'cancellation' },
	];
	expect(splitLedger(mixed)).toMatchObject({ income: 3000000, spent: 8000, net: 2992000 });
	expect(budgetRows([{ id: 'a', icon: '', title: '예산', categories: ['급여'], amount: 50000 }], mixed).rows[0].spent).toBe(8000);
	expect((await call(item, a, 'DELETE')).status).toBe(200);
	expect(await (await call(url, a)).json()).toMatchObject({ transactions: [] });
});

it('수입 카테고리 개인화, 지출과 분리, 삭제 후 과거 내역 유지와 복원', async () => {
	const name = '상여금';
	const change = async (action: string, extra = {}) =>
		(await call(planPath(), a, 'POST', { kind: 'income', action, name, ...extra })).status;
	const catalog = async (cookie: string) => (await call(planPath(), cookie)).json<Plan>();
	const add = async (cookie: string, kind = 'income') =>
		(
			await call('/api/manual', cookie, 'POST', {
				kind,
				category: name,
				amount: 50000,
				method: '현금',
				date: '2027-05-10',
				key: crypto.randomUUID(),
			})
		).status;
	expect(await add(a)).toBe(400);
	expect(await change('add')).toBe(200);
	expect(await change('edit', { displayName: '성과급', color: '#11aaff', emoji: '🏆' })).toBe(200);
	const plan = await catalog(a);
	expect(plan.custom).not.toContain(name);
	expect(plan.income).toMatchObject({
		custom: [name],
		names: { 상여금: '성과급' },
		colors: { 상여금: '#11aaff' },
		emojis: { 상여금: '🏆' },
	});
	expect((await catalog(b)).income?.custom).not.toContain(name);
	expect(await add(b)).toBe(400);
	expect(await add(a, 'expense')).toBe(400);
	expect(await add(a)).toBe(200);
	expect(await change('archive')).toBe(200);
	expect(await add(a)).toBe(400);
	const { transactions } = await (await call('/api/transactions?month=2027-05', a)).json<{ transactions: Transaction[] }>();
	expect(transactions).toHaveLength(1);
	const path = '/api/transactions/' + transactions[0].id;
	expect((await call(path, a, 'PATCH', { memo: '보존' })).status).toBe(200);
	expect((await call(path, a, 'PATCH', { category: '식비' })).status).toBe(400);
	expect(await change('restore')).toBe(200);
	expect(await add(a)).toBe(200);
	expect(await change('archive', { name: '기타 수입' })).toBe(400);
	expect(await change('add', { name: '식비' })).toBe(200);
	expect(await change('archive', { name: '식비' })).toBe(200);
	expect((await catalog(a)).archived).not.toContain('식비');
});

it('날짜 이동은 연도와 윤년 경계를 넘고 세로 스크롤과 짧은 터치를 무시한다', () => {
	expect(adjacentDay('2026-12-31', 1)).toBe('2027-01-01');
	expect(adjacentDay('2028-03-01', -1)).toBe('2028-02-29');
	expect(adjacentDay('2027-03-01', -1)).toBe('2027-02-28');
	expect(swipeDirection(-70, 10)).toBe(1);
	expect(swipeDirection(70, 10)).toBe(-1);
	expect(swipeDirection(-70, 95)).toBe(0);
	expect(swipeDirection(12, -2)).toBe(0);
});
it('무지출은 켜진 경우 승인 지출이 없는 오늘까지 표시', () => {
	const days = new Set(['2026-12-10']);
	const visible = (day: string, enabled = true) => showEmptyDay(enabled, day, '2026-12-12', days);
	expect(visible('2026-12-10')).toBe(false);
	expect(visible('2026-12-11', false)).toBe(false);
	expect(visible('2026-12-12')).toBe(true);
	expect(visible('2026-12-13')).toBe(false);
});
it('화면 색상은 사용자별로 저장하고 메뉴 설정과 독립적으로 관리', async () => {
	const value = {
		showEmpty: true,
		highlight: false,
		expense: '#aabbcc',
		income: '#11EE23',
		empty: '#bbbbbb',
		high: '#ff0000',
	};
	const save = (cookie: string, calendarStyle: unknown) => call('/api/navigation', cookie, 'POST', { calendarStyle });
	expect((await save('', value)).status).toBe(401);
	for (const bad of [null, {}, { ...value, expense: 'red' }, { ...value, showEmpty: 1 }, { ...value, bad: 'x' }])
		expect((await save(a, bad)).status).toBe(400);
	expect((await save(a, value)).status).toBe(200);
	await call('/api/navigation', a, 'POST', { key: 'average', hidden: false });
	expect(await (await call('/api/me', a)).json()).toMatchObject({
		calendarStyle: value,
		hidden_menus: { average: false },
	});
	expect(await (await call('/api/me', b)).json()).not.toHaveProperty('calendarStyle');
});

it('고정 지출은 계정별 저장, 숨김, 수정, 삭제 및 메뉴와 독립', async () => {
	const item = { name: '넷플릭스', icon: 'netflix', day: 14, amount: 17000 };
	const data = { enabled: true, legend: false, items: [item, { ...item, icon: '🎧', day: 31, amount: null }] };
	const save = (cookie: string, recurring: unknown) => call('/api/navigation', cookie, 'POST', { recurring });
	expect((await save('', data)).status).toBe(401);
	for (const invalid of [
		{ day: 0 },
		{ day: 32 },
		{ amount: -1 },
		{ icon: 'https://bad' },
		{ icon: 'data:image/svg+xml;base64,xxx' },
		{ name: '' },
		{ icon: '🎧🎧' },
	])
		expect((await save(a, { ...data, items: [{ ...item, ...invalid }] })).status).toBe(400);
	expect((await save(a, data)).status).toBe(200);
	await call('/api/navigation', a, 'POST', { key: 'average', hidden: true });
	expect(await (await call('/api/me', a)).json()).toMatchObject({ recurring: data, hidden_menus: { average: true } });
	expect(await (await call('/api/me', b)).json()).not.toHaveProperty('recurring');
	const changed = { enabled: false, legend: true, items: [] };
	expect((await save(a, changed)).status).toBe(200);
	expect(await (await call('/api/me', a)).json()).toMatchObject({ recurring: changed });
});
it('짧은 달의 일정은 말일에 모으고 숨길 때 원본을 보존', () => {
	const item = { name: '카드', icon: 'shinhan', day: 31, amount: null };
	const settings = { enabled: true, legend: false, items: [item, { ...item, day: 29 }] };
	expect(forMonth(settings, 28).get(28)).toHaveLength(2);
	expect(forMonth(settings, 29).get(29)).toHaveLength(2);
	expect(forMonth({ ...settings, enabled: false }, 31).size).toBe(0);
	expect(forMonth(settings, 31).get(31)).toEqual([item]);
});
it('창 제목은 한국 시간으로 월과 해가 바뀌면 갱신된다', () => {
	expect(ledgerTitle(getKoreanDate(Date.parse('2026-12-31T14:59:59Z')))).toBe('12월 가계부');
	expect(ledgerTitle(getKoreanDate(Date.parse('2026-12-31T15:00:00Z')))).toBe('1월 가계부');
	expect(ledgerTitle(getKoreanDate(Date.parse('2028-02-29T15:00:00Z')))).toBe('3월 가계부');
});

it('달력은 앞뒤 빈칸만 인접 월 날짜로 채우고 연도 경계와 윤년을 처리한다', () => {
	const dec = monthGrid(2026, 11).days;
	expect(dec.filter((d) => d.outside).map((d) => d.day)).toEqual([29, 30, 1, 2]);
	expect(monthGrid(2027, 0).days[0]).toEqual({ day: 27, outside: true });
	expect(monthGrid(2024, 2).days[4]).toEqual({ day: 29, outside: true });
	expect(monthGrid(2026, 1).days).toHaveLength(28);
	expect(monthGrid(2026, 7).days).toHaveLength(42);
	for (let m = 0; m < 12; m++) {
		const { days, lastDay } = monthGrid(2026, m);
		expect(days.length % 7).toBe(0);
		expect(days.filter((d) => !d.outside).map((d) => d.day)).toEqual(Array.from({ length: lastDay }, (_, i) => i + 1));
	}
});

it('월간 금액 색상은 계정별로 저장되고 초기화해도 달력 설정이 유지된다', async () => {
	const save = (monthlyColor: unknown) => call('/api/navigation', a, 'POST', { monthlyColor });
	for (const invalid of ['red', '#111', false, 1]) expect((await save(invalid)).status).toBe(400);
	expect((await save('#ffcc22')).status).toBe(200);
	const recurring = {
		enabled: true,
		legend: true,
		items: ['kakaobank', 'baemin'].map((icon) => ({ name: icon, icon, day: 10, amount: null })),
	};
	expect((await call('/api/navigation', a, 'POST', { recurring })).status).toBe(200);
	expect(await (await call('/api/me', a)).json()).toMatchObject({ monthlyColor: '#ffcc22', recurring });
	expect(await (await call('/api/me', b)).json()).not.toHaveProperty('monthlyColor');
	expect((await save(null)).status).toBe(200);
	expect(await (await call('/api/me', a)).json()).toMatchObject({ monthlyColor: null, recurring });
});

it('금액 입력 중 쉼표를 붙이고 저장용 정수와 빈 값을 구분한다', () => {
	let text = '';
	for (const digit of '1000000000') {
		const r = editMoney(text, text + digit, text.length + 1, 'insertText', 10);
		expect(r.caret).toBe(r.text.length);
		text = r.text;
	}
	expect(text).toBe('1,000,000,000');
	expect(editMoney('', '1,234,567', 9, 'insertFromPaste', 9)).toEqual({ text: '1,234,567', amount: 1234567, caret: 9 });
	expect(editMoney(text, '', 0, 'deleteContentBackward', 10)).toEqual({ text: '', amount: null, caret: 0 });
	for (const value of ['1.25', '-123', '1e3', '1234567890'])
		expect(editMoney('', value, value.length, 'insertFromPaste', 9).amount).toBeNull();
});
it('금액 중간에서 입력하거나 쉼표 양쪽에서 삭제해도 편집 위치가 유지된다', () => {
	expect(editMoney('1,234', '1,9234', 3, 'insertText', 9)).toEqual({ text: '19,234', amount: 19234, caret: 3 });
	expect(editMoney('12,345', '12345', 2, 'deleteContentBackward', 9)).toEqual({ text: '1,345', amount: 1345, caret: 2 });
	expect(editMoney('12,345', '12345', 2, 'deleteContentForward', 9)).toEqual({ text: '1,245', amount: 1245, caret: 3 });
});

it('금액 칸은 빈 값과 0을 구분하고 네 자리부터 천 단위 쉼표를 표시한다', () => {
	expect([null, 0, 999, 1000, 10000, 1234567, 1000000000].map(formatMoneyInput)).toEqual([
		'', '0', '999', '1,000', '10,000', '1,234,567', '1,000,000,000',
	]);
});
