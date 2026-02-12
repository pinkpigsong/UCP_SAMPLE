/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import { readEnv } from './config/env.js';
import { CheckoutService } from './domain/services/checkout-service.js';
import { FulfillmentService } from './domain/services/fulfillment-service.js';
import { createApp } from './app.js';
import { createSqliteInfrastructure } from './infra/sqlite/index.js';

const env = readEnv();

const infra = createSqliteInfrastructure({
  productsDbPath: env.productsDbPath,
  transactionsDbPath: env.transactionsDbPath,
});

const fulfillmentService = new FulfillmentService(infra.catalogRepository);

const checkoutService = new CheckoutService(
  infra.catalogRepository,
  infra.checkoutRepository,
  infra.orderRepository,
  infra.inventoryRepository,
  infra.idempotencyRepository,
  infra.requestLogRepository,
  fulfillmentService,
);

const app = createApp(env, checkoutService);

app.listen(env.port, () => {
  // eslint-disable-next-line no-console
  console.log(`UCP Node.js server listening on http://localhost:${env.port}`);
});
