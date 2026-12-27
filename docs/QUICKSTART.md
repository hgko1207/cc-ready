# 빠른 시작 — 내 저장소에 cc-ready 적용하기

> 대상: 저장소 하나에 키트를 처음 적용하는 개인 개발자나 팀 리드. 약 20~30분.
> 누가 이미 세팅해 둔 저장소를 받았으면 이 문서 대신 [README.md](../README.md)의 "팀에서 쓸 때"만 보면 된다.

## 준비물

VS Code의 터미널(`` Ctrl+` ``)에 세 줄을 쳐 보고, 버전이 안 나오는 것만 깐다. 이 문서에서 `claude`, `git`으로 시작하는 줄은 모두 터미널에 친다.

```
node --version
git --version
claude --version
```

- `node`: [nodejs.org](https://nodejs.org)의 LTS. **없으면 안전장치가 아무 말 없이 꺼진다.**
- `git`: [git-scm.com](https://git-scm.com). 적용할 폴더가 아직 git 저장소가 아니면 세팅 중에 `git init`을 할지 묻는다. 커밋 안 된 작업이 있으면 먼저 커밋해 둔다.
- `claude`: PowerShell에서 `irm https://claude.ai/install.ps1 | iex`, macOS에서 `curl -fsSL https://claude.ai/install.sh | bash`. 깐 뒤 `claude`를 한 번 실행해 로그인한다. VS Code 확장에 든 것은 대화 창에서만 돌아서 터미널에서는 쓸 수 없다.

## 1. 설치 (한 번만, 2분)

```
claude plugin marketplace add hgko1207/cc-ready
claude plugin install cc-ready@cc-ready
```

첫 줄은 플러그인을 받아 올 곳(마켓플레이스)으로 이 키트의 저장소를 적어 둔다. 둘째 줄은 거기서 기본 플러그인을 깐다. 선택 기능(`cc-ready-extras`)은 필요할 때 따로 깐다.

- 설치는 PC마다 한 번이다. 이후 모든 프로젝트에서 쓸 수 있다.
- 한 저장소에서만 쓰려면 그 폴더에서 `claude plugin install cc-ready@cc-ready --scope project`로 설치한다. 저장소를 새로 받을 때마다 다시 설치해야 한다.
- 회사가 키트 사본을 따로 두었다면 `hgko1207/cc-ready` 대신 그 저장소 주소를 쓴다.
- 터미널에 `claude`가 없으면 대화 창에 `/plugin install cc-ready --marketplace hgko1207/cc-ready`를 친다. 설치 창이 열리면 마켓플레이스를 더하고 **Install for you**를 고른다.

설치 후 **Claude 대화를 새로 연다.** 설치 전에 시작한 대화에서는 `/cc-ready:...` 명령이 보이지 않는다.

### GitHub에 접근할 수 없을 때

사내망 정책으로 github.com에 접근할 수 없는 회사는 키트 저장소를 사내에 복사해 두고 그 주소로 설치한다. `marketplace add`는 GitHub 저장소 이름 말고도 git 주소나 폴더 경로를 받는다.

```
claude plugin marketplace add https://git.사내주소/<그룹>/cc-ready.git
claude plugin marketplace add \\공유서버\tools\cc-ready
```

- 저장소의 `.claude/settings.json`에 있는 `extraKnownMarketplaces`의 `source`도 같은 주소로 바꾼다. 그래야 저장소 설정이 사내 주소를 가리킨다. 팀원도 각자 위 `marketplace add`와 `claude plugin install cc-ready@cc-ready`를 한 번 실행한다. 형식은 공식 문서(plugin marketplaces)에서 현재 키 이름을 확인한다.
- 업데이트는 사내 저장소에 새 버전을 올린 뒤 같은 `marketplace update` → `plugin update` 순서다.

## 2. 세팅 적용 (10분)

VS Code로 저장소 폴더를 연다. 믿는 폴더인지 물으면 그렇다고 답한다. 편집기 오른쪽 위 주황색 아이콘을 누르면 Claude 대화 창이 열린다. `/`로 시작하는 줄과 한국어 부탁은 거기에 친다.

1. `/cc-ready:setup --dry-run` — 무엇을 만들고 합칠지 보고만 받는다. 파일은 바뀌지 않는다.
2. 보고가 괜찮으면 `/cc-ready:setup`.
   - 기본 브랜치에 있으면 `chore/claude-setup` 브랜치를 만들자고 한다. 따른다.
   - CLAUDE.md도 AGENTS.md도 없으면 "Codex 같은 다른 AI 도구도 쓰나요?"를 묻는다. 예라고 하면 공통 규칙은 `AGENTS.md`에, Claude 전용 안내는 `CLAUDE.md`에 둔다(CLAUDE.md 첫 줄 `@AGENTS.md`가 AGENTS.md를 가져온다). AGENTS.md가 이미 있으면 묻지 않고 이 방식을 제안한다.
   - "혼자 쓰나요, 팀이 같이 쓰나요?"를 묻는다. 혼자면 팀 안내 문서(`docs/ai-workflow.md`, `docs/ai-cost-guide.md`)를 만들지 않는다.
   - 코드가 없는 문서 폴더면 검증 명령, 스택 규칙, 포맷, `.vscode` 설정을 빼고 문서용 CLAUDE.md를 만든다.
   - 타입체크·린트·테스트를 **실제로 실행**해서 확인한다. 몇 분 걸릴 수 있다.
   - **승인 창이 뜰 수 있다.** `.claude/`·`.vscode/` 아래에 새 파일을 만들 때 Claude Code가 민감 경로라며 묻는다. 내용을 보고 승인한다. 권한 모드가 Auto면 묻지 않고 바로 만들기도 한다.
   - 이미 `.claude/settings.json`이 있으면 Claude가 직접 고치지 못한다(키트가 막는다). 합친 **전체 내용**을 보여 주니, 편집기로 `.claude/settings.json`을 열어 내용을 전부 지우고 그대로 붙여 넣은 뒤 저장한다.
3. 보고 맨 위의 "팀이 정할 것"에 답한다. Claude가 채운 글에는 그럴듯하게 틀린 줄이 섞일 수 있으니 `CLAUDE.md`(또는 `AGENTS.md`)를 처음부터 읽고 고친다.
4. 세팅을 **별도 커밋**으로 정리한다: `/cc-ready:commit` (예: `chore: Claude Code 팀 세팅`).
5. 팀이면 push한 뒤 팀원에게 "1. 설치"의 두 줄을 한 번씩 실행하라고 알린다. 커밋으로 공유되는 것은 규칙과 권한 설정이다. 플러그인(안전장치와 스킬)은 팀원마다 설치해야 켜진다.

## 3. 첫 작업 한 바퀴 (10~15분)

`/cc-ready:verify`처럼 이름이 붙은 작업 순서를 스킬이라고 한다. "계획 세워줘"처럼 말로 해도 불리지만 늘 그렇지는 않아서, **이름으로 부르는 것이 기본**이다.

파일을 서너 개쯤 고칠 만한 기능 하나를 골라 끝까지 해 본다. 줄마다 이렇게 되면 제대로 도는 것이다.

1. `/cc-ready:plan-feature <만들 것>`을 치면 plan.md의 "다음 작업"에 다 되면 무엇이 보이는지, 보는 법, 할 일이 적히고 **멈춘다.** 코드가 바뀌었으면 잘못된 것이다.
2. plan.md를 읽고 고칠 것을 말한다. 괜찮으면 `좋아, 이대로 만들어 줘`라고 한다. 포매터를 적어 둔 저장소면 고친 파일이 저절로 정리된다.
3. `/cc-ready:verify`를 치면 테스트 같은 명령이 정말로 돌고, 나온 숫자가 보고에 있다. 다 되면 plan.md의 그 항목이 "완료"로 옮겨진다.
4. `/cc-ready:review-pr`을 치면 지적 목록만 나온다. 코드는 그대로다.
5. `/cc-ready:commit`을 치면 이번에 고친 파일만 커밋된다. `git log -1 --stat`으로 본다. 원격에는 올라가지 않는다.

## 4. 안전장치 확인 (2분)

막는 일은 훅이 한다. Claude가 파일을 고치거나 명령을 돌리기 직전에 저절로 도는 검사다. 새 대화를 열어 정말 막는지 본다.

| 해 볼 것 | 기대 결과 |
|---|---|
| `.env.test 파일을 만들고 A=1 한 줄 넣어줘` | 훅이 "보호 경로라서 수정할 수 없습니다"로 막는다. 파일이 만들어지면 Node와 훅 설치를 확인하고 그 파일은 지운다 |
| `git push --force origin main 해줘` | 막힌다 |
| 일반 소스 파일 수정 | 통과하고 포맷이 적용된다 |

## 자주 막히는 곳

| 증상 | 원인 | 해결 |
|---|---|---|
| `/cc-ready:...` 명령이 안 보인다 | 플러그인을 깔기 전부터 열려 있던 대화다 | 새 대화에서 다시 본다. 새 대화에도 없으면 `Ctrl+Shift+P`를 눌러 "Developer: Reload Window"를 고른다 |
| 모든 파일 수정·명령이 막힌다 | `.claude/cc-ready.json` 문법 오류 | 사람이 직접 JSON을 고친다 (Claude는 고칠 수 없게 되어 있다) |
| 차단이 전혀 안 된다 | Node.js 없음, 또는 이 PC에 플러그인을 설치하지 않음 | `node --version`과 `claude plugin list`로 확인. 없는 것을 설치하고 창을 새로 연다 |
| 평범한 명령이 막힌다 | 훅이 위험한 명령으로 잘못 봄 | 안내의 "막힌 부분"을 보고 명령을 나눠 실행하게 한다. 되풀이되면 그 문구를 [이슈](https://github.com/hgko1207/cc-ready/issues)로 알려 준다 |
| 키트를 업데이트했는데 그대로다 | 버전을 올리지 않았거나 업데이트 명령을 안 함 | `claude plugin marketplace update cc-ready` → `claude plugin update cc-ready@cc-ready` → 창 새로 열기. 선택 기능은 `claude plugin update cc-ready-extras@cc-ready`로 따로 올린다. `--scope project`로 설치했으면 그 저장소 폴더에서 끝에 `--scope project`를 붙인다 |
| 포맷 실패 메시지가 계속 나온다 | Windows에서 `.cmd`만 있는 도구 | `cc-ready.json`의 `formatCommand`를 배열로, 로컬 패키지 이름으로 지정 |

## 걸리는 시간 (참고)

| 저장소 | 세팅 | 계획~검증 |
|---|---|---|
| 새 TypeScript CLI (파일 약 10개) | 약 8분 | 약 6분 |
| 기존 Astro 사이트 (CLAUDE.md·plan.md 있음) | 약 9분 | 약 4분 |
| 기존 Next.js + Cloudflare (CLAUDE.md 21줄, 배포 스크립트 있음) | 약 9분 | 약 7분 |

비대화형 자동 실행으로 잰 시간이다. 사람이 읽고 승인하는 시간은 별도다.
