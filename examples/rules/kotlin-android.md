---
paths:
  - "**/*.kt"
  - "**/*.kts"
---

# Kotlin 파일을 고칠 때 (예시)

<!-- 모양만 참고한다. 내용은 setup 스킬이 저장소의 코드를 보고 새로 쓴다. -->

본보기: `feature/orders/`의 `OrderScreen.kt`, `OrderViewModel.kt`, `OrderRepository.kt`

- 화면은 ViewModel이 준 상태를 그리기만 한다. 서버를 부르고 저장하는 것은 Repository가 한다.
- 화면에 보이는 글은 `strings.xml`에 둔다. 번역이 거기서 나간다.
- 비었을 수 있는 값에 `!!`를 붙이지 않는다. `?:`로 비었을 때 할 일을 적는다.
- 코루틴은 `viewModelScope`에서 띄운다. `GlobalScope`로 띄우면 화면을 닫아도 계속 돈다.
- 파일이나 DB를 읽는 함수는 자기 안에서 `withContext(Dispatchers.IO)`로 감싼다. 부르는 쪽이 챙기게 두면 언젠가 빠진다.
- 라이브러리 버전은 `gradle/libs.versions.toml`에서 바꾼다.

고친 뒤 바로 볼 명령: `./gradlew :feature:orders:testDebugUnitTest :feature:orders:lintDebug`
