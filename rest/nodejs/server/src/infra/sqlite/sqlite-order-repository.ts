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

import type { OrderRepository } from '../../domain/repositories/order-repository.js';

export class SqliteOrderRepository implements OrderRepository {
  constructor(private readonly transactionsDb: Database.Database) {}

  getById(orderId: string): Record<string, unknown> | undefined {
    const row = this.transactionsDb
      .prepare('SELECT data FROM orders WHERE id = ?')
      .get(orderId) as { data: string } | undefined;

    if (!row) {
      return undefined;
    }

    return JSON.parse(row.data) as Record<string, unknown>;
  }

  save(orderId: string, order: Record<string, unknown>): void {
    this.transactionsDb
      .prepare(
        `
          INSERT INTO orders (id, data)
          VALUES (?, ?)
          ON CONFLICT(id) DO UPDATE SET data = excluded.data
        `,
      )
      .run(orderId, JSON.stringify(order));
  }
}
