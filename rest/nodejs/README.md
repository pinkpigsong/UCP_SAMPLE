<!--
   Copyright 2026 UCP Authors

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0
-->

# UCP Node.js Samples (Express + TypeScript ESM)

This directory is a PR-ready Node.js mirror of the official UCP samples layout.
It provides a modern JavaScript reinterpretation of the Python reference
samples while preserving the UCP REST contract.

## Scope Level

This delivery is intentionally **design + scaffolding + contract specification**.
It is not a full parity port yet.

## Directory Layout

- `server/`: Express-based UCP merchant server scaffold.
- `client/flower_shop/`: Node.js happy-path client script.
- `test_data/flower_shop/`: CSV test dataset mirrored from Python sample data.

## Fixed HTTP Contract

The server keeps the same endpoint signatures:

- `GET /.well-known/ucp`
- `POST /checkout-sessions`
- `GET /checkout-sessions/:id`
- `PUT /checkout-sessions/:id`
- `POST /checkout-sessions/:id/complete`
- `POST /checkout-sessions/:id/cancel`
- `GET /orders/:id`
- `PUT /orders/:id`
- `POST /testing/simulate-shipping/:id`

Header contract is preserved:

- `UCP-Agent`
- `Idempotency-Key`
- `request-signature`
- `request-id`
- `Simulation-Secret`

Runtime contract:

- `PORT`
- `PRODUCTS_DB_PATH`
- `TRANSACTIONS_DB_PATH`
- `SIMULATION_SECRET`

## Python-to-Node Mapping

| Python reference | Node scaffold equivalent | Status |
| --- | --- | --- |
| `rest/python/server/server.py` | `rest/nodejs/server/src/index.ts` | Implemented |
| `rest/python/server/routes/*` | `rest/nodejs/server/src/http/routes/*` | Implemented |
| `rest/python/server/services/*` | `rest/nodejs/server/src/domain/services/*` | Implemented |
| `rest/python/server/db.py` | `rest/nodejs/server/src/infra/sqlite/*` | Implemented |
| `rest/python/server/import_csv.py` | `rest/nodejs/server/scripts/import_csv.ts` | Implemented |
| `rest/python/client/flower_shop/simple_happy_path_client.py` | `rest/nodejs/client/flower_shop/simple_happy_path_client.ts` | Implemented |
| Full conformance parity | Full Express service behavior parity | Planned |

## Quick Start

### 1) Seed data

```bash
cd rest/nodejs/server
npm install
npm run import:csv -- --data_dir=../test_data/flower_shop
```

### 2) Run server

```bash
PORT=8182 npm run dev
```

### 3) Run client happy path

```bash
cd ../client/flower_shop
npm install
npm run start -- --server_url=http://localhost:8182
```

### 4) Generate full dialog log

```bash
cd rest/nodejs/client/flower_shop
./extract_json_dialog.sh
```

## Test Scenarios Covered in Scaffold

- Discovery profile contract.
- Checkout create/get/update lifecycle.
- Idempotency key replay and mismatch conflict handling.
- Out-of-stock rollback path.
- Discount total recomputation.
- Fulfillment destination/option selection shape.
- Complete checkout order linking.
- Simulation secret guard on shipping trigger.
- Client-side stepwise request/response logging.

## Notes

- `@ucp-js/sdk` is the single model/schema basis.
- Validation uses Zod schemas from the SDK at service boundaries.
- This stage favors architecture clarity over complete production behavior.
