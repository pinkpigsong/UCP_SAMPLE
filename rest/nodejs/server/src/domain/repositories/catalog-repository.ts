/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

export interface CatalogProduct {
  id: string;
  title: string;
  price: number;
  image_url?: string;
}

export interface DiscountDefinition {
  code: string;
  type: 'percentage' | 'fixed_amount';
  value: number;
  description?: string;
}

export interface ShippingRateDefinition {
  id: string;
  countryCode: string;
  serviceLevel: string;
  price: number;
  title: string;
}

export interface AddressRecord {
  id: string;
  customerId: string;
  streetAddress: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface CatalogRepository {
  getProductById(productId: string): CatalogProduct | undefined;
  listDiscounts(): DiscountDefinition[];
  listShippingRates(): ShippingRateDefinition[];
  listAddresses(): AddressRecord[];
}
