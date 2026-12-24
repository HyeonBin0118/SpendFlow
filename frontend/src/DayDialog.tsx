import { swipeDirection } from './calendarDays';
import { useEffect, useRef, type ReactNode } from 'react';
import { Plus, X, ChevronLeft, ChevronRight } from 'lucide-react';

type Props = {
	navigate: (offset: -1 | 1) => void;
	date: string;
	total: string;
	income?: string;
	count: number;
	loading: boolean;
	error: string;
	close: () => void;
	add: () => void;
	retry: () => void;
	schedules: ReactNode;
	children: ReactNode;
};

export function DayDialog({ navigate, date, total, income, count, loading, error, close, add, retry, schedules, children }: Props) {
	const gesture = useRef<{ x: number; y: number; id: number } | null>(null);
	const ref = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const dialog = ref.current!;
		dialog.showModal();
		return () => dialog.close();
	}, []);
	const [year, month, day] = date.split('-').map(Number);
	return (
		<dialog
			ref={ref}
			className="day-dialog"
			aria-labelledby="day-title"
			onKeyDown={(e) => {
				if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
					e.preventDefault();
					navigate(e.key === 'ArrowLeft' ? -1 : 1);
				}
			}}
			onTouchStart={(e) => {
				const t = e.touches[0];
				gesture.current = e.touches.length === 1 && e.target !== e.currentTarget ? { x: t.clientX, y: t.clientY, id: t.identifier } : null;
			}}
			onTouchCancel={() => {
				gesture.current = null;
			}}
			onTouchEnd={(e) => {
				const start = gesture.current;
				gesture.current = null;
				const t = e.changedTouches[0];
				if (!start || !t || t.identifier !== start.id) return;
				const direction = swipeDirection(t.clientX - start.x, t.clientY - start.y);
				if (direction) navigate(direction);
			}}
			onCancel={(event) => {
				event.preventDefault();
				close();
			}}
			onClick={(event) => {
				if (event.target !== event.currentTarget) return;
				const box = event.currentTarget.getBoundingClientRect();
				if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
			}}
		>
			<div className="day-head">
				<div className="modal-header">
					<div className="day-navigate">
						<button className="icon-button" aria-label="이전 날" onClick={() => navigate(-1)}>
							<ChevronLeft size={18} />
						</button>
						<h2 id="day-title" aria-live="polite">
							{year}년 {month}월 {day}일
						</h2>
						<button className="icon-button" aria-label="다음 날" onClick={() => navigate(1)}>
							<ChevronRight size={18} />
						</button>
					</div>
					<button className="icon-button" aria-label="닫기" onClick={close}>
						<X size={22} />
					</button>
				</div>
				<div className="line">
					<div aria-live="polite">
						{!loading && !error && (
							<>
								<span className="muted">총 {count}건</span>
								<strong className="day-total expense-value">
									{income ? '지출 ' : ''}
									{total}
								</strong>
								{income && <strong className="income-value">수입 +{income}</strong>}
							</>
						)}
					</div>
					<button className="day-add" onClick={add}>
						<Plus size={18} />
						추가
					</button>
				</div>
			</div>
			<div className="day-list" key={date}>
				{schedules}
				{loading ? (
					<p role="status">불러오는 중…</p>
				) : error ? (
					<p role="alert">
						{error} <button onClick={retry}>다시 시도</button>
					</p>
				) : count ? (
					children
				) : (
					<p className="muted">이날은 거래 내역이 없습니다.</p>
				)}
			</div>
		</dialog>
	);
}
