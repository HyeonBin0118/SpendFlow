import { Credentials } from './Account';
import { useState } from 'react';
import { Wallet } from 'lucide-react';
export function Login({ dark, initialError }: { dark: boolean; initialError: string }) {
	const [joining, setJoining] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(initialError);
	if (joining)
		return (
			<main className={'app login ' + (dark ? 'dark' : '')}>
				<section className="card tools">
					<h2>초대 회원가입</h2>
					<Credentials join />
					<button onClick={() => setJoining(false)}>로그인으로 돌아가기</button>
				</section>
			</main>
		);
	return (
		<main className={'app login ' + (dark ? 'dark' : '')}>
			<form
				className="card"
				method="post"
				onSubmit={async (e) => {
					e.preventDefault();
					if (busy) return;
					const body = new FormData(e.currentTarget);
					setBusy(true);
					setError('');
					try {
						const response = await fetch('/api/login', { method: 'POST', body });
						if (response.status === 204) {
							location.replace('/');
							return;
						}
						setError(
							response.status === 429
								? '인증 요청이 많습니다. 1분 후 다시 시도하세요.'
								: response.status === 401
									? '아이디 또는 비밀번호를 확인하세요.'
									: '로그인할 수 없습니다. 잠시 후 다시 시도하세요.',
						);
					} catch {
						setError('서버에 연결하지 못했습니다. 네트워크를 확인하세요.');
					}
					setBusy(false);
				}}
			>
				<h1>
					<Wallet /> SpendFlow
				</h1>
				<p className="muted">내 가계부에 로그인하세요.</p>
				<label className="edit-field">
					아이디 또는 기존 이메일
					<input type="text" autoCapitalize="none" name="email" autoComplete="username" required maxLength={254} />
				</label>
				<label className="edit-field">
					비밀번호
					<input type="password" name="password" autoComplete="current-password" required maxLength={256} />
				</label>
				<label className="remember-option">
					<input type="checkbox" name="remember" />
					30일 로그인 유지 (기본 7일)
				</label>
				{error && (
					<p role="alert" className="modal-error">
						{error}
					</p>
				)}
				<button className="save-button" disabled={busy}>
					{busy ? '로그인 중…' : '로그인'}
				</button>
				<button className="join" type="button" onClick={() => setJoining(true)}>
					초대코드로 가입하기
				</button>
			</form>
		</main>
	);
}
