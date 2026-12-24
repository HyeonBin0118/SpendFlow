# 내 계정으로 SpendFlow 설치하기

[← 프로젝트 소개](../README.md) · [아이폰 연결과 사용법](GUIDE.md)

**Cloudflare 계정**은 서버와 데이터베이스를 관리합니다. **SpendFlow 아이디**는 그 서버에 저장한 가계부에 로그인합니다. 설치마다 계정 목록이 다릅니다. 개발자의 계정, 서버 주소, 단축어 토큰은 필요하지 않습니다.

## 1. 파일 준비

Node.js 24 이상과 npm을 준비하고 저장소를 내려받아 압축을 풉니다. 두 개의 `package.json` 중 최상위 파일이 있는 폴더에서 터미널을 여세요. 예시는 Windows PowerShell 기준입니다.

```powershell
node --version
npm ci
npm --prefix frontend ci
Copy-Item wrangler.example.jsonc wrangler.jsonc
npm run check
```

macOS와 Linux에서는 복사 명령 대신 `cp wrangler.example.jsonc wrangler.jsonc`를 사용합니다. 설정 파일 복사는 **새 설치에서만 한 번** 실행합니다. 기존 설정을 덮어쓰지 마세요. 본인의 `wrangler.jsonc`는 Git에 올리지 않습니다.

## 2. 내 PC에서 시험하기

이 단계는 선택 사항입니다. 로컬 DB는 PC에만 저장됩니다. 원격 설치와 계정도 따로 만듭니다.

```powershell
npx wrangler d1 migrations apply DB --local
node scripts/create-owner.cjs --local
npx wrangler dev --local --port 8787
```

1. 마이그레이션 적용을 확인합니다. 첫 계정 생성 화면에서 아이디와 비밀번호를 입력합니다. 비밀번호가 화면에 나타나지 않는 것이 정상입니다.
2. [로컬 가계부](http://localhost:8787)를 열어 로그인합니다. 날짜 하나를 누르고 **추가**를 눌러 지출을 입력해 보세요.
3. 끝나면 터미널에서 Ctrl+C를 누릅니다. 화면 개발 중에는 두 번째 터미널에서 `npm --prefix frontend run dev`를 실행하고 [개발 화면](http://localhost:5173)을 이용할 수 있습니다.

> 아이디는 영문 소문자, 숫자, 점, 밑줄, 하이픈을 조합해 4~32자로 입력하세요. 비밀번호는 12~256자입니다. 첫 계정은 사용자 테이블이 비어 있을 때만 생성됩니다. 비밀번호를 잊어버렸을 때 이 명령으로 덮어쓸 수 없습니다.

## 3. 내 Cloudflare에 설치하기

PC가 꺼진 동안에도 단축어로 등록하려면 이 단계가 필요합니다. 이후 명령은 **본인의 원격 리소스**를 만들거나 변경합니다. [Workers 사용 한도](https://developers.cloudflare.com/workers/platform/limits/)와 [D1 요금](https://developers.cloudflare.com/d1/platform/pricing/)을 먼저 확인하세요.

### 3-1. 내 계정과 DB 확인

```powershell
npx wrangler login
npx wrangler whoami
npx wrangler d1 create my-spendflow-db
```

브라우저에서 본인 계정으로 승인합니다. 같은 이름의 DB를 이미 사용 중이면 새 이름을 선택하세요. 예제에 이미 D1 바인딩이 있으므로 설정을 자동으로 추가하겠다는 질문이 나오면 거절하고 직접 수정합니다.

### 3-2. 내 설정 파일 작성

`wrangler.jsonc`에서 아래 값을 확인합니다. 예제의 AUTH_LIMIT 바인딩은 유지하세요. 첫 계정 도구에서 읽을 수 있도록 예제와 같은 순수 JSON 형식을 유지하세요.

| 항목 | 입력할 값 |
| --- | --- |
| `name` | 내 계정에서 다른 서비스와 겹치지 않는 새 Worker 이름 |
| `d1_databases[0].binding` | `DB` 그대로 유지 |
| `d1_databases[0].database_name` | 방금 만든 DB 이름 |
| `d1_databases[0].database_id` | 생성 결과에 표시된 실제 UUID로 0으로 된 예제 값을 교체 |

계정이 여러 개라면 최상위 `account_id`에 본인이 선택한 계정 ID를 지정하세요. 로컬에서 사용한 DB는 이 작업으로 원격에 복사되지 않습니다.

### 3-3. 빈 원격 DB에 내 아이디 만들기

```powershell
npx wrangler d1 migrations list DB --remote
npx wrangler d1 migrations apply DB --remote
node scripts/create-owner.cjs --remote
```

대상 이름과 ID가 새로 만든 DB와 정확히 일치할 때만 `CREATE`를 입력합니다. 이어서 원격에서 쓸 아이디와 비밀번호를 직접 정합니다. 비밀번호나 해시를 명령행에 넣지 마세요. 이 도구는 기존 사용자가 있으면 새 계정을 만들지 않습니다.

### 3-4. 배포하고 확인하기

```powershell
npm run deploy
```

출력된 **본인의 HTTPS 주소**를 엽니다. 처음 배포한다면 Cloudflare에서 안내하는 본인 계정의 workers.dev 하위 도메인을 설정하세요. 방금 만든 원격 아이디로 로그인하고 PC와 아이폰에서 같은 내역이 보이는지 확인합니다. [단축어 연결하기 →](GUIDE.md)

## 운영할 때 확인할 점

- 가계부 로그인 화면과 API 주소는 인터넷에서 열릴 수 있습니다. 공개 회원가입은 없지만, 주소 자체를 비공개로 만드는 구성은 아닙니다. 예제의 AUTH_LIMIT는 동일 IP의 로그인·가입·인증 정보 변경·토큰 발급 요청을 합쳐 60초당 12회로 제한합니다. Cloudflare 위치별 근사 제한이므로 전역 차단을 보장하지 않습니다. 같은 계정에서 다른 앱과 제한을 공유하지 않도록 사용하지 않는 숫자 namespace_id를 지정하세요. [Rate Limiting 문서](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) 접근 정책을 추가할 때는 단축어 요청이 막히지 않는지도 확인하세요.
- 다른 사람에게 독립적으로 쓰게 하려면 이 저장소를 전달하세요. 같은 서버를 공유하려는 경우에만 초대코드를 보냅니다.
- 업데이트 전 기존 D1을 별도로 백업하고, 적용 대기 중인 마이그레이션을 먼저 확인하세요. 기존 DB를 초기화하거나 첫 계정 명령을 다시 실행할 필요가 없습니다.
- 로컬 로그인은 되는데 원격 로그인이 안 되면 주소와 DB를 확인하세요. DB ID를 변경하면 로컬에서 선택되는 저장소도 달라질 수 있습니다.
- 이 안내는 새 로컬 DB에서 검증했습니다. 원격 리소스 생성과 배포는 각 사용자의 계정에서 진행해야 합니다.

[Cloudflare D1 시작 가이드](https://developers.cloudflare.com/d1/get-started/) · [D1 명령어](https://developers.cloudflare.com/d1/wrangler-commands/) · [마이그레이션](https://developers.cloudflare.com/d1/reference/migrations/)
