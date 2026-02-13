<!--
   Copyright 2026 UCP Authors

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0
-->

# UCP Node.js 샘플 (Express + TypeScript ESM)

이 디렉토리는 공식 UCP samples 구조를 Node.js로 미러링한 PR-ready 형태입니다.
UCP REST 계약을 유지하면서 Python 레퍼런스 샘플을 현대적인 JavaScript 스타일로 재구성합니다.

## 현재 단계

현재 결과물은 **설계 + 스캐폴딩 + 계약 명세** 범위를 목표로 합니다.
아직 전체 동작 parity 포팅은 완료되지 않았습니다.

## 디렉토리 구조

- `server/`: Express 기반 UCP 머천트 서버 스캐폴드
- `client/flower_shop/`: Node.js 해피패스 클라이언트 스크립트
- `test_data/flower_shop/`: Python 샘플 기준 CSV 테스트 데이터
- `schemas/food.devpig.net/`: `food.devpig.net` 도메인 엔터프라이즈 확장 스키마

## 고정된 HTTP 계약

서버는 다음 엔드포인트 시그니처를 동일하게 유지합니다.

- `GET /.well-known/ucp`
- `POST /checkout-sessions`
- `GET /checkout-sessions/:id`
- `PUT /checkout-sessions/:id`
- `POST /checkout-sessions/:id/complete`
- `POST /checkout-sessions/:id/cancel`
- `GET /orders/:id`
- `PUT /orders/:id`
- `POST /testing/simulate-shipping/:id`

헤더 계약도 유지합니다.

- `UCP-Agent`
- `Idempotency-Key`
- `request-signature`
- `request-id`
- `Simulation-Secret`

런타임 계약은 다음과 같습니다.

- `PORT`
- `PRODUCTS_DB_PATH`
- `TRANSACTIONS_DB_PATH`
- `SIMULATION_SECRET`

## Python-to-Node 매핑

| Python 기준 | Node 스캐폴드 대응 | 상태 |
| --- | --- | --- |
| `rest/python/server/server.py` | `rest/nodejs/server/src/index.ts` | 구현됨 |
| `rest/python/server/routes/*` | `rest/nodejs/server/src/http/routes/*` | 구현됨 |
| `rest/python/server/services/*` | `rest/nodejs/server/src/domain/services/*` | 구현됨 |
| `rest/python/server/db.py` | `rest/nodejs/server/src/infra/sqlite/*` | 구현됨 |
| `rest/python/server/import_csv.py` | `rest/nodejs/server/scripts/import_csv.ts` | 구현됨 |
| `rest/python/client/flower_shop/simple_happy_path_client.py` | `rest/nodejs/client/flower_shop/simple_happy_path_client.ts` | 구현됨 |
| 전체 conformance 동등성 | Express 서비스 전체 동작 parity | 예정 |

## 빠른 시작

### 0) 원샷 실행 (서버 + 웹 대시보드)

```bash
./rest/nodejs/run_stack.sh
```

중지할 때는 `Ctrl+C`를 누르면 서버와 웹이 함께 종료됩니다.

### 1) 데이터 시드

```bash
cd rest/nodejs/server
npm install
npm run import:csv -- --data_dir=../test_data/flower_shop
```

### 2) 서버 실행

```bash
PORT=8182 npm run dev
```

### 3) 클라이언트 해피패스 실행

```bash
cd ../client/flower_shop
npm install
npm run start -- --server_url=http://localhost:8182
```

### 4) 전체 대화 로그 생성

```bash
cd rest/nodejs/client/flower_shop
./extract_json_dialog.sh
```

## 스캐폴드에서 다루는 테스트 시나리오

- Discovery 프로필 계약 검증
- Checkout 생성/조회/갱신 라이프사이클
- Idempotency 키 재시도 및 해시 불일치 충돌 처리
- 품절 재고 롤백 경로
- 할인 적용 후 totals 재계산
- fulfillment 목적지/옵션 선택 형태
- complete 이후 order 연결
- 시뮬레이션 배송 시크릿 검증
- 클라이언트 단계별 요청/응답 로그

## 참고

- `@ucp-js/sdk`를 단일 모델/스키마 기준으로 사용합니다.
- 경계 검증은 SDK 기반 Zod 스키마를 사용합니다.
- 음식 주문/배달 도메인 확장은 `schemas/food.devpig.net/2026-01-11/`을 기준으로 합니다.
- 현재 단계는 완전한 프로덕션 동작보다 아키텍처 명확성을 우선합니다.
