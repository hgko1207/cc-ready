---
name: commit
description: 이번 작업으로 바뀐 것만 골라 저장소의 커밋 규칙대로 커밋한다. 원격에 올리지는 않는다.
disable-model-invocation: true
argument-hint: "[커밋 메시지 힌트]"
allowed-tools:
  - Bash(git status *)
  - Bash(git diff *)
  - Bash(git log *)
  - Bash(git branch --show-current)
  - Bash(git rev-parse *)
  - Bash(git commit *)
  - PowerShell(git status *)
  - PowerShell(git diff *)
  - PowerShell(git log *)
  - PowerShell(git branch --show-current)
  - PowerShell(git rev-parse *)
  - PowerShell(git commit *)
---

# 팀 규칙 커밋

## 순서

1. **무엇이 바뀌었나**: `git status`, `git diff`, `git diff --staged`로 바뀐 것을 다 본다. 이미 스테이징된 것이 있으면 사용자가 골라 둔 것이니, 그것만 커밋할지 묻는다.
2. **어느 브랜치인가**: `git branch --show-current`가 `main`이나 `master`면 작업 브랜치 이름을 하나 지어 그리로 옮길지 묻는다. 그대로 하라고 하면 여기에 커밋한다.
3. **몇 개로 나눌까**: 바뀐 것을 한 문장으로 말해 본다. "그리고"로 이어야 말이 되면 그 자리에서 커밋을 나눈다. 모양만 다듬은 것과 동작을 바꾼 것은 늘 나눈다.
4. **무엇을 뺄까**: 이번 작업과 상관없는 파일, 해 보다 남은 출력과 임시 파일은 빼고, 뺀 것은 이름을 말해 준다. 키나 비밀번호는 파일 이름(`.env`, `*.pem`, `*.key`)과 바뀐 줄에서 둘 다 찾는다. 하나라도 나오면 거기서 멈추고 `파일:줄`을 알린다. 값은 옮겨 적지 않는다.
5. **담기**: 남은 파일을 `git add <파일>`로 이름을 대서 담는다. 폴더째 담지 않는다. `git diff --staged`로 담긴 것을 마지막으로 본다.
6. **커밋**: 메시지를 보여 주고 커밋한다. 힌트 인자가 있으면 반영한다.

## 메시지

첫 줄은 쓰는 사람이 겪던 일로 적는다. 겉으로 보이는 것이 없으면 한 일을 그대로 적는다. 코드를 봐서는 알 수 없는 까닭이 있을 때만 한 줄 띄고 본문을 더한다.

```
fix(order): 새로고침하면 두 번 결제되던 것을 막는다

이미 낸 주문인지 서버에서 먼저 확인한다.

Refs #12
```

모양은 이 저장소가 쓰던 것을 따른다. CLAUDE.md(가져온 AGENTS.md 포함)의 "커밋 규칙"을 보고, 적힌 것이 없으면 `git log --oneline -20`을 본다. 둘 다 비었을 때만 위 예시처럼 앞에 낱말을 붙인다(Conventional Commits). `feat`(새로 되는 것), `fix`(안 되던 것), `refactor`(결과는 그대로 두고 코드만), `perf`, `test`, `docs`, `build`, `ci`에서 고르고, 어디에도 안 맞으면 `chore`다.

## 규칙

- 여기서는 새 커밋을 만드는 것까지만 한다. 이미 있는 커밋을 고치거나(`--amend`, 리베이스) 원격에 올리는 것은 사용자가 따로 시킬 때 한다. 올릴 때 `open-pr`(선택 기능)이 있으면 그것을 쓴다.
- 커밋 훅이 막으면 나온 말을 읽는다. 이번 작업에서 생긴 문제면 고쳐서 다시 커밋하고, 전부터 있던 문제면 멈추고 알린다. `--no-verify`로 건너뛰는 것은 사용자가 정한다.
- plan.md 항목을 끝낸 커밋이면 해당 항목이 `[x]`인지 확인한다.
