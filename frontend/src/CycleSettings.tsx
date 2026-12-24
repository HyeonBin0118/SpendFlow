import { useState } from 'react';
import { post } from './api';
import { periodMonth, spendingPeriod, rangeLabel } from '../../src/period';

export function CycleSettings({
	day,
	today,
	saved,
}: {
	day: number;
	today: string;
	saved: (day: number) => void;
}) {
	const [draft, setDraft] = useState(day);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState('');
	const preview = spendingPeriod(periodMonth(today, draft), draft);
	return (
		<form
			className="card tools"
			onSubmit={async (event) => {
				event.preventDefault();
				setBusy(true);
				try {
					await post('cycle', { day: draft });
					saved(draft);
					setMessage('집계 시작일을 저장했습니다.');
				} catch (error) {
					setMessage((error as Error).message);
				} finally {
					setBusy(false);
				}
			}}
		>
			<h2>월간 소비 집계</h2>
			<div className="fields">
				<label>
					매월 시작일
					<select
						value={draft}
						disabled={busy}
						onChange={(event) => {
							setDraft(Number(event.target.value));
							setMessage('');
						}}
					>
						{Array.from({ length: 31 }, (_, i) => (
							<option key={i} value={i + 1}>
								{i + 1}일{i === 0 && ' (기본)'}
							</option>
						))}
					</select>
				</label>
				<strong>오늘이 포함된 기간 · {rangeLabel(preview)}</strong>
				<small className="muted">
					월간 소비, 예산, 조회, 분석에 적용됩니다. 달력과 결제 날짜는 그대로 유지됩니다.
				</small>
				{draft > 28 && (
					<small className="muted">시작일이 없는 달에는 그 달의 마지막 날부터 집계합니다.</small>
				)}
				<button className="save-button" disabled={busy || draft === day}>
					시작일 저장
				</button>
				<span role="status">{message}</span>
			</div>
		</form>
	);
}
