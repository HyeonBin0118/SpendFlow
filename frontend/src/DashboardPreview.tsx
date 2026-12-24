import { useLayoutEffect, useRef, type ReactNode } from 'react';
import './DashboardPreview.css';

export function DashboardPreview({ period, focus, children }: { period: string; focus: number | null; children: ReactNode }) {
	const viewport = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const frame = viewport.current!,
			content = canvas.current!;
		const main = frame.closest('main')!;
		function resize() {
			const css = getComputedStyle(main);
			const width = main.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
			if (!width || !frame.clientWidth) return;
			content.style.zoom = String(Math.min(1, frame.clientWidth / width));
		}
		resize();
		const observer = new ResizeObserver(resize);
		observer.observe(frame);
		observer.observe(main);
		return () => observer.disconnect();
	}, []);
	useLayoutEffect(() => {
		const frame = viewport.current!;
		if (focus === null) return;
		// Summary cards share a row. Count the cards inside it, not the row itself.
		const card = frame.querySelectorAll<HTMLElement>('.dashboard-layout > .card, .dashboard-layout > .summary-grid > .card')[focus];
		if (!card) return;
		const box = card.getBoundingClientRect();
		const gap = Math.max(6, (frame.clientHeight - box.height) / 2);
		frame.scrollTop += box.top - frame.getBoundingClientRect().top - gap;
		card.classList.add('preview-focus');
		return () => card.classList.remove('preview-focus');
	}, [focus, children]);
	return (
		<div className="dashboard-preview">
			<div className="preview-caption">
				<strong>미리보기</strong>
				<span>{period} · 위아래로 스크롤</span>
			</div>
			<div ref={viewport} className="preview-viewport" role="region" aria-label="대시보드 미리보기" tabIndex={0}>
				<div ref={canvas} inert>
					{children}
				</div>
			</div>
		</div>
	);
}
