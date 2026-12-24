export function getKoreanDate(now = Date.now()) {
	return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function ledgerTitle(koreanDate: string) {
	return Number(koreanDate.slice(5, 7)) + '월 가계부';
}
