# 다른 스킬과 도구 불러 쓰기

잘 만든 스킬이 이미 있으면 그것을 쓴다. 이 파일은 어느 단계에서 무엇을 부르는지만 정한다.

## 규칙

1. **지금 설치된 것만 쓴다.** 이 대화의 스킬 목록과 도구 목록에 보이는 것이 설치된 것이다. 없는 것을 설치하지 않고, 설치하자고 중간에 멈추지도 않는다.
2. **단계마다 하나.** 디자인 스킬 둘을 같이 쓰면 서로 다른 말을 한다. 표에서 위에 있는 것이 먼저다.
3. **적는 곳은 하나다.** 기획은 `PRODUCT.md`, 모양은 `DESIGN.md`, 할 일은 `plan.md`. 부른 스킬이 다른 파일에 계획을 따로 만들면 그 내용을 여기로 옮긴다.
4. **부를 때 넘기는 것**: 이미 정한 파일 세 개, 이번에 할 단계, 바꾸지 않을 것. 이미 답을 받은 것을 사용자에게 다시 묻지 않게 한다.
5. **이 스킬의 멈춤을 지킨다.** 부른 스킬이 커밋, push, 배포, 설치를 하려고 하면 거기서 끊는다.
6. 디자인 스킬을 불렀으면 방향은 그쪽을 따르고, design.md에서는 "꼭 있을 것", 상태, 값의 기준만 본다.
7. 사용자가 이름을 대며 부탁한 스킬이 있으면 표보다 그것이 먼저다.

## 단계마다 부를 것

| 단계 | 있으면 부를 것 | 없으면 |
|---|---|---|
| 기획 | 없음 | [brief.md](brief.md) |
| 화면 방향 | 있는 제품이나 일하는 화면은 `impeccable`의 shape. 새로 만드는 소개 페이지는 `taste-skill`, `hallmark`. 색과 글꼴 기준만 필요하면 `ui-ux-pro-max` | [design.md](design.md) |
| 라이브러리 쓰는 법 | `context7` 도구 | 공식 문서, 설치된 패키지 안의 설명 |
| 화면 코드 | `modern-web-guidance` | 브라우저에 원래 있는 기능부터 쓴다 |
| 화면 보기 | 브라우저 도구: `agent-browser`, `playwright`, `chrome-devtools` | [screens.md](../verify/screens.md)의 "도구가 없을 때" |
| 보안 | 내장 `security-review` | [safety.md](safety.md) |
| 화면 다듬기 | `impeccable`의 polish. 규칙만 볼 때는 `web-design-guidelines` | design.md를 옆에 두고 screens.md를 다시 본다 |
| 한국어 글 | `im-not-ai` | design.md의 "글" |

`security-review`를 불러도 safety.md에서 해 볼 것은 해 본다. 그쪽은 코드를 읽고, 이쪽은 직접 해 본다.

## 무거워서 먼저 묻는 것

아래는 묻는 것이 많거나 오래 걸리거나 스스로 커밋한다. 저절로 부르지 않는다. 사용자가 부탁하거나, 끝 보고에서 권했을 때 좋다고 하면 부른다.

| 스킬 | 이럴 때 권한다 |
|---|---|
| gstack `office-hours` | 만들 가치가 있는지부터 따지고 싶을 때 |
| gstack `plan-ceo-review`, `plan-eng-review`, `plan-design-review` | 계획을 역할별로 깊게 따지고 싶을 때 |
| gstack `qa` | 다 만든 웹을 구석구석 눌러 보고 고칠 때. 고친 것을 스스로 커밋한다 |
| `impeccable`의 critique | 화면을 점수로 보고 싶을 때 |
| `cc-ready-extras`의 `audit` | 프로젝트 전체를 점수표로 볼 때 |
| `security-audit-skill` | 내놓기 전에 보안을 깊게 볼 때. 돈과 시간이 많이 든다 |

## 도구를 더 찾을 때

끝 보고에서, 이번에 없어서 아쉬웠던 것이 있으면 하나만 권한다. 설치 방법과 주의할 점은 [skills.hgko.dev](https://skills.hgko.dev)에 한국어로 정리돼 있다. 만드는 것별 순서와 요청문은 [레시피](https://skills.hgko.dev/recipes/)에 있다. 설치는 사람이 읽어 보고 한다.
