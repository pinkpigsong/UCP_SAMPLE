<!--
   Copyright 2026 UCP Authors

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0
-->

# UcpTest

UCP(Universal Commerce Protocol) 샘플을 Node.js 기반으로 재구성한 실험/개발 저장소입니다.
현재는 쇼핑 샘플 구조를 유지하면서 `food.devpig.net` 도메인 확장을 적용해
음식 주문/배달 시나리오를 검증할 수 있도록 구성되어 있습니다.

## 주요 경로

- `/Users/wonho/develop/UcpTest/rest/nodejs`
  - Node.js 서버/클라이언트/웹 대시보드/스키마가 포함된 메인 프로젝트
- `/Users/wonho/develop/UcpTest/rest/nodejs/server`
  - Express + TypeScript 서버
- `/Users/wonho/develop/UcpTest/rest/nodejs/client/flower_shop`
  - CLI 클라이언트 및 React 대시보드
- `/Users/wonho/develop/UcpTest/rest/nodejs/schemas/food.devpig.net`
  - 도메인 전용 엔터프라이즈 스키마

## 빠른 실행

프로젝트 루트에서 다음 명령으로 서버와 웹 대시보드를 한 번에 실행할 수 있습니다.

```bash
./rest/nodejs/run_stack.sh
```

- 서버: `http://127.0.0.1:8182`
- 대시보드: `http://127.0.0.1:5173`
- 종료: `Ctrl+C`

## 문서

상세 문서는 아래 파일을 참고하세요.

- `/Users/wonho/develop/UcpTest/rest/nodejs/README.md`

