---
paths:
  - "src/main/java/**/*.java"
  - "src/test/java/**/*.java"
---

# Spring 파일을 고칠 때 (예시)

<!-- 모양만 참고한다. 내용은 setup 스킬이 저장소의 코드를 보고 새로 쓴다. -->

본보기: `order/` 폴더의 `OrderController.java`, `OrderService.java`, `OrderServiceTest.java`

- 컨트롤러는 서비스만 부른다. 리포지토리는 서비스 안에서 쓴다.
- 응답은 `OrderResponse` 같은 전용 클래스에 담아 보낸다. 엔티티를 그대로 보내면 열을 하나 더했을 때 밖으로 새어 나간다.
- 필요한 것은 생성자로 받는다(`@RequiredArgsConstructor`).
- 업무 오류는 `BusinessException`으로 던진다. HTTP 상태로 바꾸는 일은 `GlobalExceptionHandler`가 한다.
- 목록을 돌면서 연결된 엔티티를 꺼내면 한 줄마다 쿼리가 나간다. `@EntityGraph`로 한 번에 가져온다.
- `@Transactional`은 서비스의 메서드에 붙인다. 같은 클래스 안에서 부르면 걸리지 않는다.
- 표를 바꾸려면 `db/migration/`에 파일을 새로 더한다. 있던 파일은 고치지 않는다.

고친 뒤 바로 볼 명령: `./gradlew test --tests "*Order*"`
