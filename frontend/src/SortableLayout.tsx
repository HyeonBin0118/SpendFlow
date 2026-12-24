import { useRef, useState, useEffect, type PointerEvent } from 'react';
import { GripVertical, Minus } from 'lucide-react';
import { dashboardSections, type SectionKey } from '../../src/navigation';

function move(layout: SectionKey[], from: number, to: number) {
	const result = layout.slice();
	result.splice(to, 0, ...result.splice(from, 1));
	return result;
}
type Drag = { pointer: number; from: number; to: number; y: number; offset: number; frame: number };
export function SortableLayout({
	layout,
	busy,
	update,
	preview,
}: {
	layout: SectionKey[];
	busy: boolean;
	update: (next: SectionKey[]) => void;
	preview: (next: SectionKey[] | null, index: number | null) => void;
}) {
	const list = useRef<HTMLDivElement>(null);
	const drag = useRef<Drag | null>(null);
	const [active, setActive] = useState<number | null>(null);
	useEffect(
		() => () => {
			if (drag.current) cancelAnimationFrame(drag.current.frame);
		},
		[],
	);
	function draw() {
		const d = drag.current,
			el = list.current;
		if (!d || !el) return;
		const box = el.getBoundingClientRect();
		const h = box.height / layout.length;
		if (!h) return;
		const top = Math.max(0, Math.min(box.height - h, d.y - box.top - d.offset));
		const to = Math.round(top / h);
		if (to !== d.to) {
			d.to = to;
			preview(move(layout, d.from, to), to);
		}
		Array.from(el.children).forEach((child, i) => {
			const dy = i === d.from ? top - i * h : i > d.from && i <= to ? -h : i < d.from && i >= to ? h : 0;
			(child as HTMLElement).style.transform = 'translateY(' + dy + 'px)';
		});
	}
	function scroll() {
		const d = drag.current;
		if (!d) return;
		const panel = list.current?.closest('.dashboard-config')?.querySelector('.dashboard-preview');
		const edge = panel && getComputedStyle(panel).position === 'sticky' ? Math.max(64, panel.getBoundingClientRect().bottom + 12) : 64;
		const delta = d.y < edge ? -9 : d.y > window.innerHeight - 76 ? 9 : 0;
		if (delta) {
			window.scrollBy(0, delta);
			draw();
		}
		d.frame = requestAnimationFrame(scroll);
	}
	function start(e: PointerEvent<HTMLButtonElement>, from: number) {
		if (busy || !e.isPrimary || e.button !== 0 || drag.current) return;
		const el = list.current!;
		const offset = e.clientY - el.children[from].getBoundingClientRect().top;
		el.setPointerCapture(e.pointerId);
		drag.current = { pointer: e.pointerId, from, to: from, y: e.clientY, offset, frame: requestAnimationFrame(scroll) };
		setActive(from);
		preview(layout, from);
	}
	function finish(commit: boolean) {
		const d = drag.current;
		if (!d) return;
		cancelAnimationFrame(d.frame);
		drag.current = null;
		const el = list.current!;
		if (el.hasPointerCapture(d.pointer)) el.releasePointerCapture(d.pointer);
		for (const row of el.children) (row as HTMLElement).style.removeProperty('transform');
		setActive(null);
		preview(null, null);
		if (commit && d.to !== d.from) update(move(layout, d.from, d.to));
	}
	return (
		<div
			ref={list}
			className="sort-list"
			onPointerMove={(e) => {
				const d = drag.current;
				if (d && e.pointerId === d.pointer) {
					d.y = e.clientY;
					draw();
				}
			}}
			onPointerUp={(e) => {
				if (e.pointerId === drag.current?.pointer) {
					drag.current.y = e.clientY;
					draw();
					finish(true);
				}
			}}
			onPointerCancel={(e) => {
				if (e.pointerId === drag.current?.pointer) finish(false);
			}}
			onLostPointerCapture={(e) => {
				if (e.pointerId === drag.current?.pointer) finish(false);
			}}
		>
			{layout.map((id, i) => {
				const title = dashboardSections[id];
				return (
					<div className={'layout-row' + (i === active ? ' sorting' : '')} key={id}>
						<button
							type="button"
							className="sort-handle"
							disabled={busy || layout.length === 1}
							aria-label={title + ' 순서 변경, ' + (i + 1) + '번째'}
							aria-keyshortcuts="ArrowUp ArrowDown"
							onPointerDown={(e) => start(e, i)}
							onKeyDown={(e) => {
								if (e.key === 'Escape') {
									finish(false);
									return;
								}
								const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
								if (step) {
									e.preventDefault();
									if (!drag.current && layout[i + step]) update(move(layout, i, i + step));
								}
							}}
						>
							<GripVertical size={21} />
						</button>
						<span>{title}</span>
						<button
							aria-label={title + ' 빼기'}
							disabled={busy || active !== null}
							onClick={() => update(layout.filter((key) => key !== id))}
						>
							<Minus size={18} />
						</button>
					</div>
				);
			})}
		</div>
	);
}
