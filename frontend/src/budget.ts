import type { Transaction } from './transaction';
import { spendingPeriod } from '../../src/period';
export interface Group {
	id: string;
	title: string;
	icon: string;
	amount: number;
	categories: string[];
}
export interface Plan extends Catalog {
	income?: Catalog;
	items: Group[];
	legacy: number | null;
	source: string | null;
	recurring: boolean;
	version: number;
}
export interface Catalog {
	custom: string[];
	archived?: string[];
	emojis?: Record<string, string>;
	names?: Record<string, string>;
	colors?: Record<string, string>;
}
export function categoryName(plan: Catalog | null | undefined, key: string) {
	return plan?.names && Object.hasOwn(plan.names, key) ? plan.names[key] : key;
}
export function groupFor<T extends Group>(groups: T[], category: string, override?: string | null) {
	if (override === 'none') return undefined;
	return groups.find((g) => g.id === override) ?? groups.find((g) => g.categories.includes(category));
}
export function budgetRows(groups: Group[], transactions: Transaction[]) {
	const rows = groups.map((g) => ({ ...g, spent: 0, entries: [] as Transaction[] }));
	const unassigned = {
		id: 'none',
		title: '예산 미지정',
		icon: '📌',
		amount: 0,
		categories: [],
		spent: 0,
		entries: [] as Transaction[],
	};
	for (const tx of transactions) {
		if (tx.is_income) continue;
		const row = groupFor(rows, tx.category, tx.budget_override) ?? unassigned;
		row.entries.push(tx);
		row.spent += tx.transaction_type === 'cancellation' ? -tx.amount : tx.amount;
	}
	return { rows, unassigned };
}
export function dailyAllowance(balance: number, days: number) {
	return days > 0 ? Math.floor(Math.max(0, balance) / days) : null;
}
export function budgetStats(month: string, today: string, amount: number, spent: number, day = 1) {
	const days = spendingPeriod(month, day).dates.filter((date) => date >= today).length;
	const balance = amount - spent;
	const rate = (Math.max(0, spent) * 100) / amount;
	const status =
		balance < 0
			? '예산 초과'
			: balance === 0
				? '예산 소진'
				: rate >= 90
					? '소진 임박'
					: rate >= 80
						? '주의'
						: '';
	return { days, balance, rate, status, daily: dailyAllowance(balance, days) };
}
