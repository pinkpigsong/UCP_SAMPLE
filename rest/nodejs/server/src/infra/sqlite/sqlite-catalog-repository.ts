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
  AddressRecord,
  CatalogProduct,
  CatalogRepository,
  DiscountDefinition,
  ShippingRateDefinition,
} from '../../domain/repositories/catalog-repository.js';

export class SqliteCatalogRepository implements CatalogRepository {
  constructor(
    private readonly productsDb: Database.Database,
    private readonly transactionsDb: Database.Database,
  ) {}

  getProductById(productId: string): CatalogProduct | undefined {
    const row = this.productsDb
      .prepare('SELECT id, title, price, image_url FROM products WHERE id = ?')
      .get(productId) as CatalogProduct | undefined;
    return row;
  }

  listDiscounts(): DiscountDefinition[] {
    return this.transactionsDb
      .prepare('SELECT code, type, value, description FROM discounts')
      .all() as DiscountDefinition[];
  }

  listShippingRates(): ShippingRateDefinition[] {
    const rows = this.transactionsDb
      .prepare('SELECT id, country_code, service_level, price, title FROM shipping_rates')
      .all() as Array<{
      id: string;
      country_code: string;
      service_level: string;
      price: number;
      title: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      countryCode: row.country_code,
      serviceLevel: row.service_level,
      price: row.price,
      title: row.title,
    }));
  }

  listAddresses(): AddressRecord[] {
    const rows = this.transactionsDb
      .prepare(
        'SELECT id, customer_id, street_address, city, state, postal_code, country FROM addresses',
      )
      .all() as Array<{
      id: string;
      customer_id: string;
      street_address: string;
      city: string;
      state: string;
      postal_code: string;
      country: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      streetAddress: row.street_address,
      city: row.city,
      state: row.state,
      postalCode: row.postal_code,
      country: row.country,
    }));
  }
}
