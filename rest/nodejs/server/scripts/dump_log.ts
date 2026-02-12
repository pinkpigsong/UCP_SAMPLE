/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import { readEnv } from '../src/config/env.js';
import { initSqlite } from '../src/infra/sqlite/db.js';

const env = readEnv();
const db = initSqlite({
  productsDbPath: env.productsDbPath,
  transactionsDbPath: env.transactionsDbPath,
});

const rows = db.transactionsDb
  .prepare('SELECT id, method, url, checkout_id, payload, timestamp FROM request_logs ORDER BY id')
  .all();

// eslint-disable-next-line no-console
console.log(JSON.stringify(rows, null, 2));
