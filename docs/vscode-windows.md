# VS Code와 Windows에서 쓸 때

> 대상: Windows + VS Code 위주인 팀에 키트를 세팅하는 사람. 버전마다 동작이 바뀔 수 있으니 도입 때 한 번씩 직접 확인한다. 여기 적은 것은 2026년 12월에 확장 2.1.358과 공식 문서로 봤다.

## 어디에 적어야 듣나

같은 설정도 적는 자리에 따라 듣기도 하고 안 듣기도 한다. 안 들어도 아무 말이 없으니, 적은 뒤에는 새 대화를 열어 정말 그런지 본다.

| 적는 자리 | 걸리는 사람 | 듣는 것 | 적어도 안 듣는 것 |
|---|---|---|---|
| VS Code 사용자 설정 | 나 | 시작 모드(`claudeCode.initialPermissionMode`) | |
| 저장소의 `.vscode/settings.json` | 저장소를 여는 모두 | 자동 저장, `.gitignore` 지키기 | 시작 모드, Bypass 모드 허용(`claudeCode.allowDangerouslySkipPermissions`) |
| 저장소의 `.claude/settings.json` | 저장소를 여는 모두 | `allow`(폴더를 신뢰한 뒤), `ask`, `deny`, 모드 잠그기 | 확장의 시작 모드, 플러그인 설치(`enabledPlugins`는 켜 달라는 표시일 뿐이다) |
| PC의 관리 설정 | 그 PC를 쓰는 모두. 본인이 못 바꾼다 | 모드 잠그기, 정한 마켓플레이스만 쓰기(`strictKnownMarketplaces`), 플러그인 설치(`extraKnownMarketplaces`와 `enabledPlugins`를 같이) | 시작 모드 고정(`permissions.defaultMode`는 기본값일 뿐이라 본인이 바꿀 수 있다) |

**모드 잠그기.** 저장소가 정할 수 있는 것은 "무슨 모드로 시작하나"가 아니라 "무슨 모드를 못 쓰나"다. 키트는 확인을 모두 건너뛰는 Bypass를 잠가 둔다(`permissions.disableBypassPermissionsMode: "disable"`). 고칠 때마다 사람이 봐야 하는 저장소라면 `permissions.disableAutoMode: "disable"`로 Auto도 잠글 수 있다. 확장은 따로 정하지 않으면 대개 Auto로 시작한다(2.1.283부터). 잠그지 않아도 `ask`, `deny`와 키트의 훅은 어느 모드에서나 걸린다.

**시작 모드.** "우리 팀은 Manual로 시작한다"고 정했으면 각자 VS Code 사용자 설정에 `claudeCode.initialPermissionMode`를 넣어야 한다. 넣지 않은 사람은 자기가 마지막에 고른 모드로 시작하고, 고른 적이 없으면 `permissions.defaultMode`(관리 설정이나 `~/.claude/settings.json`)를 따른다.

**승인 창에서 고르는 것.** 다음부터 묻지 않게 하면 그 규칙도 어딘가에 적힌다. `this project (just you)`는 `.claude/settings.local.json`, `this project (shared)`는 `.claude/settings.json`이다. 뒤의 것은 커밋에 실려 다른 사람에게도 걸리므로, 팀 안내 문서(`docs/ai-workflow.md`)는 앞의 것을 고르라고 한다. 키트의 훅은 Claude가 설정 파일을 고치는 것을 막을 뿐, 사람이 이 창에서 고르는 것은 막지 않는다.

**관리 설정을 두는 곳.** 셋 가운데 하나면 된다.

- 파일: `C:\Program Files\ClaudeCode\managed-settings.json` (예전 자리 `C:\ProgramData\ClaudeCode\`는 읽지 않는다)
- 레지스트리: `HKLM\SOFTWARE\Policies\ClaudeCode`의 `Settings` 값. Intune이나 그룹 정책으로 나눠 줄 때 쓴다
- 관리자 화면: Claude Team이나 Enterprise 요금제의 **Organization settings > Claude Code > Managed settings**. 공식 문서 이름은 server-managed settings다

그 PC의 터미널에서 `claude`를 열고 `/status`를 친다. `Setting sources` 줄에 `Enterprise managed settings`가 있으면 들어간 것이다. 확장의 상태 창에는 이 줄이 없다. 키 이름은 넣기 전에 공식 문서에서 다시 본다.

## Windows라서 챙길 것

- **`claude` 명령은 따로 깐다.** 확장만 깐 PC의 터미널에는 `claude`가 없다. PowerShell에서 `irm https://claude.ai/install.ps1 | iex`를 실행하면 생긴다. 깔지 않을 사람은 대화 창에 `/plugins`를 쳐서 플러그인 창을 쓴다. `/plugin marketplace add`는 터미널에서만 듣고, 대화 창에서는 쓸 수 없는 명령이라고 나온다.
- **Node도 PC마다 있어야 한다.** 훅이 Node.js로 돌아서, 없으면 안전장치가 조용히 꺼진다. 오류 창도 뜨지 않으니 `node --version`으로 확인한다.
- **명령 규칙은 두 벌로 적는다.** `Bash(git push *)`만 `ask`에 두면, PowerShell로 하는 push는 묻지 않고 나간다. `PowerShell(git push *)`도 적는다. Git Bash가 없는 PC에서는 뒤의 것만 쓰인다. `deny`에 Bash 쪽만 적으면 더 헷갈린다. Git Bash가 있는 PC에서 PowerShell 도구가 말없이 꺼진다. 키트의 템플릿은 두 벌이고, 위험 명령 훅도 둘 다 본다.
- **운영체제가 쳐 주는 울타리가 없다.** 명령이 폴더 밖을 못 건드리게 하는 샌드박스는 macOS, Linux, WSL2에서만 된다. 규칙과 훅은 실수를 줄이는 장치라서, 모르는 코드를 받아 돌리는 일은 WSL2나 가상 컴퓨터에서 한다.
- **셸 스크립트의 줄바꿈.** `.sh` 파일을 같이 두는 저장소면 `.gitattributes`에 `*.sh text eol=lf`를 넣는다. 키트의 훅은 Node 스크립트라 상관없다.

## 커밋에 실을 것과 뺄 것

- **`.vscode/settings.json`이 안 실릴 때.** `git check-ignore -v .vscode/settings.json`을 돌리면 `.gitignore`의 어느 줄 때문인지 나온다. `.vscode/` 한 줄로 폴더를 통째로 뺀 저장소라면, 뒤에 `!`를 붙여도 안의 파일은 살아나지 않는다. 그 줄을 세 줄로 바꾼다.

  ```gitignore
  .vscode/*
  !.vscode/settings.json
  !.vscode/extensions.json
  ```

- **늘어난 허용 규칙.** PR에 `.claude/settings.json`이 들어 있으면 `allow`에 무엇이 늘었는지 본다.
- **비밀값.** `Read(**/.env)` 같은 `deny`는 Claude의 읽기 도구와 알아볼 수 있는 셸 명령에 걸린다. 스크립트가 대신 읽는 것까지는 못 막는다. 그래서 막아 두었더라도 비밀값은 저장소 밖(비밀 관리 도구)에 둔다.
