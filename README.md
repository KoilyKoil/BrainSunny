# BrainSunny

브라우저에서 포스트잇을 빨랫줄에 거는 브레인스토밍 보드입니다.

## 로컬 실행

Node.js 22를 사용합니다.

```sh
npm ci
npm run dev
npm run build
```

개인 프로젝트는 현재 브라우저에 저장됩니다. 로고 왼쪽 메뉴에서 프로젝트를 열거나 JSON 파일로 내보내고 불러올 수 있습니다. 새 프로젝트에는 ‘새 빨랫줄’이 하나 생깁니다.

- 태양을 클릭하면 빨랫줄을 추가합니다. 빨랫줄 이름을 한 번 클릭하면 바로 수정할 수 있습니다.
- 빨랫줄을 더블클릭하면 주제, 주제를 더블클릭하면 의견, 의견을 더블클릭하면 댓글을 추가합니다.
- 프로젝트 메뉴 하단의 설정에서 ‘모바일 레이아웃 호환’를 켜면 주제·의견·댓글 추가 버튼이 나타납니다. 이 설정은 현재 브라우저에 저장됩니다.
- 카드의 여백이나 개수 표시를 클릭하면 의견 또는 댓글을 펼칩니다. 카드의 글자를 클릭하면 제자리에서 수정하며 체크 버튼으로 저장하고 Esc로 취소할 수 있습니다.
- 의견 카드를 누른 채 빨랫줄로 끌어다 놓으면 새 주제로 걸립니다. 로고 옆의 정보 버튼에서 조작법을 확인할 수 있습니다.

## Supabase 연동

1. Supabase 프로젝트의 **SQL Editor → New query**에서 [supabase/schema.sql](supabase/schema.sql) 전체를 한 번 실행합니다. 이 파일이 보드와 멤버 테이블, 행 수준 보안 정책, 초대·저장 함수, `boards`의 Realtime 구독 설정을 만듭니다.
2. Supabase 프로젝트의 **Connect**에서 **Project URL**과 `sb_publishable_`로 시작하는 **Publishable key**를 복사합니다. 두 값은 각각 `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`에 사용합니다. `sb_secret_` 키, `service_role` 키, DB 비밀번호는 Supabase 서버 설정에만 보관하세요. [Supabase API 키 안내](https://supabase.com/docs/guides/getting-started/api-keys)
3. **Authentication → URL Configuration**의 **Site URL**과 **Redirect URLs**에 실제 GitHub Pages 주소를 등록합니다. 프로젝트 페이지 주소는 보통 `https://OWNER.github.io/REPO/`입니다. 저장소 경로와 마지막 슬래시까지 실제 주소와 일치시킵니다. 앱은 항상 이 기본 주소로 로그인 결과를 받으므로 초대 주소의 `#/join/…` 부분을 별도로 등록할 필요가 없습니다. 로컬에서도 로그인할 때는 Vite에 표시된 주소(기본 `http://127.0.0.1:5173/`)를 **Redirect URLs**에 추가합니다. [Supabase 리디렉션 설정](https://supabase.com/docs/guides/auth/redirect-urls)
4. **Authentication**에서 **Email** 로그인과 새 사용자 가입을 허용합니다. 앱은 기본 매직 링크 이메일을 사용합니다. 프로젝트 팀 밖의 이메일 주소로 로그인 링크를 보내려면 **Custom SMTP**를 연결해야 합니다. 기본 발송 서비스는 프로젝트 팀 주소로 제한됩니다. 로그인 링크는 요청한 브라우저 프로필에서 엽니다. 같은 브라우저의 새 탭을 사용해도 됩니다. [SMTP 설정](https://supabase.com/docs/guides/auth/auth-smtp) · [PKCE 로그인 제한](https://supabase.com/docs/guides/auth/sessions/pkce-flow)

로컬에서 연동을 확인하려면 [.env.example](.env.example)을 `.env.local`로 복사해 두 값을 입력한 뒤 `npm run dev`를 실행합니다. 이미 개발 서버가 떠 있다면 다시 시작합니다. 두 값이 모두 비어 있으면 로컬 개인 보드 모드로 실행합니다.

협업 보드는 Supabase에 저장됩니다. 같은 보드의 변경은 Realtime으로 알리고, 저장 시 버전을 비교해 최신 보드에 해당 동작만 다시 적용합니다. 실시간 연결이 끊겼을 때 탭으로 돌아오면 데이터를 다시 읽습니다.

## GitHub Pages 배포

1. 프로젝트 소스를 기존 GitHub 저장소 루트로 복사합니다. 숨김 파일인 [.github/workflows/deploy.yml](.github/workflows/deploy.yml), `.gitignore`, `.env.example`과 `package-lock.json`도 포함합니다. `node_modules`, `dist`, `.env.local`은 복사 대상에서 제외합니다.
2. 저장소의 **Settings → Secrets and variables → Actions → Variables**에서 위 두 값을 **New repository variable**로 등록합니다. [GitHub 저장소 변수 안내](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables#creating-configuration-variables-for-a-repository)
3. **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정합니다. 기본 브랜치에 푸시하면 **Deploy BrainSunny**가 빌드하고 배포합니다. 변수를 나중에 추가했다면 **Actions → Deploy BrainSunny → Run workflow**에서 기본 브랜치로 다시 실행합니다. 값이 누락되었거나 publishable key 형식이 다르면 배포 빌드가 중단됩니다. [GitHub Pages 배포 소스 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
4. 배포된 페이지에서 계정 A로 로그인하고 프로젝트에서 **공유**를 눌러 링크를 복사합니다. 별도 브라우저 프로필의 계정 B가 링크로 참여한 뒤 댓글을 달고, A의 보드에 새로고침 없이 나타나는지 확인합니다. 초대한 링크가 없는 계정에는 프로젝트가 나타나지 않아야 합니다.

공유를 처음 누르면 현재 개인 프로젝트에서 협업용 사본을 만듭니다. 배포 전에 다른 사이트 주소에서 만들었던 개인 보드를 가져오려면 원래 주소에서 JSON으로 내보낸 뒤 배포된 주소에서 불러옵니다.
