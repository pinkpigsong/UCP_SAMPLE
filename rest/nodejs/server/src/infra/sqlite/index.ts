/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import { initSqlite, type SqliteConfig } from './db.js';
import { SqliteCatalogRepository } from './sqlite-catalog-repository.js';
import { SqliteCheckoutRepository } from './sqlite-checkout-repository.js';
import { SqliteIdempotencyRepository } from './sqlite-idempotency-repository.js';
import { SqliteInventoryRepository } from './sqlite-inventory-repository.js';
import { SqliteOrderRepository } from './sqlite-order-repository.js';
import { SqliteRequestLogRepository } from './sqlite-request-log-repository.js';

export function createSqliteInfrastructure(config: SqliteConfig) {
  const dbs = initSqlite(config);

  return {
    dbs,
    catalogRepository: new SqliteCatalogRepository(dbs.productsDb, dbs.transactionsDb),
    checkoutRepository: new SqliteCheckoutRepository(dbs.transactionsDb),
    orderRepository: new SqliteOrderRepository(dbs.transactionsDb),
    inventoryRepository: new SqliteInventoryRepository(dbs.transactionsDb),
    idempotencyRepository: new SqliteIdempotencyRepository(dbs.transactionsDb),
    requestLogRepository: new SqliteRequestLogRepository(dbs.transactionsDb),
  };
}
