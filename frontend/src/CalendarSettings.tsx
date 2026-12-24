import { palette } from './amountStyles';
import { useState } from 'react';
import { amountKeys, defaultCalendar, type CalendarStyle } from '../../src/calendarStyle';
import { post } from './api';
const labels = { expense: '기본 지출', income: '수입', high: '10만 원 초과 지출', empty: '무지출 표시' };
const samples = { expense: '24,000', income: '+50,000', high: '120,000' };
export function CalendarSettings({
	value,
	dark,
	saved,
}: {
	value: CalendarStyle;
	dark: boolean;
	saved: (value: CalendarStyle) => void;
}) {
	const [draft, setDraft] = useState(value);
	const [busy, setBusy] = useState(false);
	const [status, setStatus] = useState('');
	function change(next: CalendarStyle) {
		setDraft(next);
		setStatus('');
	}
	return (
		<form
			className="card calendar-options"
			onSubmit={async (e) => {
				e.preventDefault();
				if (busy) return;
				setBusy(true);
				try {
					await post('navigation', { calendarStyle: draft });
					saved(draft);
					setStatus('저장했습니다.');
				} catch {
					setStatus('저장하지 못했습니다. 다시 시도하세요.');
				} finally {
					setBusy(false);
				}
			}}
		>
			<h2>달력 표시와 금액 색상</h2>
			<p className="muted">
				오늘까지 지출이 없는 날에는 날짜 아래에 작은 원이 표시돼요. 수입이나 취소만 있는 날도 포함합니다.
			</p>
			{(['showEmpty', 'highlight'] as const).map((key) => (
				<label key={key} className="settings-row">
					{key === 'showEmpty' ? '무지출 표시' : '하루 지출 10만 원 초과 강조'}
					<button
						type="button"
						role="switch"
						aria-checked={draft[key]}
						disabled={busy}
						className={'toggle-switch ' + (draft[key] ? 'enabled' : '')}
						onClick={() => change({ ...draft, [key]: !draft[key] })}
					>
						<span />
					</button>
				</label>
			))}
			{amountKeys.map((key) => (
				<label className="amount-picker" key={key}>
					<span>{labels[key]}</span>
					{key === 'empty' ? (
						<i
							className="no-spend-dot"
							aria-hidden="true"
							style={{ color: draft.empty ?? palette(dark).empty }}
						/>
					) : (
						<strong style={{ color: draft[key] ?? palette(dark)[key] }}>{samples[key]}</strong>
					)}
					<input
						disabled={busy}
						type="color"
						aria-label={labels[key] + ' 색상'}
						value={draft[key] ?? palette(dark)[key]}
						onChange={(e) => change({ ...draft, [key]: e.target.value })}
					/>
				</label>
			))}
			<p className="muted">
				직접 고른 색은 라이트·다크 모드에 공통으로 적용됩니다. 초과 강조는 달력에만 적용됩니다.
			</p>
			<div className="line">
				<button
					type="button"
					disabled={busy}
					onClick={() =>
						change({ ...defaultCalendar, showEmpty: draft.showEmpty, highlight: draft.highlight })
					}
				>
					기본 색상
				</button>
				<button className="save-button" disabled={busy}>
					저장하기
				</button>
			</div>
			<span role="status">{status}</span>
		</form>
	);
}
