import { incomeIcons } from '../../src/income';
import { useState } from 'react';
import { post } from './api';
import { categoryName, type Catalog } from './budget';

const suggestions = [
	'🍚',
	'☕',
	'🍕',
	'🛒',
	'🏠',
	'🚗',
	'⛽',
	'🚌',
	'💡',
	'💊',
	'🐶',
	'🎁',
	'🏋️',
	'✈️',
	'🎮',
	'📚',
	'💅',
	'🧾',
];

export function CategorySettings({
	income = false,
	month,
	categories,
	plan,
	refresh,
	colorFor,
}: {
	colorFor: (key: string) => string;
	month: string;
	categories: string[];
	income?: boolean;
	plan: Catalog | null | undefined;
	refresh: () => void;
}) {
	const [selected, setSelected] = useState('');
	const [name, setName] = useState('');
	const [emoji, setEmoji] = useState('');
	const [color, setColor] = useState('#5288ff');
	const [message, setMessage] = useState('');
	const [busy, setBusy] = useState(false);
	const fallback = income ? '기타 수입' : '미분류';
	const archived = plan?.archived ?? [];
	const icons = new Map(Object.entries({ ...(income ? incomeIcons : {}), ...plan?.emojis }));
	const iconFor = (key: string) => icons.get(key) ?? (income && key ? '💰' : '');
	const removed = archived.includes(selected);
	function select(value: string) {
		setSelected(value);
		setName(categoryName(plan, value));
		setColor(value ? colorFor(value) : '#5288ff');
		setEmoji(iconFor(value));
		setMessage('');
	}
	async function save(action: 'add' | 'edit' | 'archive' | 'restore', target = selected || name) {
		if (busy || !plan) return;
		if (
			action === 'archive' &&
			!confirm(
				income
					? categoryName(plan, target) +
							' 카테고리를 삭제할까요? 기존 수입은 유지되며 나중에 복원할 수 있습니다.'
					: categoryName(plan, target) +
							' 카테고리를 삭제할까요? 기존 내역과 예산 연결은 유지됩니다. 새 자동 분류는 미분류로 처리되며 설정에서 복원할 수 있습니다.',
			)
		)
			return;
		setBusy(true);
		setMessage('');
		try {
			await post('plans?month=' + month, {
				action,
				kind: income ? 'income' : 'expense',
				name: target,
				...(action === 'add' || action === 'edit' ? { emoji: emoji.trim(), displayName: name, color } : {}),
			});
			if (action === 'add' || action === 'edit' || target === selected) select('');
			setMessage(
				action === 'archive'
					? '삭제했습니다. 목록에서 복원할 수 있습니다.'
					: action === 'restore'
						? '복원했습니다.'
						: '저장했습니다.',
			);
			refresh();
		} catch (error) {
			setMessage((error as Error).message);
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="card tools category-settings">
			<h2>{income ? '수입' : '지출'} 카테고리 관리</h2>
			<details className="category-removal">
				<summary>카테고리 삭제 · 복원</summary>
				<p className="muted">기존 내역은 유지됩니다. {fallback} 항목은 삭제할 수 없습니다.</p>
				{[...archived, ...categories.filter((key) => key !== fallback)].map((key) => {
					const deleted = archived.includes(key);
					const title = categoryName(plan, key);
					return (
						<div key={key} className="line">
							<span>{title}</span>
							<button
								type="button"
								disabled={busy || !plan}
								aria-label={title + (deleted ? ' 복원' : ' 삭제')}
								onClick={() => save(deleted ? 'restore' : 'archive', key)}
							>
								{deleted ? '복원' : '삭제'}
							</button>
						</div>
					);
				})}
			</details>
			<span role="status">{message}</span>
			<p className="muted">
				이름과 이모지를 바꾸면 기존 내역에도 반영됩니다. {!income && '배경색은 소비 그래프에도 적용됩니다.'}
			</p>
			{plan === null && <button onClick={refresh}>목록 다시 불러오기</button>}
			<form
				className="fields"
				onSubmit={(event) => {
					event.preventDefault();
					void save(removed ? 'restore' : selected ? 'edit' : 'add');
				}}
			>
				<label>
					관리할 카테고리
					<select value={selected} disabled={busy || !plan} onChange={(event) => select(event.target.value)}>
						<option value="">＋ 새 카테고리 추가</option>
						{categories.map((c) => (
							<option value={c} key={c}>
								{iconFor(c) && iconFor(c) + ' '}
								{categoryName(plan, c)}
							</option>
						))}
						{archived.length > 0 && (
							<optgroup label="삭제한 항목">
								{archived.map((c) => (
									<option value={c} key={c}>
										{categoryName(plan, c)} (삭제됨)
									</option>
								))}
							</optgroup>
						)}
					</select>
				</label>
				{!removed && (
					<>
						<label>
							카테고리 이름
							<input
								maxLength={income ? 30 : 16}
								required
								placeholder={income ? '예) 상여금' : '예) 반려동물'}
								value={name}
								onChange={(event) => setName(event.target.value)}
							/>
						</label>
						<label className="category-color">
							배경색
							<input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
							<code>{color.toUpperCase()}</code>
							<span className="transaction-icon category-emoji" style={{ background: color }}>
								{emoji || '●'}
							</span>
						</label>
						<label>
							이모지 (선택)
							<input
								maxLength={48}
								placeholder="키보드에서 입력하거나 아래에서 선택"
								value={emoji}
								onChange={(event) => setEmoji(event.target.value)}
							/>
						</label>
						<div className="choices">
							{(income
								? ['💼', '💵', '🎁', '📈', '💰', '🪙', '🏠', '🏆', '💳', '🧧', '💸', '🛍️']
								: suggestions
							).map((icon) => (
								<button
									type="button"
									key={icon}
									aria-pressed={emoji === icon}
									onClick={() => setEmoji(icon === emoji ? '' : icon)}
								>
									{icon}
								</button>
							))}
						</div>
						<small>이모지를 비우면 기본 아이콘이 표시됩니다.</small>
					</>
				)}
				<button className="save-button" disabled={busy || !plan}>
					{removed ? '카테고리 복원' : selected ? '변경사항 저장' : '카테고리 추가'}
				</button>
				{selected && !removed && selected !== fallback && (
					<button type="button" disabled={busy || !plan} onClick={() => save('archive')}>
						카테고리 삭제
					</button>
				)}
			</form>
		</section>
	);
}
