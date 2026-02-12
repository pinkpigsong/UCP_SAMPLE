/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import { randomUUID } from 'node:crypto';

import type { CatalogRepository } from '../repositories/catalog-repository.js';

export class FulfillmentService {
  constructor(private readonly catalogRepository: CatalogRepository) {}

  enrichFulfillment(
    currentFulfillment: Record<string, unknown> | undefined,
    lineItems: Array<Record<string, unknown>>,
  ): Record<string, unknown> | undefined {
    if (!currentFulfillment) {
      return undefined;
    }

    const methods = Array.isArray(currentFulfillment.methods)
      ? currentFulfillment.methods
      : [];

    const addresses = this.catalogRepository.listAddresses();
    const shippingRates = this.catalogRepository.listShippingRates();

    const mappedMethods = methods.map((methodRaw) => {
      const method = methodRaw as Record<string, unknown>;
      const type = (method.type as string | undefined) ?? 'shipping';

      const destinations = Array.isArray(method.destinations)
        ? method.destinations
        : addresses.map((address) => ({
            id: address.id,
            name: address.streetAddress,
            address_country: address.country,
            address: {
              address_country: address.country,
              street_address: address.streetAddress,
              address_locality: address.city,
              address_region: address.state,
              postal_code: address.postalCode,
            },
          }));

      const selectedDestinationId =
        (method.selected_destination_id as string | undefined) ??
        (destinations[0] as Record<string, unknown> | undefined)?.id?.toString();

      const selectedDestination = (destinations as Array<Record<string, unknown>>).find(
        (destination) => destination.id === selectedDestinationId,
      );

      const destinationCountry =
        (selectedDestination?.address_country as string | undefined) ?? 'default';

      const scopedRates = shippingRates.filter(
        (rate) => rate.countryCode === destinationCountry || rate.countryCode === 'default',
      );

      const options = scopedRates.map((rate) => ({
        id: rate.id,
        title: rate.title,
        description: rate.serviceLevel,
        subtotal: rate.price,
        tax: 0,
        total: rate.price,
      }));

      const groupsRaw = Array.isArray(method.groups) ? method.groups : [{}];

      const groups = groupsRaw.map((groupRaw) => {
        const group = groupRaw as Record<string, unknown>;
        const selectedOptionId =
          (group.selected_option_id as string | undefined) ??
          (options[0] as Record<string, unknown> | undefined)?.id?.toString();

        return {
          id: (group.id as string | undefined) ?? `group_${randomUUID()}`,
          line_item_ids: lineItems.map((line) => line.id),
          selected_option_id: selectedOptionId,
          options,
        };
      });

      return {
        id: (method.id as string | undefined) ?? `method_${randomUUID()}`,
        type,
        line_item_ids: lineItems.map((line) => line.id),
        selected_destination_id: selectedDestinationId,
        destinations,
        groups,
      };
    });

    return { methods: mappedMethods };
  }
}
