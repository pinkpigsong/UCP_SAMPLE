<!--
   Copyright 2026 UCP Authors

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0
-->

# Flower Shop 해피패스 클라이언트 (Node.js)

이 샘플은 Python `flower_shop` 해피패스 클라이언트를
TypeScript와 `@ucp-js/sdk` 스키마 기반으로 Node.js에 맞게 구성한 것입니다.

## 범위

클라이언트는 동일한 계약 중심 흐름을 실행합니다.

1. Discovery
2. 체크아웃 생성
3. 상품 추가
4. 할인 적용
5. fulfillment 생성 트리거
6. 배송지 선택
7. 배송 옵션 선택
8. 체크아웃 완료

## 사전 요구사항

- Node.js 20+
- 실행 중인 UCP Node.js 서버 (기본값 `http://localhost:8182`)

## 설치

```bash
npm install
```

## 실행

```bash
npm run start -- --server_url=http://localhost:8182
```

## 요청/응답 대화 로그 내보내기

```bash
npm run start -- \
  --server_url=http://localhost:8182 \
  --export_requests_to=/tmp/ucp_test/happy_path_dialog.md
```

## 자동 데모 실행

```bash
./extract_json_dialog.sh
```

스크립트는 CSV 데이터를 시드하고, Node 서버를 시작한 뒤 클라이언트를 실행하며,
상호작용 로그를 `/tmp/ucp_test/happy_path_dialog.md`에 기록합니다.

## 웹 대시보드 (React)

버튼으로 각 액션을 실행하고, 상태/로그/응답 JSON을 확인하려면:

```bash
cd web
npm install
npm run dev
```

기본 API는 `http://localhost:8182`이며, 화면 상단 입력에서 변경할 수 있습니다.
