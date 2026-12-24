export function adjacentDay(day: string, offset: -1 | 1) {
	const date = new Date(day + 'T00:00:00Z');
	date.setUTCDate(date.getUTCDate() + offset);
	const result = date.toISOString().slice(0, 10);
	return result >= '1900-01-01' && result <= '9999-12-31' ? result : null;
}
export function showEmptyDay(enabled: boolean, day: string, today: string, spending: Set<string>) {
	return enabled && day <= today && !spending.has(day);
}
export function swipeDirection(dx: number, dy: number) {
	return Math.abs(dx) >= 48 && Math.abs(dx) > 1.5 * Math.abs(dy) ? (dx < 0 ? 1 : -1) : 0;
}

export function monthGrid(year: number, month: number) {
	const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
	const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
	const length = Math.ceil((first + lastDay) / 7) * 7;
	const days = Array.from({ length }, (_, i) => {
		const n = i - first + 1;
		return { day: new Date(Date.UTC(year, month, n)).getUTCDate(), outside: n < 1 || n > lastDay };
	});
	return { lastDay, days };
}
