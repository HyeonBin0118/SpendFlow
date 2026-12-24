import { MoneyInput } from './MoneyInput';
import { useState } from 'react';
import { defaults, emojiPattern, jpeg, maxItems, presets, validRecurring, type Recurring, type Schedule } from '../../src/recurring';
import { post } from './api';
import './Recurring.css';

const badges: Record<Exclude<keyof typeof presets, 'insurance'>, [string, string]> = {
	shinhan: ['#17c9bd', ''],
	samsung: ['#377ffc', ''],
	kakaobank: ['#ffdf00', 'B'],
	baemin: ['#19bbb5', '배'],
	netflix: ['#090b10', 'N'],
	youtube: ['#f20b20', '▶'],
	disney: ['#163885', 'D'],
	tving: ['#ff154b', 'T'],
	coupang: ['#0874cd', 'W'],
	naver: ['#03ae54', 'N'],
	spotify: ['#19c969', '≋'],
	apple: ['#e73563', '♫'],
	cloud: ['#4299f7', '☁︎'],
	melon: ['#00b846', 'M'],
	mobile: ['', '📱'],
	house: ['', '🏠'],
	energy: ['', '💡'],
};
export function Mark({ icon }: { icon: string }) {
	if (icon === 'insurance') return <span aria-hidden className="rec-icon rec-insurance" />;
	if (icon.startsWith(jpeg)) return <img className="rec-icon" alt="" src={icon} />;
	if (!Object.hasOwn(badges, icon))
		return (
			<span aria-hidden className="rec-icon">
				{icon}
			</span>
		);
	const [background, label] = badges[icon as keyof typeof badges];
	return (
		<span
			aria-hidden
			className={'rec-icon ' + (background ? 'rec-brand ' : '') + (label ? '' : 'rec-card')}
			style={{ background, color: icon === 'netflix' ? '#ff223a' : icon === 'kakaobank' ? '#241d19' : undefined }}
		>
			{label}
		</span>
	);
}
export function DayMark({ items }: { items?: Schedule[] }) {
	if (!items?.length) return null;
	return (
		<span className="day-mark" aria-hidden>
			{items.length === 1 ? <Mark icon={items[0].icon} /> : <b>{items.length}</b>}
		</span>
	);
}
export function ScheduleList({ items, detail = false }: { items?: Schedule[]; detail?: boolean }) {
	if (!items?.length) return null;
	return (
		<div className={detail ? 'rec-detail' : 'rec-legend'}>
			{detail && <strong>고정 지출 일정</strong>}
			{items.map(({ name, icon, amount }, i) => (
				<span key={i}>
					<Mark icon={icon} />
					{name}
					{detail && amount && <small>예상 {amount.toLocaleString('ko-KR')}원</small>}
				</span>
			))}
		</div>
	);
}
async function thumbnail(file: File) {
	const url = URL.createObjectURL(file);
	try {
		const img = new Image();
		img.src = url;
		await img.decode();
		const size = Math.min(img.naturalWidth, img.naturalHeight);
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 48;
		const ctx = canvas.getContext('2d')!;
		ctx.fillStyle = '#fff';
		ctx.fillRect(0, 0, 48, 48);
		ctx.drawImage(img, (img.naturalWidth - size) / 2, (img.naturalHeight - size) / 2, size, size, 0, 0, 48, 48);
		for (const quality of [0.84, 0.65, 0.45]) {
			const result = canvas.toDataURL('image/jpeg', quality);
			if (result.startsWith(jpeg) && result.length <= 3000) return result;
		}
		throw Error();
	} finally {
		URL.revokeObjectURL(url);
	}
}
export function RecurringSettings({ value = defaults, saved }: { value?: Recurring; saved: (r: Recurring) => void }) {
	const [draft, setDraft] = useState<Schedule | null>(null);
	const [index, setIndex] = useState(-1);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState('');
	async function save(next: Recurring, close = false) {
		if (!validRecurring(next)) {
			setMessage('이름, 날짜, 아이콘과 예상 금액을 확인하세요.');
			return;
		}
		setBusy(true);
		try {
			await post('navigation', { recurring: next });
			saved(next);
			if (close) setDraft(null);
			setMessage('저장했습니다.');
		} catch {
			setMessage('저장하지 못했습니다. 다시 시도하세요.');
		} finally {
			setBusy(false);
		}
	}
	function edit(i: number) {
		setIndex(i);
		setMessage('');
		setDraft(value.items[i] ?? { day: 1, name: '', icon: '', amount: null });
	}
	const emoji = draft && emojiPattern.test(draft.icon) ? draft.icon : '';
	return (
		<section className="card rec-settings">
			<h2>고정 지출 관리</h2>
			<p className="muted">매월 반복되는 결제일을 표시합니다. 실제 지출에는 합산하지 않아요. 해당 날짜가 없는 달에는 말일에 표시해요.</p>
			{(['enabled', 'legend'] as const).map((key) => (
				<label className="settings-row" key={key}>
					{key === 'enabled' ? '달력에 고정 지출 표시' : '달력 하단 범례 표시'}
					<button
						type="button"
						role="switch"
						className={'toggle-switch ' + (value[key] ? 'enabled' : '')}
						aria-checked={value[key]}
						disabled={busy}
						onClick={() => save({ ...value, [key]: !value[key] })}
					>
						<span />
					</button>
				</label>
			))}
			{!draft && (
				<>
					{value.items.map(({ day, name, icon }, i) => (
						<button className="rec-row" key={i} disabled={busy} onClick={() => edit(i)}>
							<Mark icon={icon} />
							<span>{name}</span>매월 {day}일 <small>수정</small>
						</button>
					))}
					<button className="save-button" disabled={busy || value.items.length >= maxItems} onClick={() => edit(-1)}>
						+ 고정 지출 추가 ({value.items.length}/{maxItems})
					</button>
				</>
			)}
			{draft && (
				<form
					onSubmit={(e) => {
						e.preventDefault();
						if (busy) return;
						const items = value.items.slice();
						items[index < 0 ? items.length : index] = { ...draft, name: draft.name.trim() };
						save({ ...value, items: items.sort((a, b) => a.day - b.day) }, true);
					}}
				>
					<fieldset disabled={busy}>
						<div className="rec-preview">
							{draft.icon && <Mark icon={draft.icon} />}
							{draft.name || '아이콘 선택'}
						</div>
						<div className="rec-options">
							{Object.entries(presets).map(([key, label]) => (
								<button
									type="button"
									key={key}
									aria-pressed={draft.icon === key}
									onClick={() =>
										setDraft({ ...draft, icon: key, name: !draft.name || Object.values(presets).includes(draft.name) ? label : draft.name })
									}
								>
									<Mark icon={key} />
									{label}
								</button>
							))}
						</div>
						<div className="rec-fields">
							<label>
								이모지
								<input
									placeholder="예: 🎧"
									value={emoji}
									maxLength={48}
									onChange={(e) => {
										const icon = e.target.value;
										if (!icon || emojiPattern.test(icon)) {
											setDraft({ ...draft, icon });
											setMessage('');
										} else setMessage('이모지를 한 개만 입력하세요.');
									}}
								/>
							</label>
							<label className="rec-photo">
								사진 선택
								<input
									type="file"
									accept="image/*"
									onChange={async (e) => {
										const file = e.target.files?.[0];
										e.target.value = '';
										if (!file) return;
										setBusy(true);
										setMessage('');
										try {
											setDraft({ ...draft, icon: await thumbnail(file) });
										} catch {
											setMessage('사진을 읽지 못했어요. 다른 사진을 선택하세요.');
										} finally {
											setBusy(false);
										}
									}}
								/>
							</label>
						</div>
						<label>
							이름
							<input
								required
								maxLength={24}
								placeholder="예: 유튜브 프리미엄"
								value={draft.name}
								onChange={(e) => setDraft({ ...draft, name: e.target.value })}
							/>
						</label>
						<div className="rec-fields">
							<label>
								반복 날짜
								<select value={draft.day} onChange={(e) => setDraft({ ...draft, day: Number(e.target.value) })}>
									{Array.from({ length: 31 }, (_, i) => (
										<option key={i} value={i + 1}>
											매월 {i + 1}일
										</option>
									))}
								</select>
							</label>
							<label>
								예상 금액 (선택)
								<MoneyInput placeholder="원" amount={draft.amount} onAmount={(amount) => setDraft({ ...draft, amount: amount || null })} />
							</label>
						</div>
						<div className="rec-actions">
							{index >= 0 && (
								<button
									type="button"
									onClick={() => {
										if (confirm('이 고정 지출 일정을 삭제할까요?'))
											save({ ...value, items: value.items.filter((_, i) => i !== index) }, true);
									}}
								>
									삭제
								</button>
							)}
							<button
								type="button"
								onClick={() => {
									setDraft(null);
									setMessage('');
								}}
							>
								취소
							</button>
							<button className="save-button">저장하기</button>
						</div>
					</fieldset>
				</form>
			)}
			<div role="status">{message}</div>
		</section>
	);
}
