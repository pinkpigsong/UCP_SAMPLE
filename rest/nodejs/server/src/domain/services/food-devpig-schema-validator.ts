/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ErrorObject, ValidateFunction } from 'ajv';

import { DomainError } from './domain-error.js';

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020').default as typeof import('ajv/dist/2020.js').default;
const addFormats = require('ajv-formats').default as typeof import('ajv-formats').default;

const FOOD_CAPABILITY_NAME = 'food.devpig.net.delivery';

const FOOD_EVENT_TYPES = new Set<string>([
  'order_accepted',
  'order_rejected',
  'cooking_started',
  'ready_for_pickup',
  'courier_assigned',
  'courier_arrived_store',
  'picked_up',
  'out_for_delivery',
  'arriving',
  'delivered',
  'delivery_failed',
  'canceled',
]);

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

export class FoodDevpigSchemaValidator {
  private readonly checkoutExtensionValidator: ValidateFunction;
  private readonly fulfillmentExtensionValidator: ValidateFunction;
  private readonly orderEventValidator: ValidateFunction;
  private readonly capabilityValidator: ValidateFunction;

  constructor() {
    const ajv = new Ajv2020({
      allErrors: true,
      strict: false,
    });
    addFormats(ajv);

    const capabilitySchema = this.readSchema('capability.food_delivery.schema.json');
    const checkoutExtensionSchema = this.readSchema(
      'checkout.extensions.food_devpig_net.schema.json',
    );
    const fulfillmentExtensionSchema = this.readSchema(
      'fulfillment.extensions.food_devpig_net.schema.json',
    );
    const orderEventSchema = this.readSchema('order.event.food_devpig_net.schema.json');

    this.capabilityValidator = ajv.compile(capabilitySchema);
    this.checkoutExtensionValidator = ajv.compile(checkoutExtensionSchema);
    this.fulfillmentExtensionValidator = ajv.compile(fulfillmentExtensionSchema);
    this.orderEventValidator = ajv.compile(orderEventSchema);
  }

  validateCheckoutRequest(rawPayload: unknown): void {
    this.assertValid(
      this.checkoutExtensionValidator,
      rawPayload,
      'invalid_food_devpig_checkout_extension',
      'food_devpig_net checkout extension validation failed',
    );

    const payload = asRecord(rawPayload);
    if (!payload) {
      return;
    }

    const fulfillment = asRecord(payload.fulfillment);
    if (fulfillment) {
      this.assertValid(
        this.fulfillmentExtensionValidator,
        fulfillment,
        'invalid_food_devpig_fulfillment_extension',
        'food_devpig_net fulfillment extension validation failed',
      );
    }

    const ucp = asRecord(payload.ucp);
    const capabilities = Array.isArray(ucp?.capabilities) ? ucp.capabilities : [];

    for (const rawCapability of capabilities) {
      const capability = asRecord(rawCapability);
      if (!capability) {
        continue;
      }

      if (capability.name === FOOD_CAPABILITY_NAME) {
        this.assertValid(
          this.capabilityValidator,
          capability,
          'invalid_food_devpig_capability',
          'food.devpig.net delivery capability validation failed',
        );
      }
    }
  }

  validateOrderUpdateRequest(rawPayload: unknown): void {
    const payload = asRecord(rawPayload);
    const fulfillment = asRecord(payload?.fulfillment);
    const events = Array.isArray(fulfillment?.events) ? fulfillment.events : [];

    for (const rawEvent of events) {
      const event = asRecord(rawEvent);
      if (!event) {
        continue;
      }

      const eventType = typeof event.type === 'string' ? event.type : '';
      const hasExtension = event.food_devpig_net !== undefined;
      if (!hasExtension && !FOOD_EVENT_TYPES.has(eventType)) {
        continue;
      }

      this.assertValid(
        this.orderEventValidator,
        event,
        'invalid_food_devpig_order_event',
        'food_devpig_net order event validation failed',
      );
    }
  }

  private assertValid(
    validator: ValidateFunction,
    payload: unknown,
    code: string,
    message: string,
  ): void {
    if (validator(payload)) {
      return;
    }

    const reason = this.formatErrors(validator.errors);
    throw new DomainError(422, code, `${message}: ${reason}`);
  }

  private formatErrors(errors: ErrorObject[] | null | undefined): string {
    if (!errors || errors.length === 0) {
      return 'unknown validation error';
    }

    return errors
      .slice(0, 5)
      .map((error) => {
        const path = error.instancePath || '/';
        return `${path} ${error.message ?? 'invalid'}`.trim();
      })
      .join('; ');
  }

  private readSchema(fileName: string): Record<string, unknown> {
    const candidates = this.schemaPathCandidates(fileName);
    for (const candidate of candidates) {
      if (!existsSync(candidate)) {
        continue;
      }

      const json = readFileSync(candidate, 'utf-8');
      return JSON.parse(json) as Record<string, unknown>;
    }

    throw new Error(`food.devpig schema file not found: ${fileName}`);
  }

  private schemaPathCandidates(fileName: string): string[] {
    const fromCwd = resolve(
      process.cwd(),
      '..',
      'schemas',
      'food.devpig.net',
      '2026-01-11',
      fileName,
    );

    const currentDir = dirname(fileURLToPath(import.meta.url));
    const fromSource = resolve(
      currentDir,
      '..',
      '..',
      '..',
      '..',
      'schemas',
      'food.devpig.net',
      '2026-01-11',
      fileName,
    );
    const fromDist = resolve(
      currentDir,
      '..',
      '..',
      '..',
      '..',
      '..',
      'schemas',
      'food.devpig.net',
      '2026-01-11',
      fileName,
    );

    return [fromCwd, fromSource, fromDist];
  }
}
