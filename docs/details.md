# 자세히

처음 쓰는 데 필요한 것은 [README](../README.md)에 있습니다. 여기는 필요할 때 찾아보는 곳입니다.

## 세팅이 만드는 파일

`/cc-ready:setup`은 `CLAUDE.md`, `.claude/settings.json`, `.gitignore`만 만듭니다. 팀이면 `docs/ai-workflow.md`를 더합니다. 아래 표 전체는 `/cc-ready:setup --full`이 만드는 것입니다. 기본으로 세팅한 폴더에서 나중에 `--full`을 돌려도 있던 글은 그대로 두고 없는 것만 더합니다.

| 파일 | 담는 것 | 이미 있으면 |
|---|---|---|
| `CLAUDE.md` | 검증 명령, 원칙, 작업 방식, 하지 말 것 (코드가 없는 문서 폴더는 폴더 목적, 구조, 작성 규칙, 넣지 말 것) | 없는 제목만 넣음 |
| `AGENTS.md` (다른 AI 도구도 쓸 때만) | 도구 공통 규칙. CLAUDE.md가 `@AGENTS.md`로 가져옴 | 없는 제목만 넣음 |
| `plan.md` | 다음 작업과 완료 목록 | 없는 제목만 넣음 |
| `.claude/settings.json` | 허용, 확인, 금지 권한 | 합친 내용을 보여 주고 사람이 적용 |
| `.claude/cc-ready.json` | 저장소 보호 경로, 보호 브랜치, 포맷 명령 | 합친 내용을 보여 주고 사람이 적용 |
| `.claude/rules/<스택>.md` (코드가 있을 때만) | 언어별 규칙 | 그대로 둠 |
| `.vscode/settings.json`, `extensions.json` (코드가 있을 때만) | Claude Code 확장 설정, 추천 확장 | 필요한 키만 더함 |
| `.gitignore` | 개인 설정 파일 제외 | 없는 줄만 더함 |
| `docs/ai-workflow.md`, `docs/ai-cost-guide.md` (팀이 같이 쓸 때만) | 작업 순서, 비용 안내 | 그대로 둠 |

## 팀에서 쓸 때

한 사람이 README의 1번과 2번을 하고, 만들어진 파일을 커밋해 push합니다. 나머지는 그 저장소를 받아 VS Code로 열고, 믿는 폴더라고 답한 다음, 설치 두 줄을 자기 PC에서 한 번 실행하고 대화를 새로 엽니다. 그 전까지 그 PC에서는 안전장치가 꺼져 있습니다.

PC가 여러 대면 PC마다 설치를 다시 합니다. 회사망에서 GitHub가 막혀 있으면 [QUICKSTART](QUICKSTART.md)의 "GitHub에 접근할 수 없을 때"를 봅니다.

설치하거나 업데이트한 뒤에는 Claude 대화를 **새로 열어야** 적용됩니다. 세팅 과정을 자세히 보려면 [docs/QUICKSTART.md](QUICKSTART.md).

## 만들고 싶은 것을 한 번에

`/cc-ready:make 만들고 싶은 것` 하나로 끝까지 갑니다. 큰 일이면 이렇게 됩니다.

1. **기획**: 누가 어떤 때에 쓰는지, 가장 중요한 일 하나, 이번에 뺄 것을 `PRODUCT.md`에 적습니다.
2. **화면**: 방향, 색, 글꼴, 화면 목록, 비었을 때와 잘못됐을 때를 `DESIGN.md`에 적습니다. 손님이 보는 화면을 새로 만들 때는 느낌이 다른 시안 세 가지를 `.looks/` 폴더에 그리고 하나를 추천합니다. 이미 있는 제품이면 있던 모양을 따릅니다.
3. **계획과 설계 검토**: 끝까지 써 볼 수 있는 조각으로 나눠 `plan.md`에 적습니다. 새 에이전트가 계획대로 하루를 따라가 보고, 빠진 동작과 잘못 저장될 것을 코드를 쓰기 전에 찾습니다.
4. **묻기**: 여기서 한 번 멈춥니다. 시안을 브라우저로 열어 보고 번호로 고르거나 바꿀 곳을 말합니다. 시안을 그리지 않은 일에서 화면을 먼저 보고 싶으면 `시안 먼저`라고 합니다. 다 만들면 `.looks/`는 지웁니다.
5. **만들기**: 가장 중요한 조각을 먼저 만들고, 화면이면 휴대폰 폭과 넓은 폭으로 띄워서 봅니다.
6. **확인**: 테스트를 돌리고, 남의 자료가 보이는지, 같은 요청을 두 번 보내면 어떻게 되는지 같은 것을 직접 해 봅니다.
7. **다른 눈 셋**: 이 대화를 모르는 새 에이전트 셋이 동시에 봅니다. 하나는 쓰는 사람이 되어 써 보고, 하나는 찍어 둔 화면으로 디자인을 보고, 하나는 코드를 읽습니다. 화면이 없는 도구면 디자인은 뺍니다.
8. **고치기**: 받은 지적을 다시 해 보고 맞는 것만 고칩니다. 고치지 않은 것은 까닭과 함께 `plan.md`에 남깁니다.

### 같이 쓰는 스킬과 도구

깔려 있는 것만 부르고, 저절로 설치하지 않습니다. 하나도 없어도 끝까지 갑니다.

| 단계 | 깔려 있으면 부르는 것 |
|---|---|
| 화면 정하기와 다듬기 | impeccable, taste-skill, hallmark, ui-ux-pro-max 가운데 하나 |
| 화면 코드 | modern-web-guidance |
| 라이브러리 쓰는 법 | context7 |
| 화면 보기 | agent-browser, Playwright, Chrome DevTools |
| 보안 | Claude Code에 들어 있는 security-review |
| 한국어 글 | im-not-ai |

gstack의 qa와 office-hours, 전체 점검처럼 오래 걸리거나 스스로 커밋하는 것은 부르지 않고 끝에 권하기만 합니다. 어떤 도구인지는 [skills.hgko.dev](https://skills.hgko.dev)에 정리해 두었습니다.

## 단계를 하나씩 밟을 때

Claude 대화창에 입력합니다.

1. `/cc-ready:plan-feature 무엇을 할지`: 계획만 plan.md에 적고 멈춥니다. 큰 일이면 새 에이전트가 계획의 빈틈을 먼저 찾아봅니다.
2. 계획을 읽고 고칠 것을 말합니다. 괜찮으면 `좋아, 이대로 만들어 줘`.
3. `/cc-ready:verify`: 타입체크, 린트, 테스트를 실제로 돌립니다. 명령으로 알 수 없는 목표는 반증해 봅니다.
4. `/cc-ready:review-pr`: PR을 올리기 전에, 이 대화를 모르는 새 에이전트가 코드를 읽습니다. 고칠 것으로 나온 지적은 반증해 보고 남긴 것만 보여 줍니다.
5. `/cc-ready:commit`: 이번 일에 든 파일만 골라 커밋합니다. 비밀값이 섞였으면 멈춥니다.

한두 군데만 고치는 일은 `/cc-ready:make`에 맡기면 됩니다.

반증은 선택 기능의 `verifier` 에이전트가 있으면 그것을 쓰고, 없으면 새 에이전트나 Claude가 직접 반대 증거를 찾습니다. 하위 에이전트를 쓰는 만큼 토큰이 더 들어서, 작은 변경과 작은 작업에서는 건너뜁니다.

## 선택 기능

필요할 때 터미널에서 설치합니다: `claude plugin install cc-ready-extras@cc-ready`

| 기능 | 명령 |
|---|---|
| 고장을 다시 일으켜 보고 고치는 버그 수정 | `/cc-ready-extras:fix-issue 증상` |
| 앞뒤 결과를 비교하며 하는 리팩터링 | `/cc-ready-extras:refactor 대상` |
| 코드 변경으로 틀린 문서 고치기 | `/cc-ready-extras:update-docs` |
| 커밋·검증 확인 후 push와 PR 만들기 | `/cc-ready-extras:open-pr` |
| 프로젝트 전체 점검과 점수표 (기능, 디자인, 사용성, 코드, 주석, 보안 등 10개 영역, 직전과 비교. 10분쯤 걸리고 토큰이 많이 듦) | `/cc-ready-extras:audit` (코드만 빠르게: `--quick`) |
| 영상, 웹페이지, 앱 화면, 썸네일을 역할이 다른 네 사람의 눈으로 채점 (AI가 맡은 역할이고 실제 사용자 의견은 아님. 토큰이 많이 들고 영상은 ffmpeg 필요) | `/cc-ready-extras:panel 주소나 파일` |
| 들은 말이 맞는지 확인 | `verifier 에이전트로 "이 함수는 아무도 안 쓴다"가 맞는지 봐줘` |

## 들어 있는 것

```
.claude-plugin/marketplace.json
plugins/
├── cc-ready/                  기본
│   ├── skills/  setup, make, plan-feature, verify, review-pr, commit
│   └── hooks/   보호 경로 차단, 위험 명령 차단, 수정 후 포맷, 대화 압축 후 남은 작업 다시 알림
└── cc-ready-extras/           선택
    ├── skills/  fix-issue, refactor, open-pr, update-docs, audit, panel
    └── agents/  verifier
examples/rules/               스택 규칙 예시 (TS 웹, Python, Java/Spring, C#/.NET, Kotlin/Android)
docs/                         QUICKSTART, VS Code·Windows 참고
test/run-hook-tests.js        훅 테스트
```

## 알아둘 것

- **설치하면 훅은 모든 저장소에서 켜집니다.** `/cc-ready:setup`을 하지 않은 저장소에서도 기본 보호 목록(`.env`, 키 파일 등)과 위험 명령 차단이 동작합니다. 포맷은 `formatCommand`를 적은 저장소에서만 돕니다.
  - 한 저장소에서만 끄기: 그 저장소 폴더의 터미널에서 `claude plugin disable cc-ready@cc-ready --scope local` (`.claude/settings.local.json`에 적히고 커밋되지 않음). 다시 켜기는 `enable`.
  - 모든 저장소에서 끄기: `claude plugin disable cc-ready@cc-ready`
- **`formatCommand`는 Claude가 파일을 고칠 때마다 확인 없이 실행됩니다.** 남이 만든 저장소를 열 때는 `.claude/cc-ready.json`의 `formatCommand`가 무엇을 실행하는지 먼저 보세요. 저장소 안의 스크립트를 가리키면 그 스크립트가 매번 돕니다.
- **업데이트**: 터미널에서 `claude plugin marketplace update cc-ready` → `claude plugin update cc-ready@cc-ready` → 대화 새로 열기.
  - 선택 기능도 설치했다면 따로 올립니다: `claude plugin update cc-ready-extras@cc-ready`
  - 저장소 범위(`--scope project`)로 설치했다면 그 저장소 폴더에서 `claude plugin update cc-ready@cc-ready --scope project`. 어떤 범위로 설치했는지는 `claude plugin list`로 봅니다.
- **훅과 권한 규칙은 실수 방지 장치이지 보안 경계가 아닙니다.** 명령 한 줄만 보므로, 파일에 써 둔 스크립트를 실행하면 그 안은 검사하지 않습니다. 보호 파일에 쓰는 것도 같아서, `python -c` 코드나 스크립트 안에서 쓰거나 경로가 값을 알 수 없는 변수이면 막지 못합니다. 새로운 우회 표기까지 모두 막지도 못합니다. 비밀값은 저장소 밖에 두세요.
- 기본 보호 목록(`.env`, 키 파일, `secrets/`, `.git/`)과 보호 브랜치(main, master 등)는 훅에 들어 있어 팀 설정으로 풀 수 없습니다. 파일 수정 도구뿐 아니라 셸 명령(`echo ... > .env`, `sed -i`, `cp`, `rm`, `Set-Content` 등)으로 쓰거나 지우는 것도 막습니다. 그래서 `cp .env.example .env`도 사람이 터미널에서 직접 합니다. 저장소에만 필요한 보호는 `.claude/cc-ready.json`에 더합니다.
- 설정 파일(`.claude/settings*.json`, `.claude/cc-ready.json`, 개인 설정 `~/.claude/settings.json` 포함)은 이미 있으면 Claude가 고칠 수 없게 막혀 있습니다. 여기서 안전장치를 끌 수 있어서, Claude가 스스로 풀지 못하게 하려는 것입니다. 사람이 편집기로 고칩니다.
- 회사망에서 GitHub에 접근할 수 없으면 [docs/QUICKSTART.md](QUICKSTART.md)의 "GitHub에 접근할 수 없을 때".
- Windows 팀은 [docs/vscode-windows.md](vscode-windows.md)를 한 번 보세요.

## 고치는 사람용

```
node test/run-hook-tests.js
claude plugin validate .
claude plugin validate ./plugins/cc-ready
claude plugin validate ./plugins/cc-ready-extras
```

고친 뒤에는 `marketplace.json`과 각 `plugin.json`의 version, `CHANGELOG.md`를 함께 올립니다. 버전이 같으면 설치된 PC는 예전 캐시를 계속 씁니다. 차단 우회를 찾으면 `test/run-hook-tests.js`에 먼저 추가하고 고칩니다.

## 함께 쓰는 도구

| 이럴 때 | 저장소 |
|---|---|
| 플러그인 없이 파일 복사로 안전장치만 | [claude-code-starter-kit](https://github.com/hgko1207/claude-code-starter-kit) |
| 저장소 세팅 상태를 먼저 진단하고 싶다 (설치형 앱) | [cc-checkup](https://github.com/hgko1207/cc-checkup) |

## 예전 이름

0.5.0까지 이름은 **team-ai-kit**이었습니다. 이미 설치했다면 `claude plugin uninstall team-ai@team-ai-kit` 뒤 README의 1번을 다시 하세요. 저장소의 `.claude/team-ai.json`은 그대로 읽힙니다.
