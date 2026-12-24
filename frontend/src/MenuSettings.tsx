import { useState, type ReactNode } from 'react';
import { monthlyOptions, budgetOptions, optionalMenus, type HiddenMenus, type MenuKey } from '../../src/navigation';
import { post } from './api';

const sections = {
	monthly: {
		title: '월간 소비 표시',
		options: monthlyOptions,
		suffix: ' 표시',
		help: '수입이 있는 달에 월간 소비 카드에 표시할 금액을 선택하세요.',
	},
	menus: {
		title: '메뉴 구성',
		options: optionalMenus,
		suffix: ' 메뉴 표시',
		help: '대시보드와 설정은 항상 표시됩니다. 변경하면 바로 저장됩니다.',
	},
	budget: {
		title: '월간 예산 표시',
		options: budgetOptions,
		suffix: ' 표시',
		help: '하루 권장 소비는 각 예산의 잔액을 오늘 포함 남은 일수로 나눈 금액입니다.',
	},
};

export function MenuSettings({
	section = 'menus',
	children,
	hidden,
	saved,
}: {
	section?: keyof typeof sections;
	children?: ReactNode;
	hidden: HiddenMenus;
	saved: (key: MenuKey, value: boolean) => void;
}) {
	const { title, options, suffix, help } = sections[section];
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	async function toggle(key: MenuKey) {
		const value = !hidden[key];
		setBusy(true);
		setError('');
		try {
			await post('navigation', { key, hidden: value });
			saved(key, value);
		} catch {
			setError('표시 설정을 저장하지 못했습니다. 다시 시도하세요.');
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="card menu-settings">
			<h2>{title}</h2>
			{children}
			<p className="muted">{help}</p>
			{(Object.entries(options) as [MenuKey, string][]).map(([key, label]) => (
				<label className="settings-row" key={key}>
					{label}
					<button
						type="button"
						role="switch"
						aria-label={label + suffix}
						aria-checked={!hidden[key]}
						disabled={busy}
						onClick={() => toggle(key)}
						className={'toggle-switch' + (hidden[key] ? '' : ' enabled')}
					>
						<span />
					</button>
				</label>
			))}
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
