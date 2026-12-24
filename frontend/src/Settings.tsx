import { useState, useId, type ReactNode } from 'react';
import {
	ChevronDown,
	LayoutDashboard,
	CalendarDays,
	Wallet,
	Tags,
	Palette,
	UserRound,
	MessageSquare,
	type LucideIcon,
} from 'lucide-react';
const groups: [string, string, LucideIcon][] = [
	['대시보드와 메뉴', '순서 · 미리보기 · 월간 소비 · 메뉴 구성', LayoutDashboard],
	['소비 캘린더', '고정 지출 · 무지출 · 금액 색상과 강조', CalendarDays],
	['월간 집계와 예산', '집계 시작일 · 예산 사용률 · 하루 권장 소비', Wallet],
	['카테고리', '지출 · 수입 · 자동 분류 규칙', Tags],
	['프로필과 화면', '프로필 · 테마 · 다크 모드 · 홈 화면 아이콘', Palette],
	['문자 등록', '누락 문자 다시 등록', MessageSquare],
	['계정과 로그인', '아이디 · 비밀번호 · 단축어 토큰 · 로그아웃', UserRound],
];
export function Settings({
	dashboard,
	calendar,
	budget,
	categories,
	profile,
	sms,
	account,
}: Record<'dashboard' | 'calendar' | 'budget' | 'categories' | 'profile' | 'sms' | 'account', ReactNode>) {
	const [open, setOpen] = useState<number | null>(null);
	const prefix = useId();
	const panels = [dashboard, calendar, budget, categories, profile, sms, account];
	return (
		<div className="settings-stack">
			{groups.map(([title, hint, Icon], i) => {
				const expanded = open === i;
				const id = prefix + i;
				return (
					<section className="settings-group" key={title}>
						<h2>
							<button
								type="button"
								aria-expanded={expanded}
								aria-controls={id}
								onClick={(e) => {
									const button = e.currentTarget;
									setOpen(expanded ? null : i);
									if (!expanded)
										requestAnimationFrame(() => {
											if (button.getBoundingClientRect().top < 80) button.scrollIntoView({ block: 'start' });
										});
								}}
							>
								<Icon size={21} />
								<span>
									{title}
									<small>{hint}</small>
								</span>
								<ChevronDown size={18} />
							</button>
						</h2>
						<div id={id} hidden={!expanded} className="settings-panel">
							{panels[i]}
						</div>
					</section>
				);
			})}
		</div>
	);
}
