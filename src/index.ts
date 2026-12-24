import { parseSamsungSMS } from './sms';
import { getUser, handleWeb } from './web';
import { resolveCategory } from './classifier';

interface Env {
	DB: D1Database;
	AUTH_LIMIT: RateLimit;
}

// 토큰을 SHA-256 해시로 변환
async function hashToken(token: string): Promise<string> {
	const data = new TextEncoder().encode(token);
	const hash = await crypto.subtle.digest('SHA-256', data);

	return Array.from(new Uint8Array(hash))
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

async function route(request: Request, env: Env): Promise<Response> {
	const url = new URL(request.url);

	// Check the request origin before consuming a shared login quota.
	if (request.method === 'POST' && ['/api/login', '/login', '/api/join', '/api/credentials', '/api/token'].includes(url.pathname)) {
		if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
		const source = request.headers.get('CF-Connecting-IP') ?? 'local';
		const { success } = await env.AUTH_LIMIT.limit({ key: 'spendflow:auth:' + source });
		if (!success)
			return Response.json({ error: '인증 요청이 많습니다. 1분 후 다시 시도하세요.' }, { status: 429, headers: { 'Retry-After': '60' } });
	}
	// 서버 및 DB 연결 확인
	if (url.pathname === '/health') {
		try {
			await env.DB.prepare('SELECT COUNT(*) FROM users').first();

			return Response.json({
				status: 'success',
				database: 'connected',
			});
		} catch {
			return Response.json(
				{
					status: 'error',
					database: 'disconnected',
				},
				{ status: 500 },
			);
		}
	}

	// 아이폰 문자 수신 API
	if (url.pathname === '/api/sms' && request.method === 'POST') {
		const authorization = request.headers.get('Authorization');

		// 인증 정보 확인
		if (!authorization?.startsWith('Bearer ')) {
			return Response.json(
				{
					error: 'Unauthorized',
				},
				{ status: 401 },
			);
		}

		const token = authorization.slice(7);

		if (!/^[a-f0-9]{64}$/.test(token)) {
			return Response.json(
				{
					error: 'Invalid token',
				},
				{ status: 401 },
			);
		}

		const tokenHash = await hashToken(token);

		// 토큰으로 사용자 식별
		const user = await env.DB.prepare(
			`
                SELECT user_id
                FROM api_tokens
                WHERE token_hash = ?
                AND revoked_at IS NULL
            `,
		)
			.bind(tokenHash)
			.first<{ user_id: string }>();

		if (!user) {
			return Response.json(
				{
					error: 'Invalid token',
				},
				{ status: 401 },
			);
		}

		return ingest(request, env, user.user_id, false);
	}
	if (url.pathname === '/api/replay' && request.method === 'POST') {
		if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
		const user = await getUser(request, env);
		if (!user) return new Response(null, { status: 401 });
		return ingest(request, env, user.id, true);
	}
	return (await handleWeb(request, env)) ?? new Response('Not Found', { status: 404 });
}

async function ingest(request: Request, env: Env, userId: string, manual: boolean) {
	// 문자 내용 가져오기
	let body: { message?: string; confirmedDate?: string };

	try {
		body = await request.json();
	} catch {
		return Response.json(
			{
				error: 'Invalid JSON',
			},
			{ status: 400 },
		);
	}

	if (typeof body?.message !== 'string' || !body.message.trim() || body.message.length > 4000) {
		return Response.json(
			{
				error: 'Invalid message',
			},
			{ status: 400 },
		);
	}

	let transaction;

	try {
		transaction = parseSamsungSMS(body.message);
	} catch {
		return Response.json(
			{
				error: 'Unsupported SMS format',
				retryable: false,
				detail: '저장되지 않았습니다. 원문을 보관하고 형식 지원 후 다시 전송하세요.',
			},
			{ status: 422 },
		);
	}

	const category = await resolveCategory(env.DB, userId, transaction.merchant);

	// 동일한 문자 중복 저장 방지
	const eventId = await hashToken(body.message.replace(/\r\n/g, '\n').trim());

	if (manual && body.confirmedDate !== transaction.transaction_date) {
		return Response.json({ transaction: { ...transaction, category }, preview: true });
	}
	// 데이터베이스 저장
	const result = await env.DB.prepare(
		`
    INSERT INTO transactions (
        id,
        user_id,
        event_id,
        card_company,
        card_last4,
        merchant,
        amount,
        transaction_date,
        transaction_time,
        payment_type,
        installment_months,
        transaction_type,
        category
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, event_id) DO NOTHING
`,
	)
		.bind(
			crypto.randomUUID(),
			userId,
			eventId,
			transaction.card_company,
			transaction.card_last4,
			transaction.merchant,
			transaction.amount,
			transaction.transaction_date,
			transaction.transaction_time,
			transaction.payment_type,
			transaction.installment_months,
			transaction.transaction_type,
			category,
		)
		.run();

	return Response.json({
		status: 'success',
		duplicate: result.meta.changes === 0,
		transaction: {
			...transaction,
			category,
		},
	});
}
export default {
	async fetch(request: Request, env: Env) {
		try {
			const response = await route(request, env);
			response.headers.set('Cache-Control', 'no-store');
			response.headers.set('X-Content-Type-Options', 'nosniff');
			return response;
		} catch {
			const reference = crypto.randomUUID();
			console.error('request_failed', reference);
			return Response.json(
				{ error: 'Temporary error', reference, retryable: true },
				{ status: 503, headers: { 'Cache-Control': 'no-store' } },
			);
		}
	},
};
