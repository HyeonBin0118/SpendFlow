export interface Transaction {
	is_income?: number;
	id: string;
	merchant: string;
	method: string;
	manual: number;
	budget_override: string | null;
	amount: number;
	category: string;
	card_company: string;
	card_last4: string | null;
	transaction_date: string;
	transaction_time: string;
	transaction_type: 'approval' | 'cancellation';
	payment_type: 'lump_sum' | 'installment';
	installment_months: number | null;
	memo: string;
}
