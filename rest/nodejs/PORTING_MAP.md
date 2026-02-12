<!--
   Copyright 2026 UCP Authors

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0
-->

# Python-to-Node Porting Map

This document defines the explicit porting intent from Python sample components
to the Node.js Express scaffold.

## Feature Mapping

| Feature | Python reference | Node scaffold | Notes |
| --- | --- | --- | --- |
| Discovery profile | `rest/python/server/routes/discovery.py` | `rest/nodejs/server/src/http/routes/discovery.ts` | Contract-preserving response shape |
| Checkout API | `rest/python/server/routes/ucp_implementation.py` | `rest/nodejs/server/src/http/routes/checkout.ts` | Same endpoint paths and methods |
| Order API | `rest/python/server/routes/order.py` | `rest/nodejs/server/src/http/routes/order.ts` | Same endpoint paths and methods |
| Simulated shipping | `rest/python/server/routes/order.py` and testing route | `rest/nodejs/server/src/http/routes/testing.ts` | `Simulation-Secret` header kept |
| Checkout domain service | `rest/python/server/services/checkout_service.py` | `rest/nodejs/server/src/domain/services/checkout-service.ts` | Includes idempotency, inventory reserve/release, discount + fulfillment scaffolding |
| Fulfillment options | `rest/python/server/services/fulfillment_service.py` | `rest/nodejs/server/src/domain/services/fulfillment-service.ts` | Shipping-rate driven option generation |
| DB layer | `rest/python/server/db.py` | `rest/nodejs/server/src/infra/sqlite/*.ts` | Repository-based SQLite access |
| CSV import | `rest/python/server/import_csv.py` | `rest/nodejs/server/scripts/import_csv.ts` | Same flower-shop dataset inputs |
| Dump tools | `dump_inventory.py`, `dump_transactions.py`, `dump_log.py` | `dump_inventory.ts`, `dump_transactions.ts`, `dump_log.ts` | Same operational purpose |
| Happy-path client | `rest/python/client/flower_shop/simple_happy_path_client.py` | `rest/nodejs/client/flower_shop/simple_happy_path_client.ts` | Step 0..7 parity |

## Contract Guarantees for this Stage

- Endpoint and header contracts are fixed.
- Environment variable contract is fixed.
- Data seeding contract (`flower_shop` CSV) is fixed.
- Type/schema source of truth is fixed to `@ucp-js/sdk`.

## Deferred to Next Stage

- Full behavioral parity with Python implementation.
- Conformance test execution and pass report.
- Complete AP2 and advanced webhook validation flow.
