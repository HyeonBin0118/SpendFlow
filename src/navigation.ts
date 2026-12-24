export const optionalMenus = {
	calendar: '캘린더',
	history: '조회',
	analysis: '소비 분석',
	theme: '라이트 / 다크 모드',
	logout: '로그아웃',
};
export const dashboardCards = {
	monthly: '월간 소비',
	today: '오늘 소비',
	average: '일평균 소비',
};
export const dashboardSections = {
	...dashboardCards,
	budget: '월간 예산',
	calendar: '소비 캘린더',
	recent: '최근 거래 내역',
	categories: '카테고리별 소비',
};
export type SectionKey = keyof typeof dashboardSections;
export const defaultLayout = Object.keys(dashboardSections) as SectionKey[];
export function validLayout(value: unknown): value is SectionKey[] {
	return (
		Array.isArray(value) &&
		value.length <= defaultLayout.length &&
		new Set(value).size === value.length &&
		value.every((key) => defaultLayout.includes(key))
	);
}
export const budgetOptions = {
	totalMeter: '전체 예산 사용률',
	totalDaily: '전체 하루 권장 소비',
	groupDaily: '항목별 하루 권장 소비',
};
export const monthlyOptions = { incomeTotal: '수입 합계', netIncome: '수입 − 지출' };
export const displayOptions = { ...monthlyOptions, ...optionalMenus, ...dashboardCards, ...budgetOptions };
export type MenuKey = keyof typeof displayOptions;
export type HiddenMenus = Partial<Record<MenuKey, boolean>>;
