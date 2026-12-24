import { useState } from 'react';
import { homeIcons } from './homeIcons';

export function HomeIconSettings({ userId }: { userId: string }) {
	const key = 'spendflow:home-icon:' + userId;
	const [selected, setSelected] = useState(
		() =>
			homeIcons.find((icon) => icon.id === Number(localStorage.getItem(key))) ??
			homeIcons.find((icon) => icon.path === location.pathname) ??
			homeIcons[3],
	);
	const [message, setMessage] = useState('');
	async function copyLink() {
		const url = new URL(selected.path, location.origin).href;
		try {
			await navigator.clipboard.writeText(url);
			setMessage('주소를 복사했습니다. 아이폰 Safari 주소창에 붙여 넣으세요.');
		} catch {
			setMessage(url);
		}
	}
	return (
		<section className="card home-icons">
			<h2>홈 화면 아이콘</h2>
			<p className="muted">새 바로가기에 사용할 아이콘을 고르세요. 기존 바로가기는 그대로 유지됩니다.</p>
			<div className="icon-options">
				{homeIcons.map((icon) => (
					<button
						type="button"
						key={icon.id}
						aria-pressed={icon.id === selected.id}
						onClick={() => {
							setSelected(icon);
							setMessage('');
							localStorage.setItem(key, String(icon.id));
						}}
					>
						<img src={icon.image} alt="" width="56" height="56" />
						{icon.name}
					</button>
				))}
			</div>
			<p>
				아이폰 Safari에서 아래 링크를 연 뒤 <b>공유 → 홈 화면에 추가</b>를 누르세요.
			</p>
			<a href={selected.path} target="_blank" rel="noopener">
				{selected.name} 아이콘으로 열기
			</a>
			<button type="button" className="copy-icon-link" onClick={copyLink}>
				Safari용 주소 복사
			</button>
			<small role="status">{message}</small>
		</section>
	);
}
