/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { readEnv } from '../src/config/env.js';
import { initSqlite } from '../src/infra/sqlite/db.js';
import { readCsv } from './lib/csv.js';

function parseArg(name: string, fallback: string): string {
  const hit = process.argv.find((arg) => arg.startsWith(`--${name}=`));
  if (!hit) {
    return fallback;
  }
  return hit.slice(name.length + 3);
}

const env = readEnv();
const scriptDir = dirname(fileURLToPath(import.meta.url));
const dataDir = parseArg(
  'data_dir',
  resolve(scriptDir, '../../test_data/flower_shop'),
);
const productsDbPath = parseArg('products_db_path', env.productsDbPath);
const transactionsDbPath = parseArg('transactions_db_path', env.transactionsDbPath);

const db = initSqlite({ productsDbPath, transactionsDbPath });

const products = readCsv(resolve(dataDir, 'products.csv'));
const inventory = readCsv(resolve(dataDir, 'inventory.csv'));
const discounts = readCsv(resolve(dataDir, 'discounts.csv'));
const shippingRates = readCsv(resolve(dataDir, 'shipping_rates.csv'));
const customers = readCsv(resolve(dataDir, 'customers.csv'));
const addresses = readCsv(resolve(dataDir, 'addresses.csv'));
const paymentInstruments = readCsv(resolve(dataDir, 'payment_instruments.csv'));
const promotions = readCsv(resolve(dataDir, 'promotions.csv'));

const tx = db.transactionsDb.transaction(() => {
  db.productsDb.exec('DELETE FROM products');
  db.transactionsDb.exec('DELETE FROM inventory');
  db.transactionsDb.exec('DELETE FROM discounts');
  db.transactionsDb.exec('DELETE FROM shipping_rates');
  db.transactionsDb.exec('DELETE FROM customers');
  db.transactionsDb.exec('DELETE FROM addresses');
  db.transactionsDb.exec('DELETE FROM payment_instruments');
  db.transactionsDb.exec('DELETE FROM promotions');

  const insertProduct = db.productsDb.prepare(
    'INSERT INTO products (id, title, price, image_url) VALUES (?, ?, ?, ?)',
  );
  for (const row of products) {
    insertProduct.run(row.id, row.title, Number(row.price), row.image_url || null);
  }

  const insertInventory = db.transactionsDb.prepare(
    'INSERT INTO inventory (product_id, quantity) VALUES (?, ?)',
  );
  for (const row of inventory) {
    insertInventory.run(row.product_id, Number(row.quantity));
  }

  const insertDiscount = db.transactionsDb.prepare(
    'INSERT INTO discounts (code, type, value, description) VALUES (?, ?, ?, ?)',
  );
  for (const row of discounts) {
    insertDiscount.run(row.code, row.type, Number(row.value), row.description || null);
  }

  const insertShippingRate = db.transactionsDb.prepare(
    'INSERT INTO shipping_rates (id, country_code, service_level, price, title) VALUES (?, ?, ?, ?, ?)',
  );
  for (const row of shippingRates) {
    insertShippingRate.run(
      row.id,
      row.country_code,
      row.service_level,
      Number(row.price),
      row.title,
    );
  }

  const insertCustomer = db.transactionsDb.prepare(
    'INSERT INTO customers (id, name, email) VALUES (?, ?, ?)',
  );
  for (const row of customers) {
    insertCustomer.run(row.id, row.name, row.email);
  }

  const insertAddress = db.transactionsDb.prepare(
    `INSERT INTO addresses (id, customer_id, street_address, city, state, postal_code, country)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const row of addresses) {
    insertAddress.run(
      row.id,
      row.customer_id,
      row.street_address,
      row.city,
      row.state,
      row.postal_code,
      row.country,
    );
  }

  const insertInstrument = db.transactionsDb.prepare(
    `INSERT INTO payment_instruments (id, type, brand, last_digits, token, handler_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const row of paymentInstruments) {
    insertInstrument.run(
      row.id,
      row.type,
      row.brand || null,
      row.last_digits || null,
      row.token || null,
      row.handler_id,
    );
  }

  const insertPromotion = db.transactionsDb.prepare(
    `INSERT INTO promotions (id, type, min_subtotal, eligible_item_ids, description)
     VALUES (?, ?, ?, ?, ?)`,
  );
  for (const row of promotions) {
    insertPromotion.run(
      row.id,
      row.type,
      row.min_subtotal ? Number(row.min_subtotal) : null,
      row.eligible_item_ids || null,
      row.description || null,
    );
  }
});

tx();

// eslint-disable-next-line no-console
console.log(`Imported flower_shop CSV data from ${dataDir}`);
console.log(`Products DB: ${productsDbPath}`);
console.log(`Transactions DB: ${transactionsDbPath}`);
