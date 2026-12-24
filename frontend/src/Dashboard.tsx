import { Fragment, useState, type ReactNode } from 'react';
import { DashboardPreview } from './DashboardPreview';
import { SortableLayout } from './SortableLayout';
import { Plus } from 'lucide-react';
import { dashboardCards, dashboardSections, defaultLayout, type SectionKey } from '../../src/navigation';
import { post } from './api';

type LayoutProps = {
	sections: Record<SectionKey, ReactNode>;
	period: string;
	status: string;
	layout: SectionKey[];
	saved: (layout: SectionKey[]) => void;
};

export function DashboardSettings({ layout, saved, sections, period, status }: LayoutProps) {
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState('');
	const [pending, setPending] = useState<SectionKey[] | null>(null);
	const removed = defaultLayout.filter((id) => !layout.includes(id));
	async function update(next: SectionKey[]) {
		if (busy) return;
		setBusy(true);
		setPending(next);
		setMessage('');
		try {
			await post('navigation', { dashboard: next });
			saved(next);
			setMessage('저장했습니다.');
		} catch {
			setMessage('저장하지 못했습니다. 다시 시도하세요.');
		} finally {
			setBusy(false);
			setPending(null);
		}
	}
	const [focus, setFocus] = useState<number | null>(null);
	const [preview, setPreview] = useState<SectionKey[] | null>(null);
	const shown = preview ?? pending ?? layout;
	return (
		<section className="card dashboard-config">
			<h2>대시보드 구성</h2>
			<p className="muted">왼쪽 손잡이를 위아래로 끌어 순서를 바꾸세요. 화면에서 빼도 기록은 유지됩니다.</p>
			<DashboardPreview period={period} focus={focus}>
				{status ? <div className="preview-message">{status}</div> : <Dashboard layout={shown} sections={sections} />}
			</DashboardPreview>
			<div className="layout-editor">
				<SortableLayout
					layout={layout}
					update={update}
					busy={busy}
					preview={(next, index) => {
						setPreview(next);
						setFocus(index);
					}}
				/>
				{!!removed.length && <h3>다시 추가</h3>}
				{removed.map((id) => (
					<div key={id} className="layout-row">
						<span>{dashboardSections[id]}</span>
						<button disabled={busy} aria-label={dashboardSections[id] + ' 추가'} onClick={() => update([...layout, id])}>
							<Plus size={18} />
						</button>
					</div>
				))}
				<div className="line">
					<button disabled={busy || layout.join() === defaultLayout.join()} onClick={() => update(defaultLayout)}>
						기본 구성으로 복원
					</button>
					<small role="status">{message}</small>
				</div>
			</div>
		</section>
	);
}

export function Dashboard({
	layout,
	sections,
	settings,
}: {
	layout: SectionKey[];
	sections: Record<SectionKey, ReactNode>;
	settings?: () => void;
}) {
	if (!layout.length && !settings) return <div className="preview-message">표시할 항목을 추가하세요.</div>;
	if (!layout.length)
		return (
			<section className="card layout-editor">
				<button onClick={settings}>설정에서 대시보드 항목 추가</button>
			</section>
		);
	const groups = groupSections(layout);
	return (
		<div className="dashboard-layout">
			{groups.map((group) => {
				const id = group[0];
				if (Object.hasOwn(dashboardCards, id))
					return (
						<section key={id} className="summary-grid">
							{group.map((key) => (
								<Fragment key={key}>{sections[key]}</Fragment>
							))}
						</section>
					);
				return <Fragment key={id}>{sections[id]}</Fragment>;
			})}
		</div>
	);
}

function groupSections(layout: SectionKey[]) {
	const groups: SectionKey[][] = [];
	for (const id of layout) {
		const last = groups.at(-1);
		if (last && Object.hasOwn(dashboardCards, id) && Object.hasOwn(dashboardCards, last[0])) last.push(id);
		else groups.push([id]);
	}
	return groups;
}
