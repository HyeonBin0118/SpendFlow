import type { CSSProperties } from 'react';
import { amountKeys, type CalendarStyle } from '../../src/calendarStyle';
export function palette(dark: boolean) {
	return dark
		? { expense: '#aacbff', income: '#6ee7b7', high: '#ff8594', empty: '#c4b5fd' }
		: { expense: '#245ec9', income: '#047857', high: '#d12339', empty: '#7542b0' };
}
export function amountStyles(style: CalendarStyle, dark: boolean) {
	const colors = { ...palette(dark), ...style };
	return Object.fromEntries(amountKeys.map((key) => ['--amount-' + key, colors[key]])) as CSSProperties;
}
