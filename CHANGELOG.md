# CHANGELOG

## 0.7.2 — 2026-12-12

계획, 검증, 리뷰에 교차검증과 반증을 넣었다. 지금까지는 구현한 Claude가 같은 대화에서 자기 작업을 확인했고, 반증은 audit에만 있었다.

- `review-pr`: 이 대화의 맥락이 없는 새 에이전트(fork 아님)가 리뷰한다. 구현하며 내린 판단과 예상 결론은 넘기지 않는다. "반드시 고칠 것"은 전부, 리뷰어 원문 그대로 `cc-ready-extras:verifier`(없으면 새 에이전트)에 넘겨 반증한다. 견딤은 남기고, 모름은 "확인 필요"로 옮기고, 거짓은 깬 근거와 함께 "반증에서 뺀 지적"에 적는다. 검증 명령은 실행만 하고 고치지 않는다(`verify`를 부르지 않음). 한 파일 20줄 이하처럼 작은 변경은 직접 리뷰한다.
- `plan-feature`: 파일 3개 이상이거나 DB 스키마, 공개 API, 인증, 결제를 건드리는 작업은 승인 전에 새 에이전트가 빠진 호출부, 깨질 기존 동작, 빠진 검증을 찾는다. 코드에서 확인된 것만 계획에 반영한다.
- `verify`: plan.md 목표 중 명령으로 확인되지 않는 문장(예: "기존 응답 형식 그대로")은 끝났다고 하기 전에 반증한다. 보고서에 "반증" 줄을 더했다.
- 세팅이 만드는 `docs/ai-workflow.md`와 README의 흐름 설명을 맞췄다.

## 0.7.1 — 2026-12-12

안전장치 훅이 평범한 작업을 막던 오탐을 고치고, 놓치던 위험 명령을 더 막는다.

- 커밋, PR 메시지가 막히지 않는다. 메시지 안의 `don't` 같은 아포스트로피를 닫히지 않은 따옴표로 보고 막던 문제다. 원래 검사가 이 이유 하나로 막았고 아래 조건을 모두 만족할 때만, 본문을 빼고 나머지 명령을 다시 검사한다. 조건을 벗어나면 전처럼 막는다.
  - 본문을 문자 그대로 넘기는 형태: `<<'EOF'`, `<<"EOF"`, `<<\EOF`, PowerShell `@'...'@`
  - 명령은 `git`, `gh`, `cat`, `tee`처럼 데이터만 다루는 것뿐 (셸, `eval`, `source`, `iex`는 안 됨)
  - 본문 밖에 주석, 중괄호, 백틱, `${ }`, `$[ ]`, `$(( ))`, `$' '`, 프로세스 치환, 둥근 따옴표가 없음
- 검사 중 오류가 나면 막는다. 전에는 훅이 오류로 끝나 명령이 그대로 실행됐다.
- 이름으로 걸러 지우는 정리 명령을 막지 않는다: `Get-ChildItem . -Recurse -Filter *.tmp | Remove-Item` (`-Filter *`는 계속 막음).
- 홈 폴더를 직접 적은 경로(`C:\Users\me`, `/c/Users/me`, `/home/me`, `/Users/me`, `/root`)를 통째로 지우는 명령을 막는다. 그 아래 폴더는 그대로 지울 수 있다.
- 디스크 초기화 명령 `format D:`, `Clear-Disk`, `Remove-Partition`과, 파이프로 받은 내용을 그대로 실행하는 `... | iex`를 막는다.
- 설정 파일을 막을 때 어떤 파일인지 바르게 안내한다. 개인 설정 `~/.claude/settings.json`을 "팀 설정 파일"이라고 하던 문구를 고치고, 막는 이유(안전장치를 끌 수 있음)를 적는다. `CLAUDE_CONFIG_DIR`의 settings.json도 개인 설정으로 막는다.

## 0.7.0 — 2026-11-21

프로젝트 전체를 한 번에 점검하고 점수표를 내는 `audit`를 선택 기능에 더했다.

- `/cc-ready-extras:audit`: 기능, 디자인, 사용성, 접근성, 화면 문구, 코드 구조와 리팩터링 거리, 주석과 문서, 테스트, 보안, 성능 10개 영역을 영역마다 10점으로 매긴다. 화면이 없는 프로젝트는 화면 영역을 빼고 매긴다.
- 점수는 느낌이 아니라 남은 지적의 등급(P0, P1, P2)으로 계산한다. P0와 P1은 verifier 에이전트로 반증해 본 뒤 남은 것만 센다.
- 결과를 `.audit/`에 남기고, 다음 점검 때 직전과 비교해 되풀이, 새로 나옴, 사라짐을 붙인다. 1~2점 변화는 진척으로 말하지 않는다.
- 진단만 하고 코드는 고치지 않는다. 고칠 것은 refactor, fix-issue, update-docs, plan-feature로 넘긴다.
- `--quick`은 실행과 브라우저 없이 코드 영역(코드 구조, 주석과 문서, 테스트, 보안)만 본다.
- 기본 플러그인은 바뀌지 않았다. 버전만 함께 올렸다.

## 0.6.0 — 2026-11-17

이름을 **team-ai-kit에서 cc-ready로** 바꿨다. 혼자 쓰는 사람에게 팀 전용처럼 보이던 이름을, 키트의 핵심인 "명령 하나로 저장소에 맞는 Claude Code 세팅"에 맞췄다. 동작은 바뀌지 않았다.

- 마켓플레이스 `team-ai-kit` → `cc-ready`, 플러그인 `team-ai` → `cc-ready`, `team-ai-extras` → `cc-ready-extras`. 명령은 `/cc-ready:setup`, `/cc-ready:verify` 등으로 바뀐다.
- 설치: `claude plugin marketplace add hgko1207/cc-ready`, `claude plugin install cc-ready@cc-ready`. 예전 이름으로 설치했다면 `claude plugin uninstall team-ai@team-ai-kit` 뒤 새로 설치한다.
- 팀 설정 파일은 `.claude/cc-ready.json`으로 바뀌었다. 예전 `.claude/team-ai.json`도 계속 읽고 보호한다(새 파일이 있으면 새 파일 우선). 테스트 3개 추가.
- README에 Anthropic과 관계없는 개인 도구라는 안내를 넣었다.

## 0.5.0 — 2026-11-15

출시 직전에 빠뜨리기 쉬운 것을 plan.md에서 챙기게 했다.

- setup이 새로 만드는 plan.md에 `## 출시 전 확인` 목록을 넣는다. 기본은 비밀값과 배포 환경변수 두 줄이고, 저장소 종류에 따라 덧붙인다: 화면 있는 웹·앱(개인정보처리방침과 동의 안내, 아이콘·공유 미리보기 이미지, 404·오류 화면), PWA(실제 PNG 아이콘과 실기기 설치), 스토어 앱(등록 자료, Google Play 12명·14일 테스트). 라이브러리·내부 도구에는 넣지 않는다. 이미 있는 plan.md에는 넣지 않고 보고서에서 제안한다.
- plan-feature가 첫 출시·배포 작업을 계획할 때 이 목록의 남은 줄을 검증 항목에 넣는다.
- 재주입 훅은 바뀌지 않았다. 이 목록이 "다음 작업"에 섞이지 않는 것을 테스트로 확인했다.

## 0.4.1 — 2026-11-15

실제 저장소에 사람이 직접 적용해 본 결과를 반영한 문구 수정. 동작은 바뀌지 않았다.

- setup 보고가 "main에 커밋하면 훅이 막는다"고 틀리게 경고하던 문제를 고쳤다. 보호 브랜치 훅은 강제 push와 브랜치 삭제만 막는다는 사실을 setup 지시에 적고, 문서에 없는 동작을 짐작해 보고하지 않게 했다.
- `.claude/`·`.vscode/` 새 파일을 만들 때의 승인 창은 권한 모드가 Auto면 뜨지 않을 수 있다고 QUICKSTART와 setup 보고에 적었다.

## 0.4.0 — 2026-11-14

Claude Code와 Codex 같은 다른 AI 도구를 같이 쓰는 저장소 지원.

- setup에 AGENTS 방식 추가: 공통 규칙은 `AGENTS.md`, `CLAUDE.md`는 첫 줄 `@AGENTS.md`로 가져온 뒤 Claude 전용 안내만 둔다(공식 문서가 권하는 import 방식, Windows에서도 동작). CLAUDE.md·AGENTS.md가 둘 다 없으면 한 번 묻고, AGENTS.md만 있으면 이 방식을 제안한다.
- 대화 압축 후 재주입 훅이 `reinjectSections`의 섹션을 CLAUDE.md에서 못 찾으면 AGENTS.md에서 찾는다. AGENTS 방식이면 setup이 `검증 명령`, `하지 말 것`을 기본으로 넣는다.
- verify·review-pr·commit·plan-feature·open-pr·update-docs가 CLAUDE.md가 가져온 AGENTS.md도 함께 본다.

## 0.3.0 — 2026-11-10

첫 공개 버전(MIT).

- 기본 플러그인 `team-ai`: `setup`, `plan-feature`, `verify`, `review-pr`, `commit` 스킬과 보호 경로 차단, 위험 명령 차단, 수정 후 포맷, 대화 압축 후 남은 작업 다시 알림 훅.
- 선택 플러그인 `team-ai-extras`: `fix-issue`, `refactor`, `open-pr`, `update-docs` 스킬과 `verifier` 에이전트.
- 스택 규칙 예시 5종, 처음 쓰는 사람용 QUICKSTART, VS Code·Windows 참고 문서, 훅 테스트.
- setup이 마켓플레이스 주인을 기본 `hgko1207`로 채운다. 회사가 사본을 두었으면 그 주인으로 바꾼다.
