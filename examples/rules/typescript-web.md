---
paths:
  - "src/**/*.ts"
  - "src/**/*.tsx"
  - "app/**/*.ts"
  - "app/**/*.tsx"
---

# TypeScript 웹 파일을 고칠 때 (예시)

<!-- 모양만 참고한다. 내용은 setup 스킬이 저장소의 코드를 보고 새로 쓴다. -->

본보기: 화면은 `app/orders/page.tsx`, 서버 호출은 `lib/api/orders.ts`

- 화면은 서버 컴포넌트로 시작한다. 누르거나 입력하는 부분만 떼어 `"use client"`를 붙인다.
- 서버 호출은 `lib/api/`에만 둔다. 화면에서 `fetch`를 부르지 않는다.
- 밖에서 온 값의 타입을 모르면 `any`로 넘기지 말고 zod로 확인한 뒤에 쓴다.
- `NEXT_PUBLIC_`으로 시작하는 환경 변수는 브라우저에서 누구나 볼 수 있다. 키를 넣지 않는다.
- 날짜는 `lib/format.ts`로 보여 준다. 화면마다 `toLocaleString`을 쓰면 서버와 브라우저의 시간대가 달라 글자가 바뀌어 보인다.

고친 뒤 바로 볼 명령: `npx tsc --noEmit`, 이어서 `npx eslint <고친 파일>`. 화면이면 브라우저에서 눌러 본다.
