import { MoneyInput } from './MoneyInput';
import { categoryName } from './budget';
import { useState } from 'react';
import { apiRequest, post } from './api';
import type { Group, Plan } from './budget';

const icons = ['🍚', '☕', '🚗', '🏠', '💡', '🛍️', '🎮', '💰', '🚇', '🐶', '🎁', '💪', '🩺', '📚', '🌿', '✈️'];
const blank = (): Group => ({ title: '', id: crypto.randomUUID(), amount: 0, icon: '🍚', categories: [] });
const won = (n: number) => n.toLocaleString('ko-KR') + '원';
export function BudgetEditor({
	month,
	plan,
	categories,
	onCategory,
	done,
	close,
}: {
	month: string;
	plan: Plan;
	categories: string[];
	onCategory: (c: string) => void;
	done: () => void;
	close: () => void;
}) {
	const [items, setItems] = useState(plan.items);
	const [editing, setEditing] = useState<Group | null>(plan.items.length ? null : blank);
	const [recurring, setRecurring] = useState(plan.recurring && plan.source === month);
	const [name, setName] = useState('');
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [year, m] = month.split('-').map(Number);
	const previous = new Date(Date.UTC(year, m - 2, 1)).toISOString().slice(0, 7);
	const total = items.reduce((sum, g) => sum + g.amount, 0);
	const run = async (fn: () => Promise<void>) => {
		if (busy) return;
		setBusy(true);
		setError('');
		try {
			await fn();
		} catch (e) {
			setError((e as Error).message);
		} finally {
			setBusy(false);
		}
	};
	function leave() {
		if (!busy && (!dirty || confirm('저장하지 않은 예산 변경을 취소할까요?'))) close();
	}
	function edit(item: Group | null) {
		setEditing(item);
		setName('');
		setError('');
	}
	function patch(change: Partial<Group>) {
		if (editing) setEditing({ ...editing, ...change });
		setDirty(true);
	}
	function apply() {
		if (!editing) return;
		if (
			!editing.title.trim() ||
			!editing.amount ||
			editing.amount > 100000000 ||
			!Number.isSafeInteger(editing.amount) ||
			editing.amount < 1 ||
			!editing.categories.length
		) {
			setError('이름, 1원~1억 원의 정수 금액, 카테고리 한 개 이상을 입력하세요.');
			return;
		}
		const item = { ...editing, title: editing.title.trim() };
		if (items.some((g) => g.id !== item.id && g.title.toLowerCase() === item.title.toLowerCase())) {
			setError('이미 사용 중인 예산 이름입니다.');
			return;
		}
		setItems(items.some((g) => g.id === item.id) ? items.map((g) => (g.id === item.id ? item : g)) : [...items, item]);
		edit(null);
		setDirty(true);
	}
	const copy = () =>
		run(async () => {
			const prev: Plan = await apiRequest('/api/plans?month=' + previous);
			if (!prev.items.length) throw new Error('지난달에 설정한 항목별 예산이 없습니다.');
			if ((items.length || dirty) && !confirm('작성 중인 목록을 지난달 예산으로 교체할까요?')) return;
			setItems(prev.items);
			edit(null);
			setDirty(true);
		});
	const save = () =>
		run(async () => {
			if (!items.length && !confirm('적용 기간의 예산을 해제할까요? 결제 내역은 유지됩니다.')) return;
			await post('plans?month=' + month, { items, recurring, version: plan.version });
			done();
		});
	const exists = editing && items.some((g) => g.id === editing.id);
	return (
		<>
			<div className="modal-header">
				<h2>{month} 예산 설정</h2>
				<button type="button" disabled={busy} aria-label="닫기" onClick={leave}>
					×
				</button>
			</div>
			<fieldset className="plan-body" disabled={busy}>
				{plan.legacy && <p>기존 월 예산 {won(plan.legacy)}은 목록을 저장하면 항목 합계로 대체됩니다.</p>}
				{editing ? (
					<div className="fields">
						{!items.length && !plan.items.length && <button onClick={copy}>지난달 예산 불러오기</button>}
						<label>
							예산 이름
							<input maxLength={30} placeholder="예: 식생활비" value={editing.title} onChange={(e) => patch({ title: e.target.value })} />
						</label>
						<label>
							월 예산 (원)
							<MoneyInput placeholder="예: 500,000" amount={editing.amount || null} onAmount={(amount) => patch({ amount: amount ?? 0 })} />
						</label>
						<div className="icon-pick">
							{icons.map((icon) => (
								<button key={icon} aria-pressed={editing.icon === icon} onClick={() => patch({ icon })}>
									{icon}
								</button>
							))}
						</div>
						<div>
							<b>연결할 카테고리</b> <small>여러 개 선택 가능</small>
						</div>
						<div className="category-pick">
							{[...new Set([...categories, ...editing.categories])].map((c) => {
								const owner = items.find((g) => g.id !== editing.id && g.categories.includes(c));
								const selected = editing.categories.includes(c);
								return (
									<button
										key={c}
										disabled={!!owner}
										aria-pressed={selected}
										onClick={() =>
											patch({
												categories: selected ? editing.categories.filter((v) => v !== c) : [...editing.categories, c],
											})
										}
									>
										{selected ? '✓ ' : ''}
										{plan.emojis && Object.hasOwn(plan.emojis, c) && plan.emojis[c] + ' '}
										{categoryName(plan, c)}
										{!categories.includes(c) && ' (삭제됨)'}
										{owner && <small> · {owner.title}</small>}
									</button>
								);
							})}
						</div>
						<div className="new-category">
							<input
								aria-label="새 카테고리"
								placeholder="새 카테고리 · 예: 공과금"
								value={name}
								maxLength={16}
								onChange={(e) => setName(e.target.value)}
							/>
							<button
								disabled={!name.trim()}
								onClick={() =>
									run(async () => {
										const data = await post('plans?month=' + month, { name });
										onCategory(data.name);
										patch({ categories: [...editing.categories, data.name] });
										setName('');
									})
								}
							>
								추가
							</button>
						</div>
						<small>추가한 카테고리는 즉시 저장되며 내 계정에서만 사용할 수 있습니다.</small>
					</div>
				) : (
					<>
						<div className="line">
							<strong>
								총 {items.length}개 · {won(total)}
							</strong>
							<button onClick={copy}>지난달 불러오기</button>
						</div>
						{items.map((g) => (
							<div key={g.id} className="plan-item">
								<button className="edit-plan" onClick={() => edit(g)}>
									<b>
										{g.icon} {g.title} · {won(g.amount)}
									</b>
									<small>{g.categories.map((c) => categoryName(plan, c)).join(' · ')}</small>
								</button>
								<button onClick={() => edit(g)}>수정</button>
								<button
									className="delete-button"
									onClick={() => {
										if (confirm(g.title + ' 예산을 목록에서 삭제할까요?')) {
											setItems(items.filter((v) => v.id !== g.id));
											setDirty(true);
										}
									}}
								>
									삭제
								</button>
							</div>
						))}
						<button className="another" onClick={() => edit(blank())}>
							＋ 예산 추가
						</button>
						<label className="plan-repeat">
							<input
								type="checkbox"
								checked={recurring}
								onChange={(e) => {
									setRecurring(e.target.checked);
									setDirty(true);
								}}
							/>
							이 목록을 {month}부터 매월 반복
						</label>
						<p className="muted">
							{recurring
								? '이후 별도로 설정한 달과 다음 반복 설정은 유지됩니다.'
								: '선택한 달만 변경합니다. 다음 달은 기존 반복 설정을 따릅니다.'}
						</p>
					</>
				)}
			</fieldset>
			<div className="plan-actions">
				{error && (
					<p role="alert" className="modal-error">
						{error}
					</p>
				)}
				{editing ? (
					<div className="line">
						<button disabled={busy} onClick={() => edit(null)}>
							목록으로
						</button>
						<button disabled={busy} className="save-button" onClick={apply}>
							{exists ? '목록에 반영' : '목록에 추가'}
						</button>
					</div>
				) : (
					<button disabled={busy || (!dirty && !items.length)} className="save-button another" onClick={save}>
						{busy ? '저장 중…' : '예산 저장'}
					</button>
				)}
			</div>
		</>
	);
}
