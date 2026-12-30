# cc-ready

Claude Code로 **기획하고, 화면을 정하고, 계획하고, 만들고, 확인하는 순서**를 맞춰 주는 무료 플러그인입니다. 혼자서도 팀에서도 같은 순서로 개발합니다.

## 1. 설치 (PC마다 한 번)

[Node.js](https://nodejs.org) LTS와 Git이 필요합니다. **Node가 없으면 안전장치가 조용히 꺼집니다.**

VS Code의 터미널(`` Ctrl+` ``)에 두 줄을 붙여 넣습니다.

```
claude plugin marketplace add hgko1207/cc-ready
claude plugin install cc-ready@cc-ready
```

터미널에서 `claude`를 찾을 수 없다고 나오면 Claude 대화창에 `/plugin install cc-ready --marketplace hgko1207/cc-ready`를 입력하고 **Install for you**를 고릅니다.

## 2. 세 가지만 쓰면 됩니다

대화를 새로 열고 입력합니다.

| 언제 | 입력 | 하는 일 |
|---|---|---|
| 폴더마다 처음 한 번 | `/cc-ready:setup` | 질문 하나를 하고 파일 세 개를 만듭니다. git 폴더가 아니면 하나 더 묻고, 팀이면 안내 문서를 하나 더 만듭니다 |
| 만들고 싶을 때 | `/cc-ready:make 만들고 싶은 것` | 일의 크기를 재고, 크기에 맞게 만들고 확인까지 합니다 |
| 저장할 때 | `/cc-ready:commit` | 이번에 고친 파일만 골라 커밋합니다 |

`make`는 일의 크기에 따라 다르게 갑니다.

| 부탁한 일 | 가는 길 |
|---|---|
| 작은 일. 메일 대소문자를 구분하지 않게 | 고치기 → 확인. 묻지 않습니다 |
| 보통 일. 주문 일부 취소 넣기 | 계획 → 만들기 → 확인. 돈처럼 정할 것이 있으면 먼저 묻고, 틀리면 해가 되는 일은 코드 검토를 한 번 합니다 |
| 큰 일. 예약 사이트 만들기 | 기획 → 화면 시안 셋 → 계획 → 설계 검토 → **한 번 묻기** → 만들기 → 확인 → 써 보기, 디자인 검토, 코드 리뷰 → 고치기 |

검토는 이 대화를 모르는 새 에이전트가 하고, 받은 지적은 다시 확인해서 맞는 것만 고칩니다.

기획은 `PRODUCT.md`, 화면 모양은 `DESIGN.md`, 할 일은 `plan.md`에 남습니다. 다른 사람이 이어서 하거나 다음 대화에서 해도 같은 기준으로 만듭니다.

impeccable, context7, Playwright 같은 도구가 이미 깔려 있으면 맞는 단계에서 불러 씁니다. 없어도 됩니다. 도구는 [skills.hgko.dev](https://skills.hgko.dev)에서 골라 볼 수 있습니다.

계획만 보고 싶으면 `/cc-ready:plan-feature`, 직접 고친 것을 확인만 하고 싶으면 `/cc-ready:verify`를 씁니다.

## 3. 저절로 막아 주는 것

- `.env`, 키 파일을 고치거나 지우기
- main 같은 보호 브랜치에 강제 push하거나 그 브랜치를 지우기
- 홈 폴더나 프로젝트를 통째로 지우기
- 인터넷에서 받은 스크립트를 바로 실행하기

설치하면 모든 폴더에서 켜집니다. **실수를 막는 장치이지 보안 장치는 아닙니다.** 비밀값은 저장소 밖에 두세요.

## 더 필요하면

- 처음부터 끝까지 따라 하기, 막혔을 때: [docs/QUICKSTART.md](docs/QUICKSTART.md)
- 팀에서 쓰기, 코드 리뷰, 버그 수정, 전체 점검, 끄는 법, 업데이트, 막지 못하는 것: [docs/details.md](docs/details.md)
- Windows에서 쓰기: [docs/vscode-windows.md](docs/vscode-windows.md)

[규니의 개발블로그](https://hgko-dev.tistory.com)에 써 온 작업 방식을 묶었습니다. MIT 라이선스입니다. Anthropic과 관계없는 개인 오픈소스 도구이며, Claude와 Claude Code는 Anthropic의 상표입니다.
