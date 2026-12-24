export const presets = {
	shinhan: '신한카드',
	samsung: '삼성카드',
	kakaobank: '카카오뱅크',
	baemin: '배민',
	netflix: '넷플릭스',
	youtube: '유튜브 프리미엄',
	disney: '디즈니+',
	tving: '티빙',
	coupang: '쿠팡 와우',
	naver: '네이버플러스',
	spotify: '스포티파이',
	apple: '애플 뮤직',
	cloud: 'iCloud+',
	melon: '멜론',
	mobile: '통신비',
	house: '월세',
	energy: '공과금',
	insurance: '보험료',
};
export type Schedule = { name: string; day: number; icon: string; amount: number | null };
export type Recurring = { enabled: boolean; legend: boolean; items: Schedule[] };
export const defaults: Recurring = { enabled: true, legend: true, items: [] };
export const maxItems = 30;
export const jpeg = 'data:image/jpeg;base64,';
export const emojiPattern =
	/^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u;
function iconValid(icon: unknown) {
	if (typeof icon !== 'string') return false;
	if (Object.hasOwn(presets, icon) || (icon.length <= 48 && emojiPattern.test(icon))) return true;
	if (icon.length > 3000 || !icon.startsWith(jpeg + '/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(icon.slice(jpeg.length))) return false;
	try {
		return atob(icon.slice(jpeg.length)).endsWith('\xff\xd9');
	} catch {
		return false;
	}
}
export function validRecurring(input: unknown): input is Recurring {
	const r = input as Recurring;
	return (
		!!r &&
		Object.keys(r).length === 3 &&
		typeof r.enabled === 'boolean' &&
		typeof r.legend === 'boolean' &&
		Array.isArray(r.items) &&
		r.items.length <= maxItems &&
		r.items.every(
			(s) =>
				s &&
				Object.keys(s).length === 4 &&
				typeof s.name === 'string' &&
				!!s.name.trim() &&
				s.name.length <= 24 &&
				!/[\u0000-\u001f]/.test(s.name) &&
				Number.isInteger(s.day) &&
				s.day >= 1 &&
				s.day <= 31 &&
				iconValid(s.icon) &&
				(s.amount === null || (Number.isInteger(s.amount) && s.amount > 0 && s.amount <= 999999999)),
		)
	);
}
export function forMonth(settings: Recurring, lastDay: number) {
	const days = new Map<number, Schedule[]>();
	if (settings.enabled)
		for (const item of settings.items) {
			const day = Math.min(lastDay, item.day);
			if (!days.has(day)) days.set(day, []);
			days.get(day)!.push(item);
		}
	return days;
}
