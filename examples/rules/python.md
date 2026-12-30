---
paths:
  - "**/*.py"
---

# Python 파일을 고칠 때 (예시)

<!-- 모양만 참고한다. 내용은 setup 스킬이 저장소의 코드를 보고 새로 쓴다. -->

본보기: 모듈은 `src/shop/orders.py`, 테스트는 `tests/test_orders.py`

- 지금 시각은 `datetime.now(tz=UTC)`로 만든다. 시간대가 없는 값과 견주면 `TypeError`가 난다.
- `except` 뒤에 잡을 예외의 이름을 적는다. 이름 없는 `except:`는 `Ctrl+C`까지 삼킨다.
- `def f(items=[])`의 목록은 부를 때마다 새로 생기지 않고 앞에서 넣은 것이 남는다. `None`으로 받아 안에서 만든다.
- 새 패키지를 쓰면 `pyproject.toml`에 먼저 적는다. 적지 않으면 내 PC에서만 돈다.

고친 뒤 바로 볼 명령: `ruff check src tests`, 이어서 `pytest tests/test_orders.py`
