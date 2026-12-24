import { MoneyInput } from './MoneyInput';
import { useState, useRef, useEffect } from 'react';
import { post } from './api';

const entryMethods = ['카드', '현금', '계좌이체'];
export function Manual({
	incomeCategories,
	incomeLabel,
	labelFor,
	categories,
	date,
	close,
	saved,
}: {
	incomeCategories: string[];
	incomeLabel: (name: string) => string;
	categories: string[];
	labelFor: (name: string) => string;
	date: string;
	close: () => void;
	saved: (day: string) => void;
}) {
	const ref = useRef<HTMLDialogElement>(null);
	const [income, setIncome] = useState(false);
	const [key, setKey] = useState(() => crypto.randomUUID());
	const [count, setCount] = useState(0);
	const [amount, setAmount] = useState<number | null>(null);
	const amountRef = useRef<HTMLInputElement>(null);
	const dateRef = useRef<HTMLInputElement>(null);
	useEffect(() => {
		if (count > 0) {
			amountRef.current?.focus({ preventScroll: true });
			ref.current?.scrollTo(0, 0);
		}
	}, [count]);
	const [busy, setBusy] = useState(false),
		[error, setError] = useState('');
	useEffect(() => {
		const dialog = ref.current!;
		dialog.showModal();
		return () => dialog.close();
	}, []);
	return (
		<dialog
			className="manual tools"
			aria-label="거래 직접 입력"
			ref={ref}
			onCancel={(e) => {
				e.preventDefault();
				if (!busy) close();
			}}
		>
			<div className="line">
				<h2>거래 직접 입력</h2>
				<span role="status" className="muted">
					{count > 0 && `${count}건 저장 완료`}
				</span>
				<button aria-label="닫기" disabled={busy} onClick={close}>
					×
				</button>
			</div>
			<form
				className="fields"
				onSubmit={async (e) => {
					e.preventDefault();
					if (busy) return;
					if (!amount || amount > 1000000000) {
						setError('1원부터 10억 원까지 입력하세요.');
						return;
					}
					const element = e.currentTarget;
					const form = Object.fromEntries(new FormData(element));
					setBusy(true);
					setError('');
					try {
						await post('manual', {
							...form,
							kind: income ? 'income' : 'expense',
							amount,
							key,
						});
						saved(String(form.date));
						setKey(crypto.randomUUID());
						setCount((n) => n + 1);
						if (dateRef.current) dateRef.current.defaultValue = String(form.date);
						element.reset();
						setAmount(null);
					} catch (e) {
						setError((e as Error).message);
					} finally {
						setBusy(false);
					}
				}}
			>
				<div className="entry-kind" role="group" aria-label="거래 종류">
					<button type="button" disabled={busy} aria-pressed={!income} onClick={() => setIncome(false)}>
						지출
					</button>
					<button type="button" disabled={busy} aria-pressed={income} onClick={() => setIncome(true)}>
						수입
					</button>
				</div>
				<label>
					금액 (원)
					<MoneyInput
						ref={amountRef}
						disabled={busy}
						className="money-input"
						name="amount"
						amount={amount}
						onAmount={setAmount}
						digits={10}
						required
						placeholder="0"
					/>
				</label>
				<label>
					날짜
					<span className="manual-date">
						<input ref={dateRef} name="date" type="date" required defaultValue={date} disabled={busy} />
					</span>
				</label>
				<label>
					{income ? '수입' : '지출'} 카테고리
					<select key={String(income)} name="category" required defaultValue={income ? incomeCategories[0] : '미분류'} disabled={busy}>
						{(income ? incomeCategories : categories).map((c) => (
							<option key={c} value={c}>
								{income ? incomeLabel(c) : labelFor(c)}
							</option>
						))}
					</select>
				</label>
				<fieldset disabled={busy} key={String(income)}>
					<legend>{income ? '입금 수단' : '결제 수단'}</legend>
					{(income ? ['계좌이체', '현금'] : entryMethods).map((m) => (
						<label key={m}>
							<input type="radio" name="method" value={m} defaultChecked={m === (income ? '계좌이체' : '카드')} />
							{m}
						</label>
					))}
				</fieldset>
				<label>
					메모 (선택)
					<input name="memo" maxLength={500} disabled={busy} />
				</label>
				{error && <span role="alert">{error}</span>}
				<button disabled={busy} className="save-button">
					{busy ? '저장 중…' : '저장하기'}
				</button>
			</form>
		</dialog>
	);
}
