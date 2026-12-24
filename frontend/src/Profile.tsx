import { useState, useRef } from 'react';
import { post, type User } from './api';
import { themes, themeColor, themeStyles } from './options';
const emojis = Array.from('🐻🐶🐱🦊🐰🐼🐧🐹🦁🐯🐨🐸🐥🐷🦄🐳🍀🌙⭐🌸🍑🍓🥑☕');
export function Avatar({ value }: { value: string }) {
	return (
		<span className={value.startsWith('data:image/jpeg;') ? 'avatar photo' : 'avatar'}>
			{value.startsWith('data:image/jpeg;') ? <img alt="프로필" src={value} /> : value}
		</span>
	);
}
export function Profile({ user, updated, dark }: { user: User; updated: (u: User) => void; dark: boolean }) {
	const [avatar, setAvatar] = useState(user.avatar),
		[theme, setTheme] = useState(user.theme);
	const [photo, setPhoto] = useState(''),
		img = useRef<HTMLImageElement>(null);
	const [zoom, setZoom] = useState(1),
		[x, setX] = useState(50),
		[y, setY] = useState(50);
	const [busy, setBusy] = useState(false),
		[message, setMessage] = useState('');
	const color = themeColor(theme);
	function crop() {
		const el = img.current!;
		if (!el?.naturalWidth) return;
		const size = Math.min(el.naturalWidth, el.naturalHeight) / zoom;
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 192;
		canvas
			.getContext('2d')!
			.drawImage(
				el,
				((el.naturalWidth - size) * x) / 100,
				((el.naturalHeight - size) * y) / 100,
				size,
				size,
				0,
				0,
				192,
				192,
			);
		setAvatar(canvas.toDataURL('image/jpeg', 0.83));
	}
	return (
		<form
			className="card tools profile"
			style={themeStyles(theme)}
			onChange={() => setMessage('')}
			onSubmit={async (e) => {
				e.preventDefault();
				const form = new FormData(e.currentTarget);
				const name = String(form.get('name')).trim(),
					headline = String(form.get('headline')).trim();
				setBusy(true);
				try {
					await post('profile', { avatar, theme, name, headline, dark });
					updated({ ...user, avatar, theme, display_name: name, headline, dark: Number(dark) });
					setMessage('저장했습니다.');
				} catch (e) {
					setMessage((e as Error).message);
				} finally {
					setBusy(false);
				}
			}}
		>
			<h2>내 프로필</h2>
			<div className="line">
				<Avatar value={avatar} />
				<label className="file">
					갤러리에서 선택
					<input
						type="file"
						accept="image/*"
						onChange={(e) => {
							const file = e.target.files?.[0];
							if (!file) return;
							e.target.value = '';
							if (file.size > 20000000) {
								setMessage('20MB 이하 사진을 선택하세요.');
								return;
							}
							const reader = new FileReader();
							reader.onload = () => {
								setZoom(1);
								setX(50);
								setY(50);
								setPhoto(String(reader.result));
							};
							reader.readAsDataURL(file);
						}}
					/>
				</label>
			</div>
			{photo && (
				<div className="crop">
					<img
						ref={img}
						src={photo}
						alt="사진 위치 조정"
						onLoad={crop}
						onError={() => {
							setMessage('읽을 수 없는 사진입니다. JPG 또는 PNG를 선택하세요.');
							setPhoto('');
						}}
						style={{
							objectPosition: x + '% ' + y + '%',
							transformOrigin: x + '% ' + y + '%',
							transform: 'scale(' + zoom + ')',
						}}
					/>
				</div>
			)}
			{photo && (
				<div className="fields">
					<label>
						확대
						<input
							type="range"
							min={1}
							max={3}
							step={0.05}
							value={zoom}
							onChange={(e) => setZoom(Number(e.target.value))}
						/>
					</label>
					<label>
						좌우
						<input type="range" value={x} onChange={(e) => setX(Number(e.target.value))} />
					</label>
					<label>
						상하
						<input type="range" value={y} onChange={(e) => setY(Number(e.target.value))} />
					</label>
					<button
						type="button"
						onClick={() => {
							crop();
							setPhoto('');
						}}
					>
						사진 적용
					</button>
				</div>
			)}
			<div className="choices">
				{emojis.map((a) => (
					<button
						key={a}
						type="button"
						aria-pressed={avatar === a}
						onClick={() => {
							setPhoto('');
							setAvatar(a);
							setMessage('');
						}}
					>
						{a}
					</button>
				))}
			</div>
			<div className="fields">
				<label>
					이름
					<input
						name="name"
						required
						maxLength={30}
						defaultValue={user.display_name || user.username || ''}
					/>
				</label>
				<label>
					상단 문구 (선택)
					<input
						name="headline"
						maxLength={60}
						placeholder="비워 두면 표시되지 않아요"
						defaultValue={user.headline}
					/>
				</label>
				<strong>테마 색상 · {themes[theme]?.[0] ?? '직접 선택'}</strong>
				<div className="choices">
					{Object.entries(themes).map(([key, [name, color]]) => (
						<button
							key={key}
							type="button"
							style={{ backgroundColor: color, color: 'white', borderRadius: '50%' }}
							aria-label={name}
							aria-pressed={theme === key}
							onClick={() => {
								setTheme(key);
								setMessage('');
							}}
						>
							{theme === key ? '✓' : ''}
						</button>
					))}
				</div>
				<div className="rgb-picker">
					<label>
						직접 선택 <input type="color" value={color} onChange={(e) => setTheme(e.target.value)} />
						<code>{color.toUpperCase()}</code>
					</label>
					{['R', 'G', 'B'].map((channel, i) => {
						const start = 1 + i * 2;
						const value = parseInt(color.slice(start, start + 2), 16);
						return (
							<label key={channel}>
								{channel}
								<input
									type="range"
									min="0"
									max="255"
									value={value}
									aria-label={channel + ' 색상'}
									onChange={(e) =>
										setTheme(
											color.slice(0, start) +
												Number(e.target.value).toString(16).padStart(2, '0') +
												color.slice(start + 2),
										)
									}
								/>
								<output>{value}</output>
							</label>
						);
					})}
				</div>
				<button className="save-button" disabled={busy || !!photo}>
					프로필 저장
				</button>
				<span role="status">{message}</span>
			</div>
		</form>
	);
}
