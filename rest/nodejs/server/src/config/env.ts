/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

export interface ServerEnv {
  port: number;
  productsDbPath: string;
  transactionsDbPath: string;
  simulationSecret: string;
  serverVersion: string;
}

export function readEnv(env: NodeJS.ProcessEnv = process.env): ServerEnv {
  return {
    port: Number(env.PORT ?? 8182),
    productsDbPath: env.PRODUCTS_DB_PATH ?? '/tmp/ucp_test/products.db',
    transactionsDbPath:
      env.TRANSACTIONS_DB_PATH ?? '/tmp/ucp_test/transactions.db',
    simulationSecret: env.SIMULATION_SECRET ?? 'super-secret-sim-key',
    serverVersion: env.UCP_SERVER_VERSION ?? '2026-01-11',
  };
}
