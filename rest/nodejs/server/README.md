<!--
   Copyright 2026 UCP Authors

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0
-->

# UCP Node.js 서버 (Express 스캐폴드)

이 패키지는 UCP 쇼핑 REST 계약을 유지하면서 내부 구조를 현대화한
Express + TypeScript ESM 스캐폴드를 제공합니다.

- `http/routes`
- `domain/services`
- `domain/repositories`
- `infra/sqlite`

## 설치

```bash
npm install
```

## CSV 데이터 시드

```bash
npm run import:csv -- --data_dir=../test_data/flower_shop
```

## 실행

```bash
PORT=8182 npm run dev
```

## 환경 변수

- `PORT`
- `PRODUCTS_DB_PATH`
- `TRANSACTIONS_DB_PATH`
- `SIMULATION_SECRET`
- `UCP_SERVER_VERSION`

## 엔드포인트

- `GET /.well-known/ucp`
- `POST /checkout-sessions`
- `GET /checkout-sessions/:id`
- `PUT /checkout-sessions/:id`
- `POST /checkout-sessions/:id/complete`
- `POST /checkout-sessions/:id/cancel`
- `GET /orders/:id`
- `PUT /orders/:id`
- `POST /testing/simulate-shipping/:id`

## 참고

현재 단계는 아키텍처 정리와 계약 고정을 우선합니다.
전체 동작 동등성(parity) 및 conformance 통과는 후속 작업으로 계획되어 있습니다.
