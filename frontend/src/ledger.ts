import type { Transaction } from './transaction';
export function signedAmount(item: Transaction) {
	return item.transaction_type === 'cancellation' ? -item.amount : item.amount;
}

export function splitLedger(items: Transaction[]) {
	const expenses = items.filter((item) => !item.is_income);
	const income = items.reduce((total, item) => total + (item.is_income ? item.amount : 0), 0);
	const spent = expenses.reduce((total, item) => total + signedAmount(item), 0);
	return { expenses, income, spent, net: income - spent };
}

