import { periodMonth } from './period';
import { handlePlans, readPlan, validCategory } from './plans';
import { personal } from './personal';
import { normalizeMerchant } from './classifier';

import { verifyPassword, generateSessionToken, hashSessionToken } from './auth';

interface Env {
	DB: D1Database;
}

// 로그인 사용자 확인
export async function getUser(request: Request, env: Env) {
	const cookie = request.headers.get('Cookie') ?? '';

	const token = cookie
		.split(';')
		.map((value) => value.trim())
		.find((value) => value.startsWith('session='))
		?.slice(8);

	if (!token || !/^[a-f0-9]{64}$/.test(token)) {
		return null;
	}

	const hash = await hashSessionToken(token);

	const user = await env.DB.prepare(
		`
        SELECT users.id, users.email, users.display_name, users.is_master,users.username,users.cycle_start
        FROM sessions
        JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = ?
        AND sessions.expires_at > ?
    `,
	)
		.bind(hash, new Date().toISOString())
		.first<{
			id: string;
			cycle_start: number;
			email: string;
			display_name: string;
			is_master: number;
			username: string | null;
		}>();
	const expected = request.headers.get('X-SpendFlow-User');
	return expected && expected !== user?.id ? null : user;
}

// 웹 요청 처리
export async function handleWeb(request: Request, env: Env): Promise<Response | null> {
	const url = new URL(request.url);
	const secure = url.protocol === 'https:' ? '; Secure' : '';

	// 외부 사이트의 폼 요청 차단
	if (
		request.method === 'POST' &&
		['/login', '/api/login', '/logout'].includes(url.pathname) &&
		request.headers.get('Origin') !== url.origin
	) {
		return new Response('Forbidden', { status: 403 });
	}

	if (['/api/login', '/login'].includes(url.pathname) && request.method === 'POST') {
		let form: FormData;
		try {
			form = await request.formData();
		} catch {
			return new Response(null, { status: 400 });
		}
		const lifetime = (form.get('remember') === 'on' ? 30 : 7) * 86400;

		const email = String(form.get('email') ?? '')
			.trim()
			.toLowerCase();

		const password = String(form.get('password') ?? '');

		if (!email || !password || email.length > 254 || password.length > 256) {
			return new Response(null, { status: 401 });
		}

		const user = await env.DB.prepare(
			`
            SELECT id, password_hash
            FROM users
            WHERE username = ?1 OR (username IS NULL AND email = ?1)
        `,
		)
			.bind(email)
			.first<{
				id: string;
				password_hash: string;
			}>();

		if (!user?.password_hash || !(await verifyPassword(password, user.password_hash))) {
			return new Response(null, { status: 401 });
		}

		const token = generateSessionToken();
		const hash = await hashSessionToken(token);

		const expires = new Date(Date.now() + lifetime * 1000).toISOString();

		const session = await env.DB.prepare(
			`
            INSERT INTO sessions (
                id, user_id, token_hash, expires_at
            )
            SELECT ?, id, ?, ? FROM users WHERE id=? AND password_hash=?
        `,
		)
			.bind(crypto.randomUUID(), hash, expires, user.id, user.password_hash)
			.run();
		if (!session.meta.changes) return new Response(null, { status: 401 });

		return new Response(null, {
			status: url.pathname === '/api/login' ? 204 : 303,
			headers: {
				Location: '/',
				'Cache-Control': 'no-store',
				'Set-Cookie': `session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${lifetime}${secure}`,
			},
		});
	}

	// 로그아웃
	if (url.pathname === '/logout' && request.method === 'POST') {
		const cookie = request.headers.get('Cookie') ?? '';

		const token = cookie
			.split(';')
			.map((value) => value.trim())
			.find((value) => value.startsWith('session='))
			?.slice(8);

		if (token && /^[a-f0-9]{64}$/.test(token)) {
			const hash = await hashSessionToken(token);

			await env.DB.prepare(
				`
                DELETE FROM sessions
                WHERE token_hash = ?
            `,
			)
				.bind(hash)
				.run();
		}

		return new Response(null, {
			status: 303,
			headers: {
				Location: '/',
				'Cache-Control': 'no-store',
				'Set-Cookie': `session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`,
			},
		});
	}
	if (
		[
			'/api/join',
			'/api/credentials',
			'/api/profile',
			'/api/cycle',
			'/api/navigation',
			'/api/invite',
			'/api/token',
			'/api/dark',
			'/api/manual',
		].includes(url.pathname)
	) {
		return personal(
			request,
			env.DB,
			url.pathname === '/api/join' ? null : await getUser(request, env),
			url.pathname,
		);
	}
	if (url.pathname === '/api/plans') {
		const user = await getUser(request, env);
		if (!user) return new Response(null, { status: 401 });
		return handlePlans(request, env.DB, user.id);
	}
	if (url.pathname === '/api/rules' || url.pathname.startsWith('/api/rules/')) {
		const user = await getUser(request, env);
		if (!user) return new Response(null, { status: 401 });
		if (request.method === 'GET' && url.pathname === '/api/rules') {
			const { results } = await env.DB.prepare(
				'SELECT id, merchant, category FROM merchant_rules WHERE user_id=? ORDER BY merchant',
			)
				.bind(user.id)
				.all();
			return Response.json({ rules: results });
		}
		const match = url.pathname.match(/^\/api\/rules\/([^/]+)$/);
		if (!match || !['PATCH', 'DELETE'].includes(request.method)) return new Response(null, { status: 405 });
		if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
		let statement;
		if (request.method === 'DELETE') {
			statement = env.DB.prepare('DELETE FROM merchant_rules WHERE user_id=? AND id=?').bind(
				user.id,
				match[1],
			);
		} else {
			const body = await request.json<{ category?: string }>().catch(() => null);
			if (
				!body?.category ||
				typeof body.category !== 'string' ||
				!(await validCategory(env.DB, user.id, body.category))
			)
				return new Response(null, { status: 400 });
			statement = env.DB.prepare(
				'UPDATE merchant_rules SET category=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=? AND id=?',
			).bind(body.category, user.id, match[1]);
		}
		const result = await statement.run();
		return Response.json({ updated: !!result.meta.changes }, { status: result.meta.changes ? 200 : 404 });
	}
	// React용 사용자 정보 조회 API
	if (url.pathname === '/api/me' && request.method === 'GET') {
		const user = await getUser(request, env);

		if (!user) {
			return Response.json({ error: 'Unauthorized' }, { status: 401 });
		}

		const profile = await env.DB.prepare(
			'SELECT headline,theme,avatar,dark,hidden_menus,dashboard FROM users WHERE id=?',
		)
			.bind(user.id)
			.first<{
				headline: string;
				theme: string;
				avatar: string;
				dark: number | null;
				hidden_menus: string;
				dashboard: string | null;
			}>();
		const { calendarStyle, recurring, monthlyColor, ...hiddenMenus } = JSON.parse(profile?.hidden_menus ?? '{}');
		const seats = user.is_master
			? await env.DB.prepare(
					'SELECT count(*) AS members,(SELECT expires_at FROM invitation WHERE slot=1) AS expires FROM users',
				).first()
			: null;
		return Response.json(
			{
				...user,
				email: user.username || user.email,
				...profile,
				dashboard: JSON.parse(profile?.dashboard ?? 'null'),
				hidden_menus: hiddenMenus,
				recurring,
				monthlyColor,
				calendarStyle,
				...seats,
			},
			{
				headers: {
					'Cache-Control': 'no-store',
				},
			},
		);
	}

	// React용 결제 내역 조회 API
	if (url.pathname === '/api/transactions' && request.method === 'GET') {
		const user = await getUser(request, env);

		if (!user) {
			return Response.json({ error: 'Unauthorized' }, { status: 401 });
		}

		const currentMonth = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 7);

		const month = url.searchParams.get('month') ?? currentMonth;

		if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
			return Response.json({ error: 'Invalid month' }, { status: 400 });
		}

		const { results } = await env.DB.prepare(
			`
    SELECT
        id,
        merchant,
        amount,
        category,
        card_company,
        card_last4,
        transaction_date,
        transaction_time,
        transaction_type,
        payment_type,
        installment_months,method,manual,memo,budget_override,is_income
    FROM transactions
    WHERE user_id = ?
    AND transaction_date >= ? AND transaction_date < ?
    ORDER BY transaction_date DESC,
             transaction_time DESC
`,
		)
			.bind(user.id, `${month}-01`, `${month}-32`)
			.all();

		return Response.json(
			{
				month,
				transactions: results,
			},
			{
				headers: {
					'Cache-Control': 'no-store',
				},
			},
		);
	}

	// 월간 예산 조회 및 수정 API
	if (url.pathname === '/api/budget' && ['GET', 'PUT', 'DELETE'].includes(request.method)) {
		const user = await getUser(request, env);

		if (!user) {
			return Response.json({ error: 'Unauthorized' }, { status: 401 });
		}

		const month = url.searchParams.get('month');

		if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
			return Response.json({ error: 'Invalid month' }, { status: 400 });
		}

		// 예산 조회
		if (request.method === 'GET') {
			const budget = await env.DB.prepare(
				`
            SELECT amount
            FROM monthly_budgets
            WHERE user_id = ?
            AND month = ?
        `,
			)
				.bind(user.id, month)
				.first<{ amount: number }>();

			return Response.json(
				{
					month,
					amount: budget?.amount ?? null,
				},
				{
					headers: {
						'Cache-Control': 'no-store',
					},
				},
			);
		}

		// 외부 사이트의 수정 요청 차단
		if (request.headers.get('Origin') !== url.origin) {
			return Response.json({ error: 'Forbidden' }, { status: 403 });
		}

		// 예산 설정 해제
		if (request.method === 'DELETE') {
			await env.DB.prepare(
				`
            DELETE FROM monthly_budgets
            WHERE user_id = ?
            AND month = ?
        `,
			)
				.bind(user.id, month)
				.run();

			return Response.json({
				status: 'success',
			});
		}

		// 예산 설정 및 변경
		let body: { amount?: number };

		try {
			body = await request.json();
		} catch {
			return Response.json({ error: 'Invalid JSON' }, { status: 400 });
		}

		const amount = body?.amount;

		if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0 || amount > 100000000) {
			return Response.json({ error: 'Invalid budget amount' }, { status: 400 });
		}

		await env.DB.prepare(
			`
        INSERT INTO monthly_budgets (
            id,
            user_id,
            month,
            amount
        )
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id, month)
        DO UPDATE SET
            amount = excluded.amount,
            updated_at = CURRENT_TIMESTAMP
    `,
		)
			.bind(crypto.randomUUID(), user.id, month, amount)
			.run();

		return Response.json({
			status: 'success',
			month,
			amount,
		});
	}

	// 결제 내역 수정 및 삭제 API
	const transactionMatch = url.pathname.match(/^\/api\/transactions\/([^/]+)$/);

	if (transactionMatch && ['PATCH', 'DELETE'].includes(request.method)) {
		// 로그인 확인
		const user = await getUser(request, env);

		if (!user) {
			return Response.json({ error: 'Unauthorized' }, { status: 401 });
		}

		// 외부 사이트의 수정 요청 차단
		if (request.headers.get('Origin') !== url.origin) {
			return Response.json({ error: 'Forbidden' }, { status: 403 });
		}

		const transactionId = transactionMatch[1];

		// 본인의 결제 내역인지 확인
		const transaction = await env.DB.prepare(
			`
        SELECT id, merchant, category, memo,transaction_date,budget_override,is_income
        FROM transactions
        WHERE id = ?
        AND user_id = ?
    `,
		)
			.bind(transactionId, user.id)
			.first<{
				id: string;
				merchant: string;
				transaction_date: string;
				is_income: number;
				budget_override: string | null;
				category: string;
				memo: string;
			}>();

		if (!transaction) {
			return Response.json({ error: 'Transaction not found' }, { status: 404 });
		}

		// 결제 내역 삭제
		if (request.method === 'DELETE') {
			await env.DB.prepare(
				`
            DELETE FROM transactions
            WHERE id = ?
            AND user_id = ?
        `,
			)
				.bind(transactionId, user.id)
				.run();

			return Response.json({
				status: 'success',
			});
		}

		// 결제 내역 수정
		let body: {
			category?: string;
			memo?: string;
			remember?: boolean;
			budget_override?: string | null;
		};

		try {
			body = await request.json();
		} catch {
			return Response.json({ error: 'Invalid JSON' }, { status: 400 });
		}

		if (!body || typeof body !== 'object') {
			return Response.json({ error: 'Invalid data' }, { status: 400 });
		}

		const category = body.category ?? transaction.category;

		const memo = body.memo ?? transaction.memo;

		if (transaction.is_income && (body.remember || body.budget_override != null))
			return Response.json({ error: '수입 항목을 확인하세요.' }, { status: 400 });
		if (
			typeof category !== 'string' ||
			((category !== transaction.category || body.remember === true) &&
				!(await validCategory(env.DB, user.id, category, !!transaction.is_income)))
		) {
			return Response.json({ error: 'Invalid category' }, { status: 400 });
		}

		if (typeof memo !== 'string' || memo.length > 500) {
			return Response.json({ error: 'Invalid memo' }, { status: 400 });
		}

		const override = body.budget_override === undefined ? transaction.budget_override : body.budget_override;
		if (override !== transaction.budget_override && override !== null && override !== 'none') {
			const plan = await readPlan(
				env.DB,
				user.id,
				periodMonth(transaction.transaction_date, user.cycle_start),
			);
			if (!plan.items.some((g) => g.id === override))
				return Response.json({ error: 'Invalid budget' }, { status: 400 });
		}
		const statements = [
			env.DB.prepare(
				`
            UPDATE transactions
            SET category = ?, memo = ?,budget_override=?
            WHERE id = ?
            AND user_id = ?
        `,
			).bind(category, memo, override, transactionId, user.id),
		];

		// 다음 결제부터 수정한 카테고리 기억
		if (body.remember === true && transaction.merchant.trim()) {
			const merchant = normalizeMerchant(transaction.merchant);

			statements.push(
				env.DB.prepare(
					`
                INSERT INTO merchant_rules (
                    id,
                    user_id,
                    merchant,
                    category
                )
                VALUES (?, ?, ?, ?)
                ON CONFLICT(user_id, merchant)
                DO UPDATE SET
                    category = excluded.category,
                    updated_at = CURRENT_TIMESTAMP
            `,
				).bind(crypto.randomUUID(), user.id, merchant, category),
			);
		}

		await env.DB.batch(statements);

		return Response.json({
			status: 'success',
			category,
			memo,
			remembered: body.remember === true,
		});
	}

	return null;
}
