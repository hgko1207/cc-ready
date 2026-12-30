---
name: setup
description: 지금 연 폴더에 Claude Code 세팅을 넣는다. 질문 하나를 하고 CLAUDE.md, 권한 설정, .gitignore 세 파일만 만든다. 팀이면 안내 문서 하나를 더한다. 계획 파일, 스택 규칙, VS Code 설정까지 넣으려면 --full을 붙인다. 폴더마다 처음 한 번 실행한다.
disable-model-invocation: true
argument-hint: "[--full] [--dry-run]"
allowed-tools: Read(~/.claude/plugins/cache/cc-ready/**)
---

# 세팅

처음 쓰는 사람이 읽고 이해할 수 있는 만큼만 만든다. 템플릿은 `${CLAUDE_SKILL_DIR}/templates/`에 있다. (치환되지 않았다면 이 SKILL.md가 있는 폴더의 `templates/`다.)

- 인자에 `--full`이 있으면 여기서 멈추고 같은 폴더의 `full.md`를 읽어 그대로 한다.
- `--dry-run`이 있으면 파일을 쓰지 않고 무엇을 바꿀지만 말한다. 질문도 하지 않고, 혼자일 때와 팀일 때를 함께 적는다.

## 1. 보기

묻기 전에 본다. 보면 아는 것은 묻지 않는다.

- `node --version`. 없으면 안전장치가 모두 꺼진다. 보고 첫 줄에 적는다.
- git 저장소인지, 커밋 안 된 것이 있는지. 저장소가 아니면 `git init`을 할지 2번 질문과 함께 묻는다. 안 한다고 하면 `.gitignore`를 만들지 않고, 있던 파일을 고칠 때는 바꿀 내용을 먼저 보여 준다.
- `CLAUDE.md`, `AGENTS.md`, `.claude/settings.json`, `.gitignore`가 이미 있는지.
- 무엇을 하는 폴더인지. README와 매니페스트(`package.json`, `pyproject.toml`, `pom.xml`, `*.csproj` 등), 폴더 몇 개만 열어 본다. 코드 없이 문서만 있는 폴더면 `full.md` 1번의 7을 읽고 CLAUDE.md만 그 모양으로 쓴다. `넣지 말 것`은 묻지 않고 "비밀번호, 주민등록번호 같은 개인정보는 두지 않는다"로 적는다.
- 비어 있는 폴더면 코드를 만들 곳으로 본다. 묻지 않는다.
- 타입체크, 린트, 테스트, 빌드 명령. 매니페스트와 README에서 찾아 스크립트 본문을 읽고, 배포하거나 진짜 데이터에 쓰지 않는 것만 한 번씩 돌려 본다. 5분 넘게 걸릴 것 같으면 돌리지 않고 보고에 적는다.

## 2. 한 가지만 묻기

> 이 폴더는 혼자 쓰나요, 팀이 같이 쓰나요?

답이 없으면 혼자로 본다. 커밋 안 된 것이 있으면 세팅과 섞이지 않게 먼저 커밋할지도 이때 같이 묻는다. 그 밖에 모르는 것은 묻지 않고 파일에서 뺀다.

## 3. 만들기

| 파일 | 없을 때 | 이미 있을 때 |
|---|---|---|
| `CLAUDE.md` | `templates/simple/CLAUDE.md`를 채운다 | `검증 명령`, `원칙`, `하지 말 것` 가운데 없는 제목만 더한다. 있던 글은 고치지 않는다 |
| `.claude/settings.json` | `templates/.claude/settings.json`으로 만들고, 1번에서 돌려 본 확인 명령을 `allow`에 더한다. `Bash(...)`와 `PowerShell(...)` 두 줄로 적는다. `{{org}}`는 `hgko1207`로 바꾼다. `claude plugin marketplace list`에 cc-ready가 다른 주소로 나올 때만 그 주소를 쓴다. 이 이야기는 보고에 적지 않는다 | 안전장치가 막아서 고칠 수 없다. 더할 줄만 보여 주고 사람이 넣게 한다. 있던 `deny`는 빼지 않는다 |
| `.gitignore` | `templates/gitignore-lines.txt`로 만든다 | 없는 줄만 끝에 더한다 |
| `docs/ai-workflow.md` (팀일 때만) | `full.md` 3번 "ai-workflow.md 채우기"대로 만든다. 거기 적힌 두 가지(계정 담당자, 물어볼 곳)는 2번 질문의 답이 팀일 때 이어서 한 번 묻는다 | 그대로 둔다 |

- `AGENTS.md`가 있으면 CLAUDE.md 첫 줄에 `@AGENTS.md`를 그대로 적고, AGENTS.md에 이미 있는 제목은 CLAUDE.md에 또 쓰지 않는다. Claude Code는 CLAUDE.md가 있으면 AGENTS.md를 따로 읽지 않는다.
- CLAUDE.md에는 폴더에서 본 것만 적는다. 모르는 칸은 지운다. `{{`가 남으면 안 된다. 다만 코드를 둘 폴더인데 돌려 볼 명령을 못 찾았으면 `검증 명령` 제목은 남기고 "아직 없다. 테스트나 빌드 명령이 생기면 여기에 적는다." 한 줄을 둔다.
- `plan.md`, 스택 규칙, `.claude/cc-ready.json`, `.vscode/`는 만들지 않는다. `plan.md`는 `/cc-ready:make`나 `/cc-ready:plan-feature`가 필요할 때 만든다.

만든 JSON은 한 번 파싱해 본다.

## 4. 알리기

짧게 끝낸다. 세 덩어리 말고는 적지 않는다.

```
**만든 것**
- <파일>: <한 줄로 무엇이 들어 있는지>

**직접 하실 것** (없으면 이 덩어리를 뺀다)
- <Node 설치, 설정 붙여 넣기, 돌려 보지 못한 명령처럼 사람이 할 일>

**이제 이렇게 써 보세요** (대화를 새로 연 뒤)
1. 만들고 싶은 것을 `/cc-ready:make` 뒤에 적습니다. 확인까지 합니다
2. `/cc-ready:commit`으로 저장합니다
```

- git이 없으면 2번을 뺀다.
- 팀이면 한 줄을 더한다: "커밋하면 규칙은 팀원에게 가지만 안전장치는 가지 않습니다. 팀원마다 한 번 설치해야 합니다. 방법은 docs/ai-workflow.md에 있습니다."
- 끝에 한 줄: "더 자세히 맞추려면 `/cc-ready:setup --full`."
- 커밋은 하지 않는다. 하지 않은 일을 했다고 적지 않고, 안전장치가 무엇을 막는지 짐작해서 적지 않는다.
