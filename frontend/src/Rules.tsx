import { useState, useEffect } from 'react';
import { apiRequest } from './api';
type Rule = { id: string; merchant: string; category: string };
export function Rules({
	categories,
	labelFor,
}: {
	categories: string[];
	labelFor: (name: string) => string;
}) {
	const [rules, setRules] = useState<Rule[]>();
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [retry, setRetry] = useState(0);
	useEffect(() => {
		let active = true;
		apiRequest('/api/rules')
			.then((data) => {
				if (active) setRules(data.rules);
			})
			.catch(() => {
				if (active) setError('규칙을 불러오지 못했습니다.');
			});
		return () => {
			active = false;
		};
	}, [retry]);
	async function change(rule: Rule, category?: string) {
		if (!category && !confirm(rule.merchant + ' 규칙을 삭제할까요?')) return;
		setBusy(true);
		setError('');
		try {
			await apiRequest('/api/rules/' + encodeURIComponent(rule.id), {
				method: category ? 'PATCH' : 'DELETE',
				body: category ? JSON.stringify({ category }) : undefined,
			});
			setRules((list) =>
				category
					? list?.map((r) => (r.id === rule.id ? { ...r, category } : r))
					: list?.filter((r) => r.id !== rule.id),
			);
		} catch {
			setError('변경하지 못했습니다. 규칙을 다시 조회하세요.');
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="card rules">
			<h2>사용처별 자동 분류</h2>
			<p className="muted">결제 상세에서 저장한 규칙입니다. 변경 사항은 다음 결제부터 적용됩니다.</p>
			{error && (
				<div role="alert">
					{error}{' '}
					<button
						onClick={() => {
							setError('');
							setRetry((n) => n + 1);
						}}
					>
						다시 조회
					</button>
				</div>
			)}
			{!rules && !error
				? '조회 중…'
				: rules?.length === 0
					? '저장한 규칙이 없습니다.'
					: rules?.map((r) => (
							<div key={r.id} className="line">
								<strong>{r.merchant}</strong>
								<select
									disabled={busy}
									aria-label={r.merchant + ' 분류'}
									value={r.category}
									onChange={(e) => change(r, e.target.value)}
								>
									{!categories.includes(r.category) && (
										<option value={r.category}>{r.category} (삭제됨)</option>
									)}
									{categories.map((c) => (
										<option key={c} value={c}>
											{labelFor(c)}
										</option>
									))}
								</select>
								<button disabled={busy} className="delete-button" onClick={() => change(r)}>
									삭제
								</button>
							</div>
						))}
		</section>
	);
}
