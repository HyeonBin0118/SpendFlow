import { useState } from 'react';
import { authenticatedFetch, type Transaction } from './api';

export function Replay({ onSaved }: { onSaved: () => void }) {
	const [message, setMessage] = useState('');
	const [preview, setPreview] = useState<Transaction>();
	const [result, setResult] = useState('');
	const [busy, setBusy] = useState(false);
	async function replay() {
		setBusy(true);
		setResult('');
		try {
			const res = await authenticatedFetch('/api/replay', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ message, confirmedDate: preview?.transaction_date }),
			});
			if (res.status === 422) {
				setResult('지원하지 않는 문자 형식입니다. 원본을 보관하세요.');
				return;
			}
			if (!res.ok) throw new Error();
			const data = await res.json();
			if (data.preview) {
				setPreview(data.transaction);
				return;
			}
			setResult(
				data.duplicate
					? '이미 저장된 문자입니다.'
					: data.transaction.transaction_date + ' 거래를 저장했습니다.',
			);
			setMessage('');
			setPreview(undefined);
			onSaved();
		} catch {
			setResult('처리 결과를 확인할 수 없습니다. 같은 원문으로 다시 시도하세요.');
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="card rules">
			<h2>누락 문자 다시 등록</h2>
			<p className="muted">
				삼성카드 문자 한 건을 그대로 붙여 넣으세요. 문자를 수정하면 중복으로 저장될 수 있습니다. 연도는 한국
				날짜로 추정하므로 저장 전에 확인하세요.
			</p>
			<label className="edit-field">
				문자 원문
				<textarea
					autoComplete="off"
					maxLength={4000}
					disabled={busy}
					value={message}
					onChange={(e) => {
						setMessage(e.target.value);
						setPreview(undefined);
						setResult('');
					}}
				/>
			</label>
			{preview && (
				<p>
					{preview.transaction_date} {preview.transaction_time} · {preview.merchant} ·{' '}
					{preview.transaction_type === 'approval' ? '승인' : '취소'} {preview.amount.toLocaleString('ko-KR')}
					원 · {preview.installment_months ? preview.installment_months + '개월' : '일시불'}
				</p>
			)}
			<p role="status">{result}</p>
			<button className="save-button" disabled={busy || !message.trim()} onClick={replay}>
				{preview ? '이 거래 저장' : '거래 미리보기'}
			</button>
		</section>
	);
}
