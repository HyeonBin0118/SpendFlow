import { expect, it, vi } from 'vitest';
import worker from '../src/index';
import { env } from 'cloudflare:test';

it('인증 요청 한도를 초과하면 DB 처리 전에 중단하고 재시도 시점을 알린다', async () => {
	const limit = vi.fn(async () => ({ success: false }));
	const bindings = { DB: env.DB, AUTH_LIMIT: { limit } };
	for (const path of ['/login', '/api/login', '/api/join', '/api/token', '/api/credentials']) {
		const response = await worker.fetch(
			new Request('https://example.org' + path, {
				method: 'POST',
				headers: { origin: 'https://example.org', 'CF-Connecting-IP': '192.0.2.1' },
			}),
			bindings,
		);
		expect(response.status).toBe(429);
		expect(response.headers.get('Retry-After')).toBe('60');
		expect(response.headers.get('Cache-Control')).toBe('no-store');
	}
	expect(limit).toHaveBeenCalledTimes(5);
	expect(limit).toHaveBeenCalledWith({ key: 'spendflow:auth:192.0.2.1' });
});
it('외부 출처와 문자 수신에는 로그인 한도를 사용하지 않는다', async () => {
	const limit = vi.fn(async () => ({ success: false }));
	const bindings = { DB: env.DB, AUTH_LIMIT: { limit } };
	const post = (path: string) =>
		worker.fetch(new Request('https://example.org' + path, { method: 'POST', headers: { origin: 'https://other.invalid' } }), bindings);
	expect((await post('/api/login')).status).toBe(403);
	expect((await post('/api/sms')).status).toBe(401);
	expect(limit).not.toHaveBeenCalled();
});
