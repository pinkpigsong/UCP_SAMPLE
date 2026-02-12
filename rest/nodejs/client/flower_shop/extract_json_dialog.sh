#!/bin/bash

# Copyright 2026 UCP Authors
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../../../.." && pwd)"
SERVER_DIR="$ROOT_DIR/rest/nodejs/server"
CLIENT_DIR="$ROOT_DIR/rest/nodejs/client/flower_shop"
DB_DIR="/tmp/ucp_test"
SERVER_PORT=8182

mkdir -p "$DB_DIR"
rm -f "$DB_DIR"/*.db "$DB_DIR"/*.md "$DB_DIR"/*.log

cd "$SERVER_DIR"
npm run import:csv -- --products_db_path="$DB_DIR/products.db" --transactions_db_path="$DB_DIR/transactions.db" --data_dir="$ROOT_DIR/rest/nodejs/test_data/flower_shop"

PORT=$SERVER_PORT PRODUCTS_DB_PATH="$DB_DIR/products.db" TRANSACTIONS_DB_PATH="$DB_DIR/transactions.db" npm run dev > "$DB_DIR/server.log" 2>&1 &
SERVER_PID=$!

cleanup() {
  kill "$SERVER_PID" >/dev/null 2>&1 || true
}
trap cleanup EXIT

for i in {1..15}; do
  if curl -s "http://localhost:$SERVER_PORT/.well-known/ucp" >/dev/null; then
    break
  fi
  sleep 1
done

cd "$CLIENT_DIR"
npm run start -- --server_url="http://localhost:$SERVER_PORT" --export_requests_to="$DB_DIR/happy_path_dialog.md"

echo "Generated: $DB_DIR/happy_path_dialog.md"
