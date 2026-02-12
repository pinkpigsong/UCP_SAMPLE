/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import Database from 'better-sqlite3';

export interface SqliteHandles {
  productsDb: Database.Database;
  transactionsDb: Database.Database;
}

export interface SqliteConfig {
  productsDbPath: string;
  transactionsDbPath: string;
}

export function initSqlite(config: SqliteConfig): SqliteHandles {
  mkdirSync(dirname(config.productsDbPath), { recursive: true });
  mkdirSync(dirname(config.transactionsDbPath), { recursive: true });

  const productsDb = new Database(config.productsDbPath);
  const transactionsDb = new Database(config.transactionsDbPath);

  productsDb.pragma('journal_mode = WAL');
  transactionsDb.pragma('journal_mode = WAL');

  productsDb.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      price INTEGER NOT NULL,
      image_url TEXT
    )
  `);

  transactionsDb.exec(`
    CREATE TABLE IF NOT EXISTS inventory (
      product_id TEXT PRIMARY KEY,
      quantity INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS discounts (
      code TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      value INTEGER NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS shipping_rates (
      id TEXT PRIMARY KEY,
      country_code TEXT NOT NULL,
      service_level TEXT NOT NULL,
      price INTEGER NOT NULL,
      title TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      street_address TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      country TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_instruments (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      brand TEXT,
      last_digits TEXT,
      token TEXT,
      handler_id TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promotions (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      min_subtotal INTEGER,
      eligible_item_ids TEXT,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS checkouts (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS request_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      method TEXT NOT NULL,
      url TEXT NOT NULL,
      checkout_id TEXT,
      payload TEXT NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      request_hash TEXT NOT NULL,
      response_status INTEGER NOT NULL,
      response_body TEXT NOT NULL
    );
  `);

  return { productsDb, transactionsDb };
}
