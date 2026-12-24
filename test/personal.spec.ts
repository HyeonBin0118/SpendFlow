import { env, SELF, applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { it, expect, beforeAll, beforeEach } from 'vitest';
import { hashPassword, generateSessionToken, hashSessionToken } from '../src/auth';
const origin = 'https://example.org',
	db = env.DB,
	password = generateSessionToken();
// The rate-limit binding can outlive a test's isolated D1 transaction.
let client = 1;
beforeEach(() => {
	client++;
});
const login = async (email: string, secret = password) => {
	const data = new FormData();
	data.set('email', email);
	data.set('password', secret);
	const res = await SELF.fetch(origin + '/api/login', {
		method: 'POST',
		headers: { origin, 'CF-Connecting-IP': '192.0.2.' + client },
		body: data,
	});
	return res.headers.get('set-cookie')?.split(';')[0] ?? '';
};
const call = (path: string, cookie: string, body?: unknown, source = origin) =>
	SELF.fetch(origin + '/api/' + path, {
		method: body ? 'POST' : 'GET',
		headers: { origin: source, cookie, 'CF-Connecting-IP': '192.0.2.' + client },
		body: JSON.stringify(body),
	});
let master: string;
beforeAll(async () => {
	const migrations = (env as typeof env & { MIGRATIONS: D1Migration[] }).MIGRATIONS;
	await applyD1Migrations(db, migrations.slice(0, 5));
	await db
		.prepare("INSERT INTO users(id,email,password_hash) VALUES('one','one@example.org',?)")
		.bind(await hashPassword(password))
		.run();
	await applyD1Migrations(db, migrations);
	master = await login('one@example.org');
});
it('기존 단일 계정 승격 및 프로필', async () => {
	expect(await (await call('me', master)).json()).toMatchObject({ is_master: 1, members: 1 });
	const data = { name: '나', avatar: '🐻', dark: true, theme: 'green', headline: '' };
	expect((await call('profile', master, data)).status).toBe(200);
	expect(await (await call('me', master)).json()).toMatchObject({ theme: 'green', headline: '', dark: 1 });
	expect((await call('profile', master, { ...data, avatar: 'https://invalid.example' })).status).toBe(400);
	for (const theme of ['#123', '#aa0000;', 'red', 'url(test)', '#12345678']) {
		expect((await call('profile', master, { ...data, theme })).status).toBe(400);
	}
	expect((await call('profile', master, { ...data, theme: '#FfE100' })).status).toBe(200);
	expect(await (await call('me', master)).json()).toMatchObject({ theme: '#FfE100' });
});
it('사용처 시간 메모 생략과 직접 입력 중복 차단', async () => {
	const entry = {
		method: '현금',
		amount: 100001,
		category: '기타',
		date: '2028-02-29',
		key: crypto.randomUUID(),
	};
	expect((await call('manual', '', entry)).status).toBe(401);
	expect((await call('manual', master, entry, 'https://other.example')).status).toBe(403);
	for (const invalid of [{ amount: 0 }, { amount: 1.5 }, { method: '오류' }, { time: '25:33' }, { date: '2026-02-29' }])
		expect((await call('manual', master, { ...entry, ...invalid })).status).toBe(400);
	for (let i = 0; i < 2; i++) expect((await call('manual', master, entry)).status).toBe(200);
	expect(await (await call('transactions?month=2028-02', master)).json()).toMatchObject({
		transactions: [{ method: '현금', merchant: '', memo: '', transaction_time: '', manual: 1 }],
	});
});
it('만료 및 취소된 코드 거절', async () => {
	for (const cancel of [false, true]) {
		const { code } = await (await call('invite', master, {})).json<{ code: string }>();
		if (cancel) await call('invite', master, { cancel: true });
		else await db.prepare("UPDATE invitation SET expires_at='2000-01-01'").run();
		expect((await call('join', '', { username: 'member', password, code })).status).toBe(403);
	}
});
it('초대 동시 가입 1명만 허용, 토큰과 거래 분리', async () => {
	const { code } = await (await call('invite', master, {})).json<{ code: string }>();
	const res = await Promise.all(['person1', 'person2'].map((username) => call('join', '', { code, username, password })));
	expect(res.filter((r) => r.status === 201)).toHaveLength(1);
	const i = res.findIndex((r) => r.status === 201);
	const { token } = await res[i].json<{ token: string }>();
	const member = await login('person' + (i + 1));
	expect(await (await call('me', member)).json()).toMatchObject({ is_master: 0, theme: 'blue' });
	expect((await call('invite', member, {})).status).toBe(403);
	expect((await call('invite', master, {})).status).toBe(409);
	expect((await call('join', '', { code, username: 'person3', password })).status).toBe(403);
	expect(await (await call('transactions?month=2028-02', member)).json()).toMatchObject({ transactions: [] });
	expect(
		await db
			.prepare('SELECT user_id FROM api_tokens WHERE token_hash=?')
			.bind(await hashSessionToken(token))
			.first('user_id'),
	).not.toBe('one');
	expect((await call('token', member, { current: password })).status).toBe(200);
	expect(
		await db
			.prepare('SELECT count(*) n FROM api_tokens WHERE token_hash=? AND revoked_at IS NULL')
			.bind(await hashSessionToken(token))
			.first('n'),
	).toBe(0);
});
it('아이디 변경 전 본인 확인 및 기존 로그인 무효화', async () => {
	const second = await login('one@example.org'),
		newSecret = generateSessionToken();
	const data = { username: 'New.Name', password: newSecret };
	expect((await call('credentials', master, { ...data, current: newSecret })).status).toBe(403);
	expect((await call('credentials', master, { ...data, current: password })).status).toBe(200);
	for (const cookie of [master, second]) expect((await call('me', cookie)).status).toBe(401);
	expect(await login('one@example.org', newSecret)).toBe('');
	expect(await login('new.name', password)).toBe('');
	expect(await (await call('me', await login('new.name', newSecret))).json()).toMatchObject({
		id: 'one',
		is_master: 1,
	});
});
