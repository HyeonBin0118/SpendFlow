import type { CalendarStyle } from '../../src/calendarStyle';
import type { HiddenMenus, SectionKey } from '../../src/navigation';
let accountId: string | undefined;
export interface User {
	monthlyColor?: string | null;
	recurring?: import('../../src/recurring').Recurring;
	calendarStyle?: CalendarStyle;
	dashboard: SectionKey[] | null;
	hidden_menus: HiddenMenus;
	cycle_start: number;
	id: string;
	email: string;
	display_name: string | null;
	username: string | null;
	is_master: number;
	headline: string;
	theme: string;
	avatar: string;
	dark: number | null;
	members?: number;
	expires?: string | null;
}

import type { Transaction } from './transaction';
export type { Transaction } from './transaction';

export async function getMe(bind = true): Promise<User | null> {
	const response = await fetch('/api/me', {
		credentials: 'include',
	});

	if (response.status === 401) {
		return null;
	}

	if (!response.ok) {
		throw new Error('사용자 정보 조회 실패');
	}

	const account: User = await response.json();
	if (bind) accountId = account.id;
	return account;
}

export async function getTransactions(month: string): Promise<Transaction[]> {
	const response = await authenticatedFetch(`/api/transactions?month=${encodeURIComponent(month)}`, {
		credentials: 'include',
	});

	if (!response.ok) {
		throw new Error('결제 내역 조회 실패');
	}

	const data = await response.json();

	return data.transactions;
}

// 결제 내역 수정
export async function updateTransaction(
	id: string,
	category: string,
	memo: string,
	remember: boolean,
	budget_override: string | null,
) {
	const response = await authenticatedFetch(`/api/transactions/${encodeURIComponent(id)}`, {
		method: 'PATCH',
		credentials: 'include',
		headers: {
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({
			category,
			memo,
			remember,
			budget_override,
		}),
	});

	if (!response.ok) {
		throw new Error('결제 내역 수정 실패');
	}

	return response.json();
}

// 결제 내역 삭제
export async function deleteTransaction(id: string) {
	const response = await authenticatedFetch(`/api/transactions/${encodeURIComponent(id)}`, {
		method: 'DELETE',
		credentials: 'include',
	});

	if (!response.ok) {
		throw new Error('결제 내역 삭제 실패');
	}

	return response.json();
}

export interface Budget {
	month: string;
	amount: number | null;
}

// 월간 예산 조회
export async function getBudget(month: string): Promise<Budget> {
	const response = await authenticatedFetch(`/api/budget?month=${encodeURIComponent(month)}`, {
		credentials: 'include',
	});

	if (!response.ok) {
		throw new Error('예산 조회 실패');
	}

	return response.json();
}

// 월간 예산 설정 및 수정
export async function updateBudget(month: string, amount: number) {
	const response = await authenticatedFetch(`/api/budget?month=${encodeURIComponent(month)}`, {
		method: 'PUT',
		credentials: 'include',
		headers: {
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({ amount }),
	});

	if (!response.ok) {
		throw new Error('예산 저장 실패');
	}

	return response.json();
}

// 월간 예산 설정 해제
export async function deleteBudget(month: string) {
	const response = await authenticatedFetch(`/api/budget?month=${encodeURIComponent(month)}`, {
		method: 'DELETE',
		credentials: 'include',
	});

	if (!response.ok) {
		throw new Error('예산 삭제 실패');
	}

	return response.json();
}

export async function authenticatedFetch(path: string, init?: RequestInit) {
	const headers = new Headers(init?.headers);
	if (accountId) headers.set('X-SpendFlow-User', accountId);
	const response = await fetch(path, { ...init, headers });
	if (response.status === 401) location.replace('/');
	return response;
}
export async function apiRequest(path: string, init?: RequestInit) {
	const response = await authenticatedFetch(path, init);
	if (!response.ok) throw new Error('요청 실패');
	return response.json();
}

export async function post(path: string, body: unknown) {
	const res = await authenticatedFetch('/api/' + path, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});
	const data = await res.json();
	if (!res.ok) throw new Error(data.error || '저장에 실패했습니다.');
	return data;
}
