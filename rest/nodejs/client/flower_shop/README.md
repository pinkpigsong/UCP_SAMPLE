<!--
   Copyright 2026 UCP Authors

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0
-->

# Flower Shop Happy Path Client (Node.js)

This sample mirrors the Python `flower_shop` happy-path client in Node.js with
TypeScript and `@ucp-js/sdk` schemas.

## Scope

The client runs the same contract-focused flow:

1. Discovery
2. Create checkout
3. Add item
4. Apply discount
5. Trigger fulfillment
6. Select destination
7. Select option
8. Complete checkout

## Prerequisites

- Node.js 20+
- A running UCP Node.js server (default `http://localhost:8182`)

## Install

```bash
npm install
```

## Run

```bash
npm run start -- --server_url=http://localhost:8182
```

## Export Request/Response Dialog

```bash
npm run start -- \
  --server_url=http://localhost:8182 \
  --export_requests_to=/tmp/ucp_test/happy_path_dialog.md
```

## Automated Demo

```bash
./extract_json_dialog.sh
```

The script seeds CSV data, starts the Node server, runs the client, and writes
an interaction log to `/tmp/ucp_test/happy_path_dialog.md`.
