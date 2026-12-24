import { useEffect, useState, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Transaction } from './api';
import { categoryName, budgetStats, budgetRows, dailyAllowance, type Plan } from './budget';
import type { HiddenMenus } from '../../src/navigation';
import { periodMonth } from '../../src/period';
import { BudgetEditor } from './BudgetEditor';
import './BudgetCard.css';
const won = (n: number) => n.toLocaleString('ko-KR') + '원';

function Meter({ title, spent, amount }: { title: string; spent: number; amount: number }) {
	const rate = (Math.max(spent, 0) * 100) / amount;
	const status =
		spent > amount ? '초과' : spent === amount ? '소진' : rate >= 90 ? '소진 임박' : rate >= 80 ? '주의' : '';
	return (
		<div className={'meter ' + (rate >= 100 ? 'over' : rate >= 80 ? 'warning' : '')}>
			<div className="line">
				<b>{title}</b>
				<strong>
					{status} {Math.floor(rate * 10) / 10}%
				</strong>
			</div>
			<div
				className="track"
				role="progressbar"
				aria-label={title}
				aria-valuenow={Math.min(rate, 100)}
				aria-valuetext={Math.floor(rate * 10) / 10 + '%'}
			>
				<span style={{ width: Math.min(rate, 100) + '%' }} />
			</div>
			<div className="line">
				<small>
					{won(spent)} / {won(amount)}
				</small>
				<small>
					{spent > amount ? '초과' : '잔여'} {won(Math.abs(amount - spent))}
				</small>
			</div>
		</div>
	);
}
function DailyAmount({ amount }: { amount: number | null }) {
	return (
		<span className="daily-amount">
			하루 권장 소비 <b>{amount === null ? '—' : won(amount)}</b>
		</span>
	);
}
export function BudgetCard({
	hidden,
	startDay,
	month,
	today,
	spent,
	transactions,
	plan,
	categories,
	onCategory,
	refresh,
	open,
}: {
	hidden: HiddenMenus;
	month: string;
	startDay: number;
	today: string;
	spent: number;
	transactions: Transaction[];
	plan: Plan | null | undefined;
	categories: string[];
	onCategory: (s: string) => void;
	refresh: () => void;
	open: (t: Transaction) => void;
}) {
	const [panel, setPanel] = useState('');
	const [expanded, setExpanded] = useState(false);
	const ref = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const el = ref.current;
		if (!el || !panel) return;
		el.showModal();
		return () => el.close();
	}, [panel]);
	if (!plan)
		return (
			<section className="card budget">
				<div className="line">
					<h2>월간 예산</h2>
					{plan === null ? <button onClick={refresh}>조회 실패 · 다시 시도</button> : '조회 중…'}
				</div>
			</section>
		);
	const { rows, unassigned } = budgetRows(plan.items, transactions);
	const amount = plan.legacy ?? rows.reduce((sum, g) => sum + g.amount, 0);
	const stats = amount ? budgetStats(month, today, amount, spent, startDay) : null;
	const focus = panel === 'none' ? unassigned : rows.find((g) => g.id === panel);
	return (
		<section className="card budget budget-fold">
			<h2>
				<button
					type="button"
					className="budget-toggle"
					aria-expanded={expanded}
					aria-controls="budget-content"
					onClick={() => setExpanded((value) => !value)}
				>
					<span>월간 예산</span>
					<small className={!hidden.totalMeter && stats && stats.balance <= 0 ? 'expense-up' : ''}>
						{expanded
							? '접기'
							: hidden.totalMeter && stats
								? '펼치기'
								: stats
									? (stats.status || '사용률') + ' ' + Math.floor(stats.rate * 10) / 10 + '%'
									: '미설정'}
					</small>
					<ChevronDown size={19} aria-hidden="true" />
				</button>
			</h2>
			<div id="budget-content" hidden={!expanded}>
				<div className="line">
					<b>
						{month.replace('-', '년 ')}월{startDay !== 1 && ' 시작'}
					</b>
					<button onClick={() => setPanel('edit')}>예산 설정</button>
				</div>
				{!stats ? (
					<p className="muted">예산에 카테고리를 연결하면 항목별 사용률을 볼 수 있어요.</p>
				) : (
					<>
						{!hidden.totalMeter && (
							<Meter title={plan.legacy ? '기존 월 예산' : '전체 예산'} amount={amount} spent={spent} />
						)}
						<div className="line budget-summary">
							<span>
								{stats.days
									? '남은 기간 ' +
										stats.days +
										'일' +
										(month === periodMonth(today, startDay) ? ' (오늘 포함)' : '')
									: '종료된 기간'}
							</span>
							{!hidden.totalDaily && <DailyAmount amount={stats.daily} />}
						</div>
						{plan.recurring && <p className="muted">{plan.source}부터 매월 반복</p>}
						<div className="budget-grid">
							{rows.map((g) => (
								<button key={g.id} className="budget-row" onClick={() => setPanel(g.id)}>
									<Meter title={g.icon + ' ' + g.title} amount={g.amount} spent={g.spent} />
									{!hidden.groupDaily && (
										<DailyAmount amount={dailyAllowance(g.amount - g.spent, stats.days)} />
									)}
									<span className="group-info">
										{g.categories.map((c) => categoryName(plan, c)).join(' · ')} / {g.entries.length}건 ›
									</span>
								</button>
							))}
						</div>
						{!plan.legacy && unassigned.entries.length > 0 && (
							<>
								<button className="line unassigned" onClick={() => setPanel('none')}>
									<b>예산 미지정 · {unassigned.entries.length}건</b>
									<strong>{won(unassigned.spent)} ›</strong>
								</button>
								<p className="muted">미지정 소비도 전체 예산 사용률에 포함됩니다.</p>
							</>
						)}
					</>
				)}
			</div>
			{panel && (
				<dialog
					ref={ref}
					className="plan-dialog tools"
					aria-label={panel === 'edit' ? '예산 설정' : '예산별 결제 내역'}
					onCancel={(e) => {
						e.preventDefault();
						if (panel === 'edit')
							ref.current?.querySelector<HTMLButtonElement>('[aria-label="닫기"]')?.click();
						else setPanel('');
					}}
					onClick={(e) => {
						if (focus && e.target === e.currentTarget) setPanel('');
					}}
				>
					{panel === 'edit' ? (
						<BudgetEditor
							month={month}
							plan={plan}
							categories={categories}
							onCategory={onCategory}
							done={refresh}
							close={() => setPanel('')}
						/>
					) : (
						focus && (
							<>
								<div className="modal-header">
									<h2>
										{focus.icon} {focus.title}
									</h2>
									<button aria-label="닫기" onClick={() => setPanel('')}>
										×
									</button>
								</div>
								<div className="plan-body">
									<b>
										{month} · {focus.entries.length}건 · {won(focus.spent)}
									</b>
									{!focus.entries.length && <p>결제 내역이 없습니다.</p>}
									{focus.entries.map((t) => (
										<button
											className="plan-entry"
											key={t.id}
											onClick={() => {
												setPanel('');
												open(t);
											}}
										>
											<span>
												{t.merchant || categoryName(plan, t.category)}
												<small>
													{t.transaction_date} · {categoryName(plan, t.category)} · {t.method}
												</small>
											</span>
											<b>{won(t.transaction_type === 'cancellation' ? -t.amount : t.amount)}</b>
										</button>
									))}
								</div>
							</>
						)
					)}
				</dialog>
			)}
		</section>
	);
}
