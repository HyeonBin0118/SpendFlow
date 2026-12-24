// Dates are KST calendar keys. UTC arithmetic keeps the device time zone out of date calculations.
export function shiftMonth(month: string, offset: number) {
	const [year, m] = month.split('-').map(Number);
	return new Date(Date.UTC(year, m - 1 + offset, 1)).toISOString().slice(0, 7);
}

function boundary(month: string, day: number) {
	const [year, m] = month.split('-').map(Number);
	const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
	return month + '-' + String(Math.min(day, last)).padStart(2, '0');
}

export function periodMonth(date: string, day: number) {
	const month = date.slice(0, 7);
	return date < boundary(month, day) ? shiftMonth(month, -1) : month;
}

export function rangeLabel(period: ReturnType<typeof spendingPeriod>) {
	return [period.start, period.end].map((date) => date.slice(5).replace('-', '/')).join(' ~ ');
}

export function spendingPeriod(month: string, day: number) {
	const start = boundary(month, day);
	const until = boundary(shiftMonth(month, 1), day);
	const dates: string[] = [];
	for (let ms = Date.parse(start); ms < Date.parse(until); ms += 86400000) {
		dates.push(new Date(ms).toISOString().slice(0, 10));
	}
	const end = dates[dates.length - 1];
	const contains = (date: string) => date >= start && date < until;
	return { month, start, end, until, dates, contains };
}
