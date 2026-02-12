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

import type { CheckoutRepository } from '../../domain/repositories/checkout-repository.js';

export class SqliteCheckoutRepository implements CheckoutRepository {
  constructor(private readonly transactionsDb: Database.Database) {}

  getById(checkoutId: string): Record<string, unknown> | undefined {
    const row = this.transactionsDb
      .prepare('SELECT data FROM checkouts WHERE id = ?')
      .get(checkoutId) as { data: string } | undefined;

    if (!row) {
      return undefined;
    }

    return JSON.parse(row.data) as Record<string, unknown>;
  }

  save(checkoutId: string, status: string, checkout: Record<string, unknown>): void {
    const data = JSON.stringify(checkout);
    this.transactionsDb
      .prepare(
        `
          INSERT INTO checkouts (id, status, data)
          VALUES (?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET status = excluded.status, data = excluded.data
        `,
      )
      .run(checkoutId, status, data);
  }
}
