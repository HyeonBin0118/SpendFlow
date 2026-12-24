import { useState, useEffect } from 'react';
import { post, type User } from './api';

function Secret({ value }: { value: string }) {
	const [copied, setCopied] = useState(false);
	return (
		<div className="secret">
			<code>{value}</code>
			<button
				type="button"
				onClick={async () => {
					try {
						await navigator.clipboard.writeText(value);
						setCopied(true);
					} catch {
						alert('값을 길게 눌러 복사하세요.');
					}
				}}
			>
				{copied ? '복사됨' : '복사'}
			</button>
		</div>
	);
}
function Token({ token }: { token: string }) {
	return (
		<div>
			<p>
				개인 단축어 토큰은 지금만 표시됩니다. 안전한 곳에 복사하고 단축어의 Authorization 헤더에 Bearer 뒤 한
				칸을 띄워 붙여 넣으세요.
			</p>
			<Secret value={token} />
		</div>
	);
}
export function Credentials({ join = false, user }: { join?: boolean; user?: User }) {
	const [busy, setBusy] = useState(false),
		[error, setError] = useState(''),
		[token, setToken] = useState('');
	if (token)
		return (
			<>
				<h2>가입 완료</h2>
				<Token token={token} />
				<button onClick={() => location.replace('/')}>로그인으로 이동</button>
			</>
		);
	return (
		<form
			className="fields"
			method="post"
			onSubmit={async (e) => {
				e.preventDefault();
				if (busy) return;
				const body = Object.fromEntries(new FormData(e.currentTarget));
				if (body.password !== body.confirm) {
					setError('새 비밀번호가 서로 다릅니다.');
					return;
				}
				delete body.confirm;
				setBusy(true);
				setError('');
				try {
					const data = await post(join ? 'join' : 'credentials', body);
					if (join) setToken(data.token);
					else {
						alert('변경했습니다. 모든 기기에서 새 아이디와 비밀번호로 다시 로그인하세요.');
						location.replace('/');
					}
				} catch (e) {
					setError(e instanceof Error ? e.message : '다시 시도하세요.');
				} finally {
					setBusy(false);
				}
			}}
		>
			{join ? (
				<>
					<label>
						초대코드
						<input name="code" required autoComplete="off" />
					</label>
					<label>
						이름
						<input name="name" maxLength={30} required />
					</label>
				</>
			) : (
				<label>
					현재 비밀번호
					<input type="password" name="current" required autoComplete="current-password" />
				</label>
			)}
			<label>
				아이디
				<input
					autoCapitalize="none"
					name="username"
					defaultValue={user?.username ?? ''}
					autoComplete="username"
					required
					pattern="[a-zA-Z0-9_.\-]{4,32}"
					maxLength={32}
				/>
				<small>영문, 숫자, 점, 밑줄, 하이픈 4~32자 · 대소문자 구분 없음</small>
			</label>
			<label>
				새 비밀번호
				<input
					name="password"
					type="password"
					autoComplete="new-password"
					minLength={12}
					required
					maxLength={256}
				/>
				<small>12자 이상</small>
			</label>
			<label>
				새 비밀번호 확인
				<input name="confirm" type="password" autoComplete="new-password" required maxLength={256} />
			</label>
			{!join && (
				<small>저장하면 기존 로그인 정보는 사용할 수 없습니다. 단축어 연결과 소비 내역은 유지됩니다.</small>
			)}
			{error && (
				<span role="alert" className="modal-error">
					{error}
				</span>
			)}
			<button className="save-button" disabled={busy}>
				{join ? '가입하기' : '변경하고 다시 로그인'}
			</button>
		</form>
	);
}
function Invite({ user }: { user: User }) {
	const [invite, setInvite] = useState({ code: '', expires: user.expires });
	const [busy, setBusy] = useState(false),
		[error, setError] = useState('');
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 30000);
		return () => clearInterval(timer);
	}, []);
	const valid = invite.expires && Date.parse(invite.expires) > now;
	async function issue(cancel: boolean) {
		if (valid && !confirm('기존 초대코드가 무효가 됩니다. 계속할까요?')) return;
		setBusy(true);
		setError('');
		try {
			const data = await post('invite', { cancel });
			setInvite(cancel ? { code: '', expires: null } : data);
		} catch (e) {
			setError((e as Error).message);
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="card tools">
			<div className="line">
				<h2>회원 초대</h2>
				<b>{user.members} / 2명</b>
			</div>
			<p className="muted">
				서로의 가계부는 볼 수 없습니다. 초대코드는 한 번만 쓸 수 있고 24시간 동안 유효합니다.
			</p>
			{user.members === 1 ? (
				<>
					{valid && (
						<>
							<p>
								{new Date(invite.expires!).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}까지 (한국
								시간)
							</p>
							{invite.code && <Secret value={invite.code} />}
							<button disabled={busy} onClick={() => issue(true)}>
								초대 취소
							</button>
						</>
					)}
					<button className="save-button" disabled={busy} onClick={() => issue(false)}>
						{valid ? '초대코드 재발급' : '초대코드 만들기'}
					</button>
				</>
			) : (
				<b>두 계정이 모두 등록되었습니다.</b>
			)}
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
export function Account({ user }: { user: User }) {
	const [token, setToken] = useState(''),
		[busy, setBusy] = useState(false);
	return (
		<>
			<section className="card tools">
				<h2>내 계정 · {user.is_master ? '마스터' : '회원'}</h2>
				<p>{user.username || user.email}</p>
				<details>
					<summary>아이디·비밀번호 변경</summary>
					<Credentials user={user} />
				</details>
				<details>
					<summary>단축어 토큰 재발급</summary>
					{token ? (
						<Token token={token} />
					) : (
						<form
							method="post"
							className="fields"
							onSubmit={async (e) => {
								e.preventDefault();
								if (!confirm('이전 단축어 토큰이 즉시 중지됩니다. 새로 발급할까요?')) return;
								const current = new FormData(e.currentTarget).get('current');
								setBusy(true);
								try {
									setToken((await post('token', { current })).token);
								} catch (e) {
									alert((e as Error).message);
								} finally {
									setBusy(false);
								}
							}}
						>
							<label>
								현재 비밀번호
								<input type="password" name="current" autoComplete="current-password" required />
							</label>
							<button disabled={busy}>새 토큰 발급</button>
						</form>
					)}
				</details>
			</section>
			{!!user.is_master && <Invite user={user} />}
		</>
	);
}
