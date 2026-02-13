#!/bin/bash

# Copyright 2026 UCP Authors
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
NODEJS_DIR="$ROOT_DIR/rest/nodejs"
SERVER_DIR="$NODEJS_DIR/server"
WEB_DIR="$NODEJS_DIR/client/flower_shop/web"
DATA_DIR="$NODEJS_DIR/test_data/flower_shop"

SERVER_PORT=8182
WEB_PORT=5173
WEB_HOST="127.0.0.1"
INSTALL_DEPS=1
SEED_DATA=1

DB_DIR="${UCP_DB_DIR:-/tmp/ucp_test}"
PRODUCTS_DB_PATH="${PRODUCTS_DB_PATH:-$DB_DIR/products.db}"
TRANSACTIONS_DB_PATH="${TRANSACTIONS_DB_PATH:-$DB_DIR/transactions.db}"
SIMULATION_SECRET="${SIMULATION_SECRET:-super-secret-sim-key}"

usage() {
  cat <<EOF
Usage: ./rest/nodejs/run_stack.sh [options]

Options:
  --server-port <port>   Server port (default: 8182)
  --web-port <port>      Dashboard port (default: 5173)
  --web-host <host>      Dashboard host (default: 127.0.0.1)
  --no-install           Skip npm install checks
  --no-seed              Skip CSV seed import
  -h, --help             Show help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --server-port)
      SERVER_PORT="$2"
      shift 2
      ;;
    --web-port)
      WEB_PORT="$2"
      shift 2
      ;;
    --web-host)
      WEB_HOST="$2"
      shift 2
      ;;
    --no-install)
      INSTALL_DEPS=0
      shift
      ;;
    --no-seed)
      SEED_DATA=0
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Required command not found: $1" >&2
    exit 1
  fi
}

require_cmd npm
require_cmd curl

if command -v lsof >/dev/null 2>&1; then
  if lsof -nP -iTCP:"$SERVER_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Server port already in use: $SERVER_PORT" >&2
    exit 1
  fi
  if lsof -nP -iTCP:"$WEB_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Web port already in use: $WEB_PORT" >&2
    exit 1
  fi
fi

mkdir -p "$DB_DIR"
SERVER_LOG="$DB_DIR/server.log"
WEB_LOG="$DB_DIR/web.log"

if [[ "$INSTALL_DEPS" -eq 1 ]]; then
  if [[ ! -d "$SERVER_DIR/node_modules" ]]; then
    (cd "$SERVER_DIR" && npm install)
  fi
  if [[ ! -d "$WEB_DIR/node_modules" ]]; then
    (cd "$WEB_DIR" && npm install)
  fi
fi

if [[ "$SEED_DATA" -eq 1 ]]; then
  (
    cd "$SERVER_DIR"
    npm run import:csv -- \
      --products_db_path="$PRODUCTS_DB_PATH" \
      --transactions_db_path="$TRANSACTIONS_DB_PATH" \
      --data_dir="$DATA_DIR"
  )
fi

cleanup() {
  if [[ -n "${WEB_PID:-}" ]]; then
    kill "$WEB_PID" >/dev/null 2>&1 || true
  fi
  if [[ -n "${SERVER_PID:-}" ]]; then
    kill "$SERVER_PID" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

(
  cd "$SERVER_DIR"
  PORT="$SERVER_PORT" \
  PRODUCTS_DB_PATH="$PRODUCTS_DB_PATH" \
  TRANSACTIONS_DB_PATH="$TRANSACTIONS_DB_PATH" \
  SIMULATION_SECRET="$SIMULATION_SECRET" \
  npm run dev >"$SERVER_LOG" 2>&1
) &
SERVER_PID=$!

for _ in {1..40}; do
  if curl -fsS "http://127.0.0.1:${SERVER_PORT}/.well-known/ucp" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

if ! curl -fsS "http://127.0.0.1:${SERVER_PORT}/.well-known/ucp" >/dev/null 2>&1; then
  echo "Server failed to start. See log: $SERVER_LOG" >&2
  exit 1
fi

(
  cd "$WEB_DIR"
  VITE_API_BASE_URL="http://127.0.0.1:${SERVER_PORT}" \
  npm run dev -- --host "$WEB_HOST" --port "$WEB_PORT" >"$WEB_LOG" 2>&1
) &
WEB_PID=$!

for _ in {1..40}; do
  if curl -fsS "http://${WEB_HOST}:${WEB_PORT}" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

if ! curl -fsS "http://${WEB_HOST}:${WEB_PORT}" >/dev/null 2>&1; then
  echo "Web dashboard failed to start. See log: $WEB_LOG" >&2
  exit 1
fi

echo "UCP stack is running."
echo "Server: http://127.0.0.1:${SERVER_PORT}"
echo "Dashboard: http://${WEB_HOST}:${WEB_PORT}"
echo "Logs: $SERVER_LOG, $WEB_LOG"
echo "Press Ctrl+C to stop both processes."

while true; do
  if ! kill -0 "$SERVER_PID" >/dev/null 2>&1; then
    echo "Server process stopped. See log: $SERVER_LOG" >&2
    exit 1
  fi
  if ! kill -0 "$WEB_PID" >/dev/null 2>&1; then
    echo "Web process stopped. See log: $WEB_LOG" >&2
    exit 1
  fi
  sleep 1
done

