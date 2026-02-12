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

import type { InventoryRepository } from '../../domain/repositories/inventory-repository.js';

export class SqliteInventoryRepository implements InventoryRepository {
  constructor(private readonly transactionsDb: Database.Database) {}

  getQuantity(productId: string): number | undefined {
    const row = this.transactionsDb
      .prepare('SELECT quantity FROM inventory WHERE product_id = ?')
      .get(productId) as { quantity: number } | undefined;

    return row?.quantity;
  }

  reserve(productId: string, quantity: number): boolean {
    const result = this.transactionsDb
      .prepare(
        'UPDATE inventory SET quantity = quantity - ? WHERE product_id = ? AND quantity >= ?',
      )
      .run(quantity, productId, quantity);

    return result.changes > 0;
  }

  release(productId: string, quantity: number): void {
    this.transactionsDb
      .prepare('UPDATE inventory SET quantity = quantity + ? WHERE product_id = ?')
      .run(quantity, productId);
  }
}
