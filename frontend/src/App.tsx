import { getKoreanDate, ledgerTitle } from './ledgerTitle';
import { Settings as SettingsPanel } from './Settings';
import { defaultCalendar } from '../../src/calendarStyle';
import { amountStyles } from './amountStyles';
import { defaults as defaultRecurring, forMonth } from '../../src/recurring';
import { DayMark, ScheduleList, RecurringSettings } from './Recurring';
import { CalendarSettings } from './CalendarSettings';
import { monthGrid, adjacentDay, showEmptyDay } from './calendarDays';
import { incomeTypes, incomeIcons } from '../../src/income';
import { signedAmount, splitLedger } from './ledger';
import { MonthlyColor } from './MonthlyColor';
import { Dashboard, DashboardSettings } from './Dashboard';
import { defaultLayout, dashboardCards, validLayout } from '../../src/navigation';
import { categoryName } from './budget';
import { CategorySettings } from './CategorySettings';
import { HomeIconSettings } from './HomeIconSettings';
import { MenuSettings } from './MenuSettings';
import type { MenuKey } from '../../src/navigation';
import { CycleSettings } from './CycleSettings';
import { periodMonth, shiftMonth, spendingPeriod, rangeLabel } from '../../src/period';
import { groupFor, type Plan } from './budget';
import { apiRequest } from './api';
import { DayDialog } from './DayDialog';
import { themeStyles, methods, foreground } from './options';
import { Profile, Avatar } from './Profile';
import { Manual } from './Manual';
import { Account } from './Account';
import { CategoryRing } from './CategoryRing';
import { post } from './api';
import { Replay } from './Replay';
import { BudgetCard } from './BudgetCard';
import { Login } from './Login';
import { Rules } from './Rules';
import { useState, useEffect, useLayoutEffect } from 'react';

import {
	LayoutDashboard,
	CalendarDays,
	CreditCard,
	ChartPie,
	Settings,
	ChevronLeft,
	ChevronRight,
	Car,
	Store,
	Package,
	Scissors,
	HeartPulse,
	Gamepad2,
	Repeat,
	Bus,
	Smartphone,
	CircleHelp,
	Shapes,
	Fuel,
	ShoppingBag,
	Utensils,
	Coffee,
	Moon,
	Sun,
	RefreshCw,
	LogOut,
	X,
	Trash2,
	Save,
} from 'lucide-react';

import { ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, AreaChart, Area, Legend } from 'recharts';

import { getMe, getTransactions, updateTransaction, deleteTransaction } from './api';

import type { User, Transaction } from './api';

import './App.css';
const defaults = [
	'식비',
	'카페',
	'편의점',
	'주유비',
	'차량 유지비',
	'쇼핑',
	'생활용품',
	'미용',
	'의료·건강',
	'여가·취미',
	'구독',
	'교통비',
	'통신비',
	'기타',
	'미분류',
];

const menus: { name: string; icon: typeof LayoutDashboard; label?: string; key?: MenuKey }[] = [
	{ name: '대시보드', icon: LayoutDashboard },
	{ name: '캘린더', icon: CalendarDays, key: 'calendar' },
	{ name: '결제 내역', label: '조회', icon: CreditCard, key: 'history' },
	{ name: '소비 분석', icon: ChartPie, key: 'analysis' },
	{ name: '설정', icon: Settings },
];

const categoryColors: Record<string, string> = {
	식비: '#5288ff',
	주유비: '#34c9a0',
	쇼핑: '#a78bfa',
	카페: '#f5b85c',
	생활용품: '#ec7cae',
	편의점: '#22b8cf',
	'차량 유지비': '#0786af',
	미용: '#d65ab5',
	'의료·건강': '#e24c60',
	'여가·취미': '#7352d5',
	구독: '#b5793d',
	교통비: '#149087',
	통신비: '#6474cc',
	기타: '#708154',
	미분류: '#94a3b8',
};

function getCategoryColor(category: string) {
	if (Object.hasOwn(categoryColors, category)) return categoryColors[category];
	const hue = Array.from(category).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 0);
	return (
		'#' +
		[0, 4, 2]
			.map((n) => {
				const k = (n + hue / 30) % 12;
				return Math.round(255 * (0.53 - 0.2914 * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
					.toString(16)
					.padStart(2, '0');
			})
			.join('')
	);
}

function getCategoryIcon(category: string) {
	switch (category) {
		case '주유비':
			return Fuel;
		case '차량 유지비':
			return Car;
		case '생활용품':
			return Package;
		case '편의점':
			return Store;
		case '미용':
			return Scissors;
		case '의료·건강':
			return HeartPulse;
		case '여가·취미':
			return Gamepad2;
		case '구독':
			return Repeat;
		case '교통비':
			return Bus;
		case '통신비':
			return Smartphone;
		case '기타':
			return Shapes;
		case '미분류':
			return CircleHelp;
		case '쇼핑':
			return ShoppingBag;
		case '식비':
			return Utensils;
		case '카페':
			return Coffee;
		default:
			return CreditCard;
	}
}

function formatMoney(value: number) {
	return value.toLocaleString('ko-KR') + '원';
}

const methodEmoji: Record<string, string> = { 카드: '💳', 현금: '💵', 계좌이체: '💸' };

function useMonthData(month: string, refresh: number, enabled: boolean) {
	const key = month + ':' + refresh;
	const [result, setResult] = useState<{ key: string; transactions: Transaction[]; failed: boolean }>();
	useEffect(() => {
		if (!enabled) return;
		let active = true;
		getTransactions(month)
			.then((transactions) => {
				if (active) setResult({ key, transactions, failed: false });
			})
			.catch(() => {
				if (active) setResult({ key, transactions: [], failed: true });
			});
		return () => {
			active = false;
		};
	}, [enabled, key, month]);
	return result?.key === key ? { ...result, loading: false } : { transactions: [], failed: false, loading: true };
}
function App() {
	const [activeMenu, setActiveMenu] = useState('대시보드');

	const [searchQuery, setSearchQuery] = useState('');

	const [method, setMethod] = useState('전체');
	const [manual, setManual] = useState(false);
	const [manualChanged, setManualChanged] = useState(false);
	const [kind, setKind] = useState('전체');
	const [categoryFilter, setCategoryFilter] = useState('');
	const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);

	const [editCategory, setEditCategory] = useState('');
	const [editMemo, setEditMemo] = useState('');
	const [rememberCategory, setRememberCategory] = useState(true);
	const [saving, setSaving] = useState(false);
	const [modalError, setModalError] = useState('');

	const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');
	useLayoutEffect(() => {
		const root = document.documentElement;
		root.dataset.theme = dark ? 'dark' : 'light';
		const background = getComputedStyle(root).getPropertyValue('--background').trim();
		document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
	}, [dark]);

	const [date, setDate] = useState(() => new Date(getKoreanDate() + 'T00:00:00'));

	const [user, setUser] = useState<User | null>(null);
	const [authLoading, setAuthLoading] = useState(true);
	const [authError, setError] = useState('');

	const [override, setOverride] = useState('');
	const [planState, setPlanState] = useState<{ key: string; plan: Plan | null }>();
	const [refreshKey, setRefreshKey] = useState(0);

	const [selectedDay, setSelectedDay] = useState<number | null>(null);

	const year = date.getFullYear();
	const month = date.getMonth();

	const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;

	const [today, setToday] = useState(getKoreanDate);
	useLayoutEffect(() => {
		document.title = ledgerTitle(today);
	}, [today]);
	const startDay = user?.cycle_start ?? 1;
	const custom = startDay !== 1;
	const [earlier, setEarlier] = useState<boolean | null>(null);
	const before = custom && (earlier ?? periodMonth(today, startDay) !== today.slice(0, 7));
	const periods = [spendingPeriod(shiftMonth(monthKey, -1), startDay), spendingPeriod(monthKey, startDay)];
	const period = periods[before ? 0 : 1];
	const previousMonthKey = shiftMonth(period.month, -1);
	const prior = spendingPeriod(previousMonthKey, startDay);
	const planMonth = selectedTransaction ? periodMonth(selectedTransaction.transaction_date, startDay) : period.month;
	const planKey = planMonth + ':' + refreshKey;
	const plan = planState?.key === planKey ? planState.plan : undefined;
	const catalog = plan ?? planState?.plan;
	const archived = catalog?.archived ?? [];
	const categories = [...defaults, ...(catalog?.custom ?? [])].filter((name) => !archived.includes(name));
	const incomeCatalog = catalog?.income;
	const incomeCategories = [...incomeTypes, ...(incomeCatalog?.custom ?? [])].filter((c) => !incomeCatalog?.archived?.includes(c));
	const incomeEmojis = new Map(Object.entries({ ...incomeIcons, ...incomeCatalog?.emojis }));
	const incomeColors = new Map(Object.entries(incomeCatalog?.colors ?? {}));
	const incomeColor = (key: string) => incomeColors.get(key) ?? '#d1fae5';
	const incomeLabel = (key: string) => (incomeEmojis.get(key) ?? '💰') + ' ' + categoryName(incomeCatalog, key);
	const emojis = new Map(Object.entries(catalog?.emojis ?? {}));
	const nameFor = (key: string) => categoryName(catalog, key);
	const colors = new Map(Object.entries(catalog?.colors ?? {}));
	const colorFor = (name: string) => colors.get(name) ?? getCategoryColor(name);
	const labelFor = (name: string) => (emojis.has(name) ? emojis.get(name) + ' ' : '') + nameFor(name);
	useEffect(() => {
		if (!user) return;
		let active = true;
		apiRequest('/api/plans?month=' + planMonth)
			.then((plan) => {
				if (active) setPlanState({ key: planKey, plan });
			})
			.catch(() => {
				if (active) setPlanState({ key: planKey, plan: null });
			});
		return () => {
			active = false;
		};
	}, [user, planMonth, planKey]);
	const current = useMonthData(period.month, refreshKey, !!user);
	const next = useMonthData(shiftMonth(period.month, 1), refreshKey, !!user && custom);
	const previous = useMonthData(previousMonthKey, refreshKey, !!user && activeMenu === '소비 분석');
	const calendarItems = before ? next.transactions : current.transactions;
	const available = custom ? [...next.transactions, ...current.transactions] : current.transactions;
	const ledger = custom ? available.filter((item) => period.contains(item.transaction_date)) : available;
	const { expenses: transactions, income: monthlyIncome, spent: monthlyTotal, net } = splitLedger(ledger);
	const loading = current.loading || (custom && next.loading);
	const error = authError || (current.failed || (custom && next.failed) ? '결제 내역을 불러오지 못했습니다.' : '');
	const previousTransactions = (
		custom
			? [...current.transactions, ...previous.transactions].filter((item) => prior.contains(item.transaction_date))
			: previous.transactions
	).filter((item) => !item.is_income);
	const analysisPending = previous.loading;
	const analysisError = previous.failed ? '지난달 소비 데이터를 불러오지 못했습니다.' : '';
	useEffect(() => {
		const tick = () => setToday(getKoreanDate());
		const timer = setInterval(tick, 30000);
		window.addEventListener('focus', tick);
		window.addEventListener('pageshow', tick);
		document.addEventListener('visibilitychange', tick);
		return () => {
			clearInterval(timer);
			window.removeEventListener('focus', tick);
			window.removeEventListener('pageshow', tick);
			document.removeEventListener('visibilitychange', tick);
		};
	}, []);

	// 테마 저장
	useEffect(() => {
		localStorage.setItem('theme', dark ? 'dark' : 'light');
	}, [dark]);

	useEffect(() => {
		if (!user) return;
		const check = () => {
			if (!document.hidden)
				getMe(false)
					.then((current) => {
						if (current?.id !== user.id) location.replace('/');
					})
					.catch(() => {});
		};
		document.addEventListener('visibilitychange', check);
		window.addEventListener('pageshow', check);
		return () => {
			document.removeEventListener('visibilitychange', check);
			window.removeEventListener('pageshow', check);
		};
	}, [user]);
	// 로그인 사용자 확인
	useEffect(() => {
		let active = true;
		getMe()
			.then((data) => {
				if (active) {
					setUser(data);
					if (data && data.dark !== null) setDark(!!data.dark);
				}
			})
			.catch(() => {
				if (active) setError('사용자 정보를 불러오지 못했습니다.');
			})
			.finally(() => {
				if (active) setAuthLoading(false);
			});
		return () => {
			active = false;
		};
	}, []);

	// 결제 상세 팝업 열기
	function openTransaction(item: Transaction) {
		setSelectedTransaction(item);
		setOverride(item.budget_override ?? '');
		setEditCategory(item.category || '미분류');
		setEditMemo(item.memo || '');
		setRememberCategory(false);
		setModalError('');
	}

	// 결제 상세 팝업 닫기
	function closeTransaction() {
		if (saving) return;

		setSelectedTransaction(null);
		setModalError('');
	}

	// 결제 내역 수정
	async function saveTransaction() {
		if (!selectedTransaction || saving) return;

		setSaving(true);
		setModalError('');

		try {
			if (selectedTransaction.is_income && !editCategory.trim()) {
				setModalError('수입 항목을 입력하세요.');
				return;
			}
			await updateTransaction(selectedTransaction.id, editCategory.trim(), editMemo, rememberCategory, override || null);

			setSelectedTransaction(null);
			setRefreshKey((value) => value + 1);
		} catch {
			setModalError('거래 내역을 저장하지 못했습니다.');
		} finally {
			setSaving(false);
		}
	}

	// 결제 내역 삭제
	async function removeTransaction() {
		if (!selectedTransaction || saving) return;

		const confirmed = window.confirm(
			selectedTransaction.manual
				? '이 직접 입력 내역을 삭제할까요? 삭제하면 복구할 수 없습니다.'
				: '이 결제 내역을 삭제하시겠습니까?\n원문으로 다시 등록할 수 있지만 메모와 직접 변경한 분류는 복구되지 않습니다.',
		);

		if (!confirmed) return;

		setSaving(true);
		setModalError('');

		try {
			await deleteTransaction(selectedTransaction.id);

			setSelectedTransaction(null);
			setRefreshKey((value) => value + 1);
		} catch {
			setModalError('거래 내역을 삭제하지 못했습니다.');
		} finally {
			setSaving(false);
		}
	}

	// 월 변경
	const changeMonth = (offset: number) => {
		setDate(new Date(year, month + offset, 1));
		setSelectedDay(null);
	};

	// 달력 생성
	const { lastDay, days } = monthGrid(year, month);

	// 월간 소비 합계

	// 오늘 결제 내역
	const todayTransactions = transactions.filter((item) => item.transaction_date === today);

	const todayTotal = todayTransactions.reduce((sum, item) => sum + signedAmount(item), 0);

	// 일평균 소비
	const activePeriod = period.contains(today);
	const analysisDates = period.dates.filter((date) => date <= today);
	const elapsedDays = analysisDates.length || period.dates.length;

	const average = Math.round(monthlyTotal / Math.max(elapsedDays, 1));

	// 날짜별 소비 합계
	const dailyTotals: Record<string, number> = Object.create(null);

	const spendingDays = new Set<string>();
	const dailyIncome: Record<string, number> = Object.create(null);
	for (const item of available) {
		if (!item.is_income && item.transaction_type === 'approval') spendingDays.add(item.transaction_date);
		const totals = item.is_income ? dailyIncome : dailyTotals;
		totals[item.transaction_date] = (totals[item.transaction_date] || 0) + signedAmount(item);
	}

	// 카테고리별 소비 합계
	const categoryTotals: Record<string, number> = Object.create(null);

	for (const item of transactions) {
		const category = item.category || '미분류';

		categoryTotals[category] = (categoryTotals[category] || 0) + signedAmount(item);
	}

	const categoryData = Object.entries(categoryTotals)
		.filter(([, value]) => value > 0)
		.map(([name, value]) => ({
			name,
			value,
			color: colorFor(name),
		}))
		.sort((a, b) => b.value - a.value);

	// 소비 분석: 선택 월과 직전 월 전체 비교
	const previousTotal = previousTransactions.reduce((sum, item) => sum + signedAmount(item), 0);
	const spendingDifference = monthlyTotal - previousTotal;
	const spendingRate = previousTotal > 0 ? (spendingDifference / previousTotal) * 100 : null;

	const dailyChartData: { day: string; amount: number; cumulative: number }[] = [];
	for (const dateKey of analysisDates) {
		const amount = dailyTotals[dateKey] ?? 0;
		dailyChartData.push({
			day: custom ? dateKey.slice(5).replace('-', '/') : Number(dateKey.slice(8)) + '일',
			amount,
			cumulative: (dailyChartData.at(-1)?.cumulative ?? 0) + amount,
		});
	}
	const previousCategoryTotals: Record<string, number> = Object.create(null);
	for (const item of previousTransactions) {
		const category = item.category || '미분류';
		previousCategoryTotals[category] = (previousCategoryTotals[category] || 0) + signedAmount(item);
	}
	const historyCategories = [...new Set([...categories, ...Object.keys(categoryTotals)])];
	const categoryComparison = [...new Set([...historyCategories, ...Object.keys(previousCategoryTotals)])]
		.map((category) => ({
			name: nameFor(category),
			current: categoryTotals[category] || 0,
			previous: previousCategoryTotals[category] || 0,
		}))
		.filter((item) => item.current !== 0 || item.previous !== 0)
		.sort((a, b) => b.current - a.current);
	const topCategory = categoryData[0];
	const topSpendingDay = Object.entries(dailyTotals)
		.filter(([date, amount]) => period.contains(date) && amount > 0)
		.sort((a, b) => b[1] - a[1])[0];

	// 선택한 날짜의 결제 내역
	const selectedDate = selectedDay ? `${monthKey}-${String(selectedDay).padStart(2, '0')}` : null;

	const isIncome = !!selectedTransaction?.is_income;
	const entryName = (item: Transaction) => (item.is_income ? categoryName(incomeCatalog, item.category) : nameFor(item.category));
	const editChoices = isIncome ? incomeCategories : categories;
	const editLabel = isIncome ? incomeLabel : labelFor;
	const incomeHistory = [...new Set([...incomeCategories, ...ledger.filter((item) => item.is_income).map((item) => item.category)])];
	const filteredTransactions = ledger.filter((item) => {
		if (kind !== '전체' && (kind === '수입') !== !!item.is_income) return false;
		const query = searchQuery.trim().toLowerCase();

		const matchesSearch =
			!query ||
			item.merchant.toLowerCase().includes(query) ||
			(item.memo || '').toLowerCase().includes(query) ||
			entryName(item).toLowerCase().includes(query);

		const matchesCategory = categoryFilter === '' || ((kind === '수입') === !!item.is_income && item.category === categoryFilter);

		return matchesSearch && matchesCategory && (method === '전체' || method === item.method);
	});

	const filtered = splitLedger(filteredTransactions);
	const visibleTransactions = activeMenu === '결제 내역' ? filteredTransactions : ledger.slice(0, 10);

	const dayItems = selectedDate ? calendarItems.filter((item) => item.transaction_date === selectedDate) : [];
	function renderRows(items: Transaction[], view: 'list' | 'calendar' = 'list') {
		return items.map((item) => {
			const Icon = getCategoryIcon(item.category);
			const color = item.is_income ? incomeColor(item.category) : colorFor(item.category);

			return (
				<div
					className="transaction clickable"
					key={item.id}
					role="button"
					tabIndex={0}
					onClick={() => openTransaction(item)}
					onKeyDown={(event) => {
						if (event.key === 'Enter' || event.key === ' ') {
							event.preventDefault();
							openTransaction(item);
						}
					}}
				>
					<div
						className="transaction-icon"
						style={{
							background: color,
							color: foreground(color),
						}}
					>
						{item.is_income ? (
							<span className="category-emoji">{incomeEmojis.get(item.category) ?? '💰'}</span>
						) : emojis.has(item.category) ? (
							<span className="category-emoji">{emojis.get(item.category)}</span>
						) : (
							<Icon size={22} />
						)}
					</div>

					<div className="transaction-info">
						<strong>{item.merchant || entryName(item)}</strong>
						{view === 'calendar' && item.memo?.trim() && <small className="day-memo">{item.memo.trim()}</small>}
						{view === 'list' && (
							<small>
								{item.transaction_type === 'cancellation' ? '취소 · ' : ''}
								{item.payment_type === 'installment' && item.installment_months ? item.installment_months + '개월 할부 · ' : ''}
								{item.manual ? '직접 입력 · ' : ''}
								{item.method} · {item.is_income ? '수입' : entryName(item)} · {item.transaction_date} {item.transaction_time}
							</small>
						)}
					</div>

					<strong className={item.is_income ? 'income-value' : 'expense-value'}>
						{view === 'calendar' && methodEmoji[item.method] && (
							<span role="img" aria-label={item.method} title={item.method}>
								{methodEmoji[item.method]}
							</span>
						)}
						{item.is_income ? '+' : ''}
						{formatMoney(signedAmount(item))}
					</strong>
				</div>
			);
		});
	}
	async function toggleDark() {
		try {
			await post('dark', { dark: !dark });
			setDark(!dark);
		} catch {
			alert('화면 설정을 저장하지 못했습니다.');
		}
	}
	if (authLoading) {
		return <div className="status-page">불러오는 중...</div>;
	}

	if (!user) return <Login dark={dark} initialError={error} />;
	const recurring = user.recurring ?? defaultRecurring;
	const schedules = forMonth(recurring, lastDay);
	const calendarStyle = user.calendarStyle ?? defaultCalendar;
	const hidden = user.hidden_menus ?? {};
	const layout = validLayout(user.dashboard)
		? user.dashboard
		: defaultLayout.filter((id) => !Object.hasOwn(dashboardCards, id) || !hidden[id as keyof typeof dashboardCards]);
	function saveDisplayOption(key: MenuKey, value: boolean) {
		setUser((current) => current && { ...current, hidden_menus: { ...current.hidden_menus, [key]: value } });
	}

	const sections = {
		monthly: (
			<div className="card primary-card" style={{ color: user.monthlyColor ?? undefined }}>
				<div className="card-label">월간 소비</div>
				<div className="amount">{formatMoney(monthlyTotal)}</div>
				<div className="line">총 {transactions.length}건</div>
				{monthlyIncome > 0 && (!hidden.incomeTotal || !hidden.netIncome) && (
					<div className="cashflow">
						{!hidden.incomeTotal && <span className="cash-in">수입 +{formatMoney(monthlyIncome)}</span>}
						{!hidden.netIncome && (
							<span>
								<span className="cash-in">수입</span> − <span className="cash-out">지출</span> {formatMoney(net)}
							</span>
						)}
					</div>
				)}
			</div>
		),
		today: (
			<div className="card">
				<div className="card-label">{activePeriod ? '오늘 소비' : custom ? '기간 결제 건수' : '해당 월 결제 건수'}</div>

				<div className="amount">{activePeriod ? formatMoney(todayTotal) : `${transactions.length}건`}</div>
			</div>
		),
		average: (
			<div className="card">
				<div className="card-label">일평균 소비</div>
				<div className="amount">{formatMoney(average)}</div>
			</div>
		),
		budget: (
			<BudgetCard
				hidden={hidden}
				key={period.month + ':' + refreshKey}
				month={period.month}
				startDay={startDay}
				spent={monthlyTotal}
				plan={plan}
				categories={categories}
				transactions={transactions}
				open={openTransaction}
				refresh={() => setRefreshKey((k) => k + 1)}
				onCategory={(name) => {
					if (plan) setPlanState({ key: planKey, plan: { ...plan, custom: [...plan.custom, name] } });
				}}
				today={today}
			/>
		),
		calendar: (
			<div className="card">
				<h2>소비 캘린더</h2>

				<div className="calendar">
					{['일', '월', '화', '수', '목', '금', '토'].map((day) => (
						<div className="weekday" key={day}>
							{day}
						</div>
					))}

					{days.map(({ day, outside }, index) => {
						if (outside)
							return (
								<button key={index} className="calendar-day outside-month" disabled aria-hidden="true">
									<span>{day}</span>
								</button>
							);
						const dateKey = `${monthKey}-${String(day).padStart(2, '0')}`;

						const empty = !loading && !error && showEmptyDay(calendarStyle.showEmpty, dateKey, today, spendingDays);
						return (
							<button
								key={index}

								aria-haspopup="dialog"
								aria-expanded={selectedDay === day}
								aria-label={
									day +
									'일 지출 ' +
									formatMoney(dailyTotals[dateKey] ?? 0) +
									(empty ? ' 무지출' : '') +
									(schedules
										.get(day)
										?.map((item) => ' 고정 지출 ' + item.name)
										.join('') ?? '') +
									(dailyIncome[dateKey] ? ' 수입 ' + formatMoney(dailyIncome[dateKey]) : '')
								}
								className={`calendar-day ${selectedDay === day ? 'selected' : ''}`}
								onClick={() => setSelectedDay(day)}
							>
								<span className="rec-date">
									{day}
									<DayMark items={schedules.get(day)} />
								</span>

								{empty && <i className="no-spend-dot" aria-hidden="true" />}
								<CalendarAmount amount={dailyTotals[dateKey]} highlight={calendarStyle.highlight} />
								<CalendarAmount amount={dailyIncome[dateKey]} income />
							</button>
						);
					})}
				</div>
				{recurring.enabled && recurring.legend && <ScheduleList items={recurring.items} />}
			</div>
		),
		categories: (
			<div className="card category-card">
				<h2>카테고리별 소비</h2>
				{Object.values(categoryTotals).some((n) => n < 0) && <p className="muted">순소비가 양수인 항목만 원형 그래프에 표시합니다.</p>}

				{categoryData.length === 0 ? (
					<p className="muted">표시할 소비 데이터가 없습니다.</p>
				) : (
					<>
						<CategoryRing data={categoryData.map((d) => ({ ...d, name: nameFor(d.name) }))} />

						{categoryData.map((item) => (
							<div className="category-row" key={item.name}>
								<span className="category-dot" style={{ background: item.color }} />

								<span>{labelFor(item.name)}</span>
								<strong>{formatMoney(item.value)}</strong>
							</div>
						))}
					</>
				)}
			</div>
		),
		recent: (
			<section className="card transaction-card">
				<h2>{activeMenu === '결제 내역' ? '전체 거래 내역' : '최근 거래 내역'}</h2>

				{activeMenu === '결제 내역' && (
					<>
						<div className="entry-kind" role="group" aria-label="거래 종류">
							{['전체', '지출', '수입'].map((v) => (
								<button
									key={v}
									aria-pressed={kind === v}
									onClick={() => {
										setKind(v);
										setCategoryFilter('');
										setMethod('전체');
									}}
								>
									{v}
								</button>
							))}
						</div>
						<div className="transaction-filters">
							<input
								type="search"
								placeholder="사용처, 카테고리, 메모 검색"
								value={searchQuery}
								onChange={(event) => setSearchQuery(event.target.value)}
							/>

							<select aria-label="카테고리 필터" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
								<option value="">{kind === '수입' ? '수입 항목 전체' : '전체 카테고리'}</option>

								{(kind === '수입' ? incomeHistory : historyCategories).map((category) => (
									<option key={category} value={category}>
										{kind === '수입' ? incomeLabel(category) : labelFor(category)}
									</option>
								))}
							</select>
							<select aria-label="결제 수단 필터" value={method} onChange={(e) => setMethod(e.target.value)}>
								<option value="전체">전체 결제 수단</option>
								{methods
									.filter((m) => kind !== '수입' || m !== '카드')
									.map((m) => (
										<option key={m}>{m}</option>
									))}
							</select>
						</div>

						<div className="filtered-summary">
							<span>총 {visibleTransactions.length}건</span>

							<div className="filter-amounts">
								{kind !== '수입' && (
									<>
										<span>지출</span>
										<strong className="expense-value">{formatMoney(filtered.spent)}</strong>
									</>
								)}
								{kind !== '지출' && (
									<>
										<span>수입</span>
										<strong className="income-value">+{formatMoney(filtered.income)}</strong>
									</>
								)}
							</div>
						</div>
					</>
				)}

				{visibleTransactions.length === 0 && <p className="muted">거래 내역이 없습니다.</p>}

				{renderRows(visibleTransactions)}
			</section>
		),
	};
	return (
		<div style={{ ...themeStyles(user.theme), ...amountStyles(calendarStyle, dark) }} className={`app ${dark ? 'dark' : ''}`}>
			{selectedDate && !manual && !selectedTransaction && (
				<DayDialog
					navigate={(offset) => {
						const nextDate = adjacentDay(selectedDate, offset);
						if (nextDate) {
							setDate(new Date(nextDate + 'T00:00:00'));
							setSelectedDay(Number(nextDate.slice(8)));
						}
					}}
					date={selectedDate}
					schedules={<ScheduleList detail items={schedules.get(selectedDay ?? 0)} />}
					count={dayItems.length}
					income={dailyIncome[selectedDate] ? formatMoney(dailyIncome[selectedDate]) : undefined}
					total={formatMoney(dailyTotals[selectedDate] ?? 0)}
					loading={loading}
					error={error}
					close={() => setSelectedDay(null)}
					add={() => setManual(true)}
					retry={() => setRefreshKey((k) => k + 1)}
				>
					{renderRows(dayItems, 'calendar')}
				</DayDialog>
			)}
			{manual && selectedDate && (
				<Manual
					incomeCategories={incomeCategories}
					incomeLabel={incomeLabel}
					labelFor={labelFor}
					date={selectedDate}
					categories={categories}
					close={() => {
						setManual(false);
						if (manualChanged) setRefreshKey((k) => k + 1);
						setManualChanged(false);
					}}
					saved={(day) => {
						setDate(new Date(day + 'T00:00:00'));
						setSelectedDay(Number(day.slice(8)));
						setSearchQuery('');
						setCategoryFilter('');
						setKind('전체');
						setMethod('전체');
						setManualChanged(true);
					}}
				/>
			)}
			<aside className="sidebar">
				<nav>
					{menus
						.filter((menu) => !menu.key || !hidden[menu.key])
						.map(({ name, label, icon: Icon }) => (
							<button
								key={name}
								className={`nav-item ${activeMenu === name ? 'active' : ''}`}
								onClick={() => {
									window.scrollTo(0, 0);
									setActiveMenu(name);
									setSelectedDay(null);
									setSearchQuery('');
									setCategoryFilter('');
									setKind('전체');
									setMethod('전체');
								}}
							>
								<Icon size={20} />
								<span>{label ?? name}</span>
							</button>
						))}
				</nav>

				<div className="sidebar-bottom">
					{!hidden.theme && (
						<button className="nav-item" onClick={toggleDark} aria-label={dark ? '라이트 모드' : '다크 모드'}>
							{dark ? <Sun size={20} /> : <Moon size={20} />}
							<span>
								{dark ? '라이트' : '다크'}
								<span className="mode-suffix"> 모드</span>
							</span>
						</button>
					)}

					{!hidden.logout && (
						<form action="/logout" method="POST">
							<button className="nav-item">
								<LogOut size={20} />
								<span>로그아웃</span>
							</button>
						</form>
					)}
				</div>
			</aside>

			<main className="main">
				<header className={'header ' + (activeMenu === '대시보드' && !user.headline ? 'no-title' : '')}>
					<div>{activeMenu === '대시보드' ? user.headline && <h1>{user.headline}</h1> : <h1>{activeMenu}</h1>}</div>
					<div className="profile-display">
						<Avatar value={user.avatar} />
					</div>
				</header>

				<div className="month-selector" hidden={activeMenu === '설정'}>
					<button aria-label="이전 달" onClick={() => changeMonth(-1)}>
						<ChevronLeft size={20} />
					</button>

					<strong>
						{year}년 {month + 1}월
					</strong>

					<button aria-label="다음 달" onClick={() => changeMonth(1)}>
						<ChevronRight size={20} />
					</button>

					<button title="새로고침" onClick={() => setRefreshKey((value) => value + 1)}>
						<RefreshCw size={18} />
					</button>
				</div>

				{custom && activeMenu !== '설정' && activeMenu !== '캘린더' && (
					<div className="period-picker" role="group" aria-label="월간 소비 집계 기간">
						{periods.map((option, i) => (
							<button key={option.month} aria-pressed={period.month === option.month} onClick={() => setEarlier(i === 0)}>
								{rangeLabel(option)}
							</button>
						))}
					</div>
				)}
				{loading ? (
					<section className="card">결제 내역을 불러오는 중입니다...</section>
				) : error ? (
					<section className="card">{error}</section>
				) : (
					<>
						{activeMenu === '대시보드' && <Dashboard layout={layout} sections={sections} settings={() => setActiveMenu('설정')} />}
						{activeMenu === '소비 분석' && (
							<>
								<section className="summary-grid">
									{sections.monthly}
									{sections.today}
									{sections.average}
								</section>
								<section className="content-grid single-column">{sections.categories}</section>
							</>
						)}
						{activeMenu === '캘린더' && sections.calendar}
						{activeMenu === '결제 내역' && sections.recent}
					</>
				)}
				{activeMenu === '소비 분석' && !loading && !error && (
					<div className="analysis-container">
						<section className="analysis-summary">
							<div className="card">
								<div className="card-label">{custom ? '직전 기간 소비' : '지난달 소비'}</div>
								<div className="amount">{analysisPending ? '조회 중...' : analysisError ? '-' : formatMoney(previousTotal)}</div>
								<p className="muted">{custom ? rangeLabel(prior) : previousMonthKey}</p>
							</div>
							<div className="card">
								<div className="card-label">{custom ? '직전 기간 대비' : '지난달 전체 대비'}</div>
								{analysisPending || analysisError ? (
									<div className="amount">-</div>
								) : (
									<>
										<div className={`amount ${spendingDifference > 0 ? 'expense-up' : spendingDifference < 0 ? 'expense-down' : ''}`}>
											{spendingDifference > 0 ? '+' : ''}
											{formatMoney(spendingDifference)}
										</div>
										<p className="muted">
											{spendingRate === null ? '증감률 계산 불가' : `${spendingRate > 0 ? '+' : ''}${spendingRate.toFixed(1)}%`}
										</p>
									</>
								)}
							</div>
							<div className="card">
								<div className="card-label">최대 지출 카테고리</div>
								<div className="amount">{topCategory ? nameFor(topCategory.name) : '-'}</div>
								<p className="muted">{formatMoney(topCategory?.value || 0)}</p>
							</div>
							<div className="card">
								<div className="card-label">최대 지출일</div>
								<div className="amount">
									{topSpendingDay
										? custom
											? topSpendingDay[0].slice(5).replace('-', '/')
											: `${Number(topSpendingDay[0].slice(8))}일`
										: '-'}
								</div>
								<p className="muted">{formatMoney(topSpendingDay?.[1] || 0)}</p>
							</div>
						</section>
						<section className="card analysis-chart">
							<h2>일별 소비 현황</h2>
							<p className="muted">날짜별로 얼마를 사용했는지 확인하세요.</p>
							{dailyChartData.length === 0 ? (
								<p className="muted">표시할 날짜가 없습니다.</p>
							) : (
								<ResponsiveContainer width="100%" height={280}>
									<BarChart data={dailyChartData}>
										<CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
										<XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted)" />
										<YAxis tick={{ fontSize: 11 }} stroke="var(--muted)" tickFormatter={(value) => `${(value / 10000).toFixed(1)}만`} />
										<Tooltip formatter={(value) => formatMoney(Number(value))} />
										<Bar dataKey="amount" name="일별 소비" fill="var(--accent)" radius={[6, 6, 0, 0]} />
									</BarChart>
								</ResponsiveContainer>
							)}
						</section>
						<section className="card analysis-chart">
							<h2>누적 소비 현황</h2>
							<p className="muted">월초부터 지출이 쌓이는 흐름입니다.</p>
							{dailyChartData.length === 0 ? (
								<p className="muted">표시할 날짜가 없습니다.</p>
							) : (
								<ResponsiveContainer width="100%" height={280}>
									<AreaChart data={dailyChartData}>
										<defs>
											<linearGradient id="spendingGradient" x1="0" y1="0" x2="0" y2="1">
												<stop offset="5%" stopColor="var(--accent)" stopOpacity={0.35} />
												<stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
											</linearGradient>
										</defs>
										<CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
										<XAxis dataKey="day" stroke="var(--muted)" tick={{ fontSize: 11 }} />
										<YAxis stroke="var(--muted)" tick={{ fontSize: 11 }} tickFormatter={(value) => `${(value / 10000).toFixed(1)}만`} />
										<Tooltip formatter={(value) => formatMoney(Number(value))} />
										<Area
											type="monotone"
											dataKey="cumulative"
											name="누적 소비"
											stroke="var(--accent)"
											strokeWidth={3}
											fill="url(#spendingGradient)"
										/>
									</AreaChart>
								</ResponsiveContainer>
							)}
						</section>
						<section className="card analysis-chart">
							<h2>카테고리별 월간 소비 비교</h2>
							<p className="muted">
								{custom ? '선택한 기간과 직전 기간의 지출을 비교합니다.' : '선택한 달과 직전 달 전체 지출을 비교합니다.'}
							</p>
							{analysisPending ? (
								<p className="muted">불러오는 중...</p>
							) : analysisError ? (
								<p className="modal-error">{analysisError}</p>
							) : categoryComparison.length === 0 ? (
								<p className="muted">비교할 소비 데이터가 없습니다.</p>
							) : (
								<ResponsiveContainer width="100%" height={Math.max(260, categoryComparison.length * 60)}>
									<BarChart data={categoryComparison} layout="vertical">
										<CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
										<XAxis type="number" stroke="var(--muted)" tickFormatter={(value) => `${(value / 10000).toFixed(1)}만`} />
										<YAxis type="category" dataKey="name" width={90} stroke="var(--muted)" tick={{ fontSize: 12 }} />
										<Tooltip formatter={(value) => formatMoney(Number(value))} />
										<Legend />
										<Bar dataKey="current" name={custom ? '선택한 기간' : '선택한 달'} fill="var(--accent)" radius={[0, 5, 5, 0]} />
										<Bar dataKey="previous" name={custom ? '직전 기간' : '지난달'} fill="#94a3b8" radius={[0, 5, 5, 0]} />
									</BarChart>
								</ResponsiveContainer>
							)}
						</section>
					</div>
				)}
				{activeMenu === '설정' && (
					<SettingsPanel
						dashboard={
							<>
								<DashboardSettings
									sections={sections}
									status={loading ? '결제 내역을 불러오는 중입니다…' : error}
									period={custom ? rangeLabel(period) : year + '년 ' + (month + 1) + '월'}
									layout={layout}
									saved={(dashboard) => setUser((current) => current && { ...current, dashboard })}
								/>
								<MenuSettings section="monthly" hidden={hidden} saved={saveDisplayOption}>
									<MonthlyColor
										theme={user.theme}
										value={user.monthlyColor ?? null}
										saved={(monthlyColor) => setUser((current) => current && { ...current, monthlyColor })}
									/>
								</MenuSettings>
								<MenuSettings hidden={hidden} saved={saveDisplayOption} />
							</>
						}
						budget={
							<>
								<CycleSettings
									day={startDay}
									today={today}
									saved={(day) => {
										setEarlier(null);
										setUser((current) => current && { ...current, cycle_start: day });
									}}
								/>
								<MenuSettings section="budget" hidden={hidden} saved={saveDisplayOption} />
							</>
						}
						categories={
							<>
								<CategorySettings
									colorFor={colorFor}
									month={planMonth}
									categories={categories}
									plan={plan}
									refresh={() => setRefreshKey((k) => k + 1)}
								/>
								<CategorySettings
									income
									month={planMonth}
									plan={plan === null ? null : plan?.income}
									categories={incomeCategories}
									colorFor={incomeColor}
									refresh={() => setRefreshKey((k) => k + 1)}
								/>
								<Rules categories={categories} labelFor={labelFor} />
							</>
						}
						profile={
							<>
								<Profile
									user={user}
									updated={(profile) =>
										setUser(
											(current) =>
												current && {
													...profile,
													hidden_menus: current.hidden_menus,
													dashboard: current.dashboard,
													calendarStyle: current.calendarStyle,
													recurring: current.recurring,
													monthlyColor: current.monthlyColor,
													cycle_start: current.cycle_start,
												},
										)
									}
									dark={dark}
								/>
								<section className="card">
									<h2>화면 모드</h2>

									<div className="settings-row">
										<span>다크 모드</span>

										<button
											className={`toggle-switch ${dark ? 'enabled' : ''}`}
											onClick={toggleDark}
											role="switch"
											aria-checked={dark}
											aria-label="다크 모드"
										>
											<span />
										</button>
									</div>
								</section>
								<HomeIconSettings userId={user.id} />
							</>
						}
						account={
							<>
								<Account user={user} />

								<section className="card">
									<form action="/logout" method="POST">
										<button className="nav-item">
											<LogOut size={18} />
											로그아웃
										</button>
									</form>
								</section>
							</>
						}
						calendar={
							<>
								<RecurringSettings
									value={user.recurring}
									saved={(recurring) => setUser((current) => current && { ...current, recurring })}
								/>
								<CalendarSettings
									value={calendarStyle}
									dark={dark}
									saved={(style) => setUser((current) => current && { ...current, calendarStyle: style })}
								/>
							</>
						}
						sms={<Replay onSaved={() => setRefreshKey((k) => k + 1)} />}
					/>
				)}
			</main>

			{selectedTransaction && (
				<div className="modal-overlay" onClick={closeTransaction}>
					<div
						className="transaction-modal"
						role="dialog"
						aria-modal="true"
						aria-label={isIncome ? '수입 상세' : '결제 상세'}
						onClick={(event) => event.stopPropagation()}
					>
						<div className="modal-header">
							<h2>{isIncome ? '수입 상세' : '결제 상세'}</h2>

							<button className="icon-button" onClick={closeTransaction} disabled={saving} aria-label="닫기">
								<X size={22} />
							</button>
						</div>

						<div className="modal-amount">
							<p>{selectedTransaction.merchant || entryName(selectedTransaction)}</p>

							<strong className={isIncome ? 'income-value' : 'expense-value'}>
								{isIncome ? '+' : ''}
								{formatMoney(signedAmount(selectedTransaction))}
							</strong>
						</div>

						{isIncome ? (
							<div className="detail-list">
								<div>
									<span>입금 날짜</span>
									<strong>{selectedTransaction.transaction_date}</strong>
								</div>
								<div>
									<span>입금 수단</span>
									<strong>{selectedTransaction.method}</strong>
								</div>
							</div>
						) : (
							<div className="detail-list">
								<div>
									<span>결제 날짜</span>
									<strong>{selectedTransaction.transaction_date}</strong>
								</div>

								<div>
									<span>결제 시간</span>
									<strong>{selectedTransaction.transaction_time || '미입력'}</strong>
								</div>

								<div>
									<span>결제 수단</span>
									<strong>
										{selectedTransaction.manual
											? selectedTransaction.method + ' · 직접 입력'
											: (selectedTransaction.card_company === 'samsung' ? '삼성카드' : selectedTransaction.card_company) +
												' (' +
												(selectedTransaction.card_last4 || '-') +
												')'}
									</strong>
								</div>
								<div>
									<span>결제 방식</span>

									<strong>
										{selectedTransaction.method !== '카드'
											? selectedTransaction.method
											: selectedTransaction.payment_type === 'lump_sum'
												? '일시불'
												: selectedTransaction.installment_months
													? `${selectedTransaction.installment_months}개월 할부`
													: '할부 (기간 미상)'}
									</strong>
								</div>

								<div>
									<span>거래 상태</span>

									<strong>{selectedTransaction.transaction_type === 'approval' ? '승인' : '취소'}</strong>
								</div>
							</div>
						)}
						{selectedTransaction.payment_type === 'installment' && (
							<p className="muted">
								{selectedTransaction.transaction_type === 'approval' ? '결제 원금' : '취소 금액'} {formatMoney(selectedTransaction.amount)}{' '}
								· 거래한 달에 전액 반영합니다. 실제 월별 청구액은 카드 명세서에서 확인하세요.
							</p>
						)}
						<div className="edit-field">
							<label htmlFor="edit-category">{isIncome ? '수입 카테고리' : '카테고리'}</label>
							<select
								id="edit-category"
								value={editCategory}
								disabled={saving}
								onChange={(event) => {
									setEditCategory(event.target.value);
									setRememberCategory(
										!!selectedTransaction.merchant &&
											!selectedTransaction.manual &&
											selectedTransaction.transaction_type === 'approval' &&
											event.target.value !== selectedTransaction.category,
									);
								}}
							>
								{!editChoices.includes(selectedTransaction.category) && (
									<option value={selectedTransaction.category}>{editLabel(selectedTransaction.category)} (삭제됨)</option>
								)}
								{editChoices.map((category) => (
									<option key={category} value={category}>
										{editLabel(category)}
									</option>
								))}
							</select>
						</div>

						{!isIncome && plan && plan.items.length > 0 && (
							<div className="edit-field">
								<label htmlFor="budget-override">이번 거래에 적용할 예산</label>
								<select id="budget-override" disabled={saving} value={override} onChange={(e) => setOverride(e.target.value)}>
									<option value="">자동 · {groupFor(plan.items, editCategory)?.title ?? '미지정'}</option>
									{plan.items.map((g) => (
										<option key={g.id} value={g.id}>
											{g.icon} {g.title}
										</option>
									))}
									<option value="none">예산 미지정</option>
									{override && override !== 'none' && !plan.items.some((g) => g.id === override) && (
										<option value={override}>삭제된 예산 · 자동 적용 중</option>
									)}
								</select>
								<small className="muted">이 거래의 예산만 바뀝니다. 카테고리별 분석은 그대로 유지됩니다.</small>
							</div>
						)}
						<div className="edit-field">
							<label htmlFor="edit-memo">메모</label>

							<textarea
								id="edit-memo"
								placeholder="이 거래에 대한 메모를 남겨보세요."
								value={editMemo}
								maxLength={500}
								disabled={saving}
								onChange={(event) => setEditMemo(event.target.value)}
							/>

							<small className="muted">{editMemo.length}/500</small>
						</div>

						{selectedTransaction.merchant && (
							<label className="remember-option">
								<input
									type="checkbox"
									checked={rememberCategory}
									disabled={saving}
									onChange={(event) => setRememberCategory(event.target.checked)}
								/>

								<div>
									<strong>다음에도 이 카테고리 적용</strong>
									<small>동일한 사용처의 결제를 자동으로 분류합니다.</small>
								</div>
							</label>
						)}

						{modalError && <p className="modal-error">{modalError}</p>}

						<div className="modal-actions">
							<button className="delete-button" onClick={removeTransaction} disabled={saving}>
								<Trash2 size={18} />
								삭제
							</button>

							<button className="save-button" onClick={saveTransaction} disabled={saving}>
								<Save size={18} />
								{saving ? '처리 중...' : '저장하기'}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

export default App;

function CalendarAmount({ amount, income = false, highlight = false }: { amount?: number; income?: boolean; highlight?: boolean }) {
	if (amount === undefined) return null;
	return (
		<small
			className={[income && 'income-value', highlight && amount > 100000 && 'high', Math.abs(amount) >= 1000000 && 'long-amount']
				.filter(Boolean)
				.join(' ')}
			title={formatMoney(amount)}
		>
			{income ? '+' : ''}
			{amount
				.toLocaleString('ko-KR')
				.split(',')
				.map((group, index, groups) => (
					<span key={index}>
						{group}
						{index < groups.length - 1 && (
							<>
								,<wbr />
							</>
						)}
					</span>
				))}
		</small>
	);
}
