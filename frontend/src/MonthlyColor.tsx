import { useState } from 'react';
import { post } from './api';
import { themeColor, foreground } from './options';

export function MonthlyColor({ value, theme, saved }: { value: string | null; theme: string; saved: (value: string | null) => void }) {
	const [draft, setDraft] = useState(value);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState('');
	const color = draft ?? (foreground(themeColor(theme)) === '#fff' ? '#ffffff' : '#000000');
	async function save(next: string | null) {
		setBusy(true);
		try {
			await post('navigation', { monthlyColor: next });
			saved(next);
			setDraft(next);
			setMessage('저장했습니다.');
		} catch {
			setMessage('저장하지 못했습니다. 다시 시도하세요.');
		} finally {
			setBusy(false);
		}
	}
	return (
		<div className="monthly-color">
			<div className="monthly-preview" style={{ color }} aria-label="월간 소비 카드 미리보기">
				<span>월간 소비</span>
				<span>총 12건</span>
				<strong>123,000원</strong>
			</div>
			<label className="amount-picker">
				월간 소비 글자 색상
				<input
					aria-label="월간 소비 글자 색상"
					type="color"
					disabled={busy}
					value={color}
					onChange={(e) => {
						setDraft(e.target.value);
						setMessage('');
					}}
				/>
			</label>
			<div className="line">
				<button disabled={busy || (!draft && !value)} onClick={() => save(null)}>
					기본 색상
				</button>
				<button className="save-button" disabled={busy || draft === value} onClick={() => save(draft)}>
					색상 저장
				</button>
			</div>
			<small role="status">{message}</small>
		</div>
	);
}
