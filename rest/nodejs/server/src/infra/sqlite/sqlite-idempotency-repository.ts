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

import type {
  IdempotencyRecord,
  IdempotencyRepository,
} from '../../domain/repositories/idempotency-repository.js';

export class SqliteIdempotencyRepository implements IdempotencyRepository {
  constructor(private readonly transactionsDb: Database.Database) {}

  getByKey(key: string): IdempotencyRecord | undefined {
    const row = this.transactionsDb
      .prepare(
        'SELECT key, request_hash, response_status, response_body FROM idempotency_keys WHERE key = ?',
      )
      .get(key) as
      | {
          key: string;
          request_hash: string;
          response_status: number;
          response_body: string;
        }
      | undefined;

    if (!row) {
      return undefined;
    }

    return {
      key: row.key,
      requestHash: row.request_hash,
      responseStatus: row.response_status,
      responseBody: row.response_body,
    };
  }

  save(record: IdempotencyRecord): void {
    this.transactionsDb
      .prepare(
        `
          INSERT INTO idempotency_keys (key, request_hash, response_status, response_body)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            request_hash = excluded.request_hash,
            response_status = excluded.response_status,
            response_body = excluded.response_body
        `,
      )
      .run(record.key, record.requestHash, record.responseStatus, record.responseBody);
  }
}
