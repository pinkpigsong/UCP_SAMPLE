<!--
   Copyright 2026 UCP Authors

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0
-->

# UCP Node.js Server (Express Scaffold)

This package provides an Express + TypeScript ESM scaffold that preserves the
UCP shopping REST contract while modernizing internal architecture into:

- `http/routes`
- `domain/services`
- `domain/repositories`
- `infra/sqlite`

## Install

```bash
npm install
```

## Seed CSV Data

```bash
npm run import:csv -- --data_dir=../test_data/flower_shop
```

## Run

```bash
PORT=8182 npm run dev
```

## Environment Variables

- `PORT`
- `PRODUCTS_DB_PATH`
- `TRANSACTIONS_DB_PATH`
- `SIMULATION_SECRET`
- `UCP_SERVER_VERSION`

## Endpoints

- `GET /.well-known/ucp`
- `POST /checkout-sessions`
- `GET /checkout-sessions/:id`
- `PUT /checkout-sessions/:id`
- `POST /checkout-sessions/:id/complete`
- `POST /checkout-sessions/:id/cancel`
- `GET /orders/:id`
- `PUT /orders/:id`
- `POST /testing/simulate-shipping/:id`

## Notes

This stage prioritizes architecture and contract stabilization. Full behavior
parity and conformance pass are planned as follow-up work.
