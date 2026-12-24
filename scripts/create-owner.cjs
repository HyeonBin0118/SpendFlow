// Run only from a terminal in a new installation. No public bootstrap endpoint.
const { randomUUID } = require('node:crypto');
const { mkdtempSync, writeFileSync, rmSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');
const { createInterface } = require('node:readline/promises');
const { Writable } = require('node:stream');
const { hashPassword } = require('../src/auth.ts');

async function createOwner(username, password, mode) {
	if (!['--local', '--remote'].includes(mode)) throw Error('대상을 지정하세요.');
	if (!/^[a-z0-9_.-]{4,32}$/.test(username)) throw Error('아이디는 영문 소문자, 숫자, 점, 밑줄, 하이픈 4~32자로 입력하세요.');
	if (!password.trim() || password.length < 12 || password.length > 256) throw Error('비밀번호는 12~256자로 입력하세요.');
	const id = randomUUID();
	const hash = await hashPassword(password);
	const sql = `INSERT INTO users (id,email,username,display_name,password_hash,is_master)
 SELECT '${id}','${id}@owner.invalid','${username}','${username}','${hash}',1
 WHERE NOT EXISTS (SELECT 1 FROM users);`;
	const dir = mkdtempSync(join(tmpdir(), 'spendflow-'));
	const file = join(dir, 'owner.sql');
	try {
		writeFileSync(file, sql, { mode: 0o600, flag: 'wx' });
		const r = spawnSync(
			process.execPath,
			[resolve('node_modules/wrangler/bin/wrangler.js'), 'd1', 'execute', 'DB', mode, '--file', file, '--yes', '--json'],
			{ encoding: 'utf8' },
		);
		if (r.status !== 0) throw Error('실행 실패. DB 바인딩, 마이그레이션, 로그인 상태를 확인하세요.');
		// Local D1 may only return duration. Verify the new UUID without reading any credentials.
		const check = spawnSync(
			process.execPath,
			[
				resolve('node_modules/wrangler/bin/wrangler.js'),
				'd1',
				'execute',
				'DB',
				mode,
				'--command',
				"SELECT COUNT(*) AS created FROM users WHERE is_master=1 AND id='" + id + "'",
				'--json',
			],
			{ encoding: 'utf8' },
		);
		let count;
		try {
			count = JSON.parse(check.stdout)[0]?.results?.[0]?.created;
		} catch {
			/* Report an inconclusive result below. */
		}
		if (check.status !== 0 || typeof count !== 'number') throw Error('생성 여부를 로그인으로 확인하세요.');
		if (count !== 1) throw Error('이미 사용자가 있어 새 계정을 만들지 않았습니다.');
	} finally {
		rmSync(file, { force: true });
		require('node:fs').rmdirSync(dir);
	}
}

async function main() {
	const mode = process.argv[2];
	if (!process.stdin.isTTY || process.argv.length !== 3 || !['--local', '--remote'].includes(mode))
		throw Error('터미널에서 node scripts/create-owner.cjs --local 또는 --remote 로 실행하세요.');
	if (mode === '--remote') {
		const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
		const db = config.d1_databases?.find((d) => d.binding === 'DB');
		if (!db?.database_name || !db.database_id || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(db.database_id))
			throw Error('먼저 본인의 D1 ID를 입력하세요.');
		console.log('원격 D1 대상', db.database_name, db.database_id);
	}
	let muted = false;
	const output = new Writable({
		write(chunk, encoding, done) {
			if (!muted) process.stdout.write(chunk);
			done();
		},
	});
	const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
	rl.on('SIGINT', () => {
		rl.close();
		process.exitCode = 1;
	});
	try {
		if (mode === '--remote' && (await rl.question('본인 소유의 새 원격 DB가 맞으면 CREATE 입력: ')) !== 'CREATE')
			throw Error('취소했습니다.');
		const name = (await rl.question('첫 계정 아이디: ')).trim().toLowerCase();
		muted = true;
		process.stdout.write('비밀번호 (12자 이상, 표시 안 됨): ');
		const password = await rl.question('');
		process.stdout.write('\n비밀번호 확인: ');
		const repeat = await rl.question('');
		process.stdout.write('\n');
		if (password !== repeat) throw Error('비밀번호가 서로 다릅니다.');
		rl.close();
		await createOwner(name, password, mode);
		console.log('첫 계정을 만들었습니다. 이 아이디로 로그인하세요.');
	} finally {
		rl.close();
	}
}
if (require.main === module)
	main().catch((e) => {
		console.error(e instanceof SyntaxError ? 'wrangler.jsonc를 예제와 같은 JSON 형식으로 작성하세요.' : e.message);
		process.exitCode = 1;
	});
module.exports = { createOwner };
