---
paths:
  - "**/*.cs"
  - "**/*.csproj"
---

# C# 파일을 고칠 때 (예시)

<!-- 모양만 참고한다. 내용은 setup 스킬이 저장소의 코드를 보고 새로 쓴다. -->

본보기: 계산은 `Shop.Core/Orders/OrderService.cs`, 화면은 `Shop.App/Orders/OrderViewModel.cs`

- 화면 프로젝트(`Shop.App`)는 데이터베이스를 직접 부르지 않는다. `Shop.Core`의 서비스를 거친다.
- nullable 경고를 `!`로 끄지 않는다. 비었을 때 무엇을 할지 적는다.
- 비동기 메서드는 끝까지 `await`로 잇는다. 중간에 `.Result`나 `.Wait()`가 있으면 화면이 멈출 수 있다.
- `async void`는 이벤트 핸들러에만 쓴다. 다른 곳에서는 안에서 난 오류를 아무도 잡지 못해 앱이 꺼진다.
- `HttpClient`는 `IHttpClientFactory`에서 받는다. 부를 때마다 새로 만들면 연결이 바닥난다.

고친 뒤 바로 볼 명령: `dotnet build -warnaserror`, 이어서 `dotnet test --filter Orders`
