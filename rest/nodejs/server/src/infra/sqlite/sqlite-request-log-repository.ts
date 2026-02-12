/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import type Database from 'better-sqlite3';

import type { RequestLogRepository } from '../../domain/repositories/request-log-repository.js';

export class SqliteRequestLogRepository implements RequestLogRepository {
  constructor(private readonly transactionsDb: Database.Database) {}

  save(log: { method: string; url: string; checkoutId?: string; payload: unknown }): void {
    this.transactionsDb
      .prepare(
        'INSERT INTO request_logs (method, url, checkout_id, payload) VALUES (?, ?, ?, ?)',
      )
      .run(log.method, log.url, log.checkoutId ?? null, JSON.stringify(log.payload));
  }
}
