export const themes: Record<string, string[]> = {
	blue: ['블루', '#2861cd'],
	green: ['에메랄드', '#00836c'],
	purple: ['라벤더', '#7444cd'],
	pink: ['로즈', '#be3a68'],
	orange: ['오렌지', '#bf500a'],
	sky: ['스카이', '#007aab'],
	brown: ['모카', '#895a43'],
	gray: ['차콜', '#465365'],
};
export const methods = ['현금', '카드', '계좌이체'];

export function themeColor(theme: string) {
	return /^#[a-f\d]{6}$/i.test(theme) ? theme : (themes[theme]?.[1] ?? themes.blue[1]);
}

export function foreground(color: string) {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const n = parseInt(color.slice(i, i + 2), 16) / 255;
		return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
	});
	const light = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179;
	return light ? '#000' : '#fff';
}
export function themeStyles(theme: string) {
	const color = themeColor(theme);
	const light = foreground(color) === '#000';
	return {
		'--accent': color,
		'--on-accent': light ? '#000' : '#fff',
		'--cash-in': light ? '#003b23' : '#a5ffcb',
		'--cash-out': light ? '#630015' : '#ffc6c6',
		'--accent-text': light ? 'color-mix(in srgb, var(--accent), black 48%)' : color,
	} as React.CSSProperties;
}
