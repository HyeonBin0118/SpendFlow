export const amountKeys = ['expense', 'income', 'high', 'empty'] as const;
export type CalendarStyle = { showEmpty: boolean; highlight: boolean } & Partial<
	Record<(typeof amountKeys)[number], string>
>;
export const defaultCalendar: CalendarStyle = { showEmpty: false, highlight: true };
export function validCalendar(value: unknown): value is CalendarStyle {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	const input = value as Record<string, unknown>;
	return (
		typeof input.showEmpty === 'boolean' &&
		typeof input.highlight === 'boolean' &&
		Object.keys(input).every(
			(key) =>
				key === 'showEmpty' ||
				key === 'highlight' ||
				(amountKeys.some((k) => k === key) &&
					typeof input[key] === 'string' &&
					/^#[0-9a-f]{6}$/i.test(input[key])),
		)
	);
}
