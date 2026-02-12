/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { z } from 'zod';

import type { CatalogRepository } from '../repositories/catalog-repository.js';
import type { CheckoutRepository } from '../repositories/checkout-repository.js';
import type { IdempotencyRepository } from '../repositories/idempotency-repository.js';
import type { InventoryRepository } from '../repositories/inventory-repository.js';
import type { OrderRepository } from '../repositories/order-repository.js';
import type { RequestLogRepository } from '../repositories/request-log-repository.js';
import { DomainError } from './domain-error.js';
import { FoodDevpigSchemaValidator } from './food-devpig-schema-validator.js';
import { FulfillmentService } from './fulfillment-service.js';

const require = createRequire(import.meta.url);
const sdk = require('@ucp-js/sdk') as typeof import('@ucp-js/sdk');
const {
  CheckoutResponseStatusSchema,
  ExtendedCheckoutCreateRequestSchema,
  ExtendedCheckoutUpdateRequestSchema,
  OrderSchema,
  PaymentDataSchema,
} = sdk;

const CompleteCheckoutRequestSchema = z
  .object({
    risk_signals: z.record(z.string(), z.unknown()).optional(),
  })
  .merge(PaymentDataSchema);

export interface ServiceContext {
  method: string;
  url: string;
  idempotencyKey?: string;
  ucpAgent?: string;
}

export interface ServiceResult {
  status: number;
  body: Record<string, unknown>;
}

export class CheckoutService {
  constructor(
    private readonly catalogRepository: CatalogRepository,
    private readonly checkoutRepository: CheckoutRepository,
    private readonly orderRepository: OrderRepository,
    private readonly inventoryRepository: InventoryRepository,
    private readonly idempotencyRepository: IdempotencyRepository,
    private readonly requestLogRepository: RequestLogRepository,
    private readonly fulfillmentService: FulfillmentService,
    private readonly foodDevpigSchemaValidator: FoodDevpigSchemaValidator = new FoodDevpigSchemaValidator(),
  ) {}

  async createCheckout(rawBody: unknown, context: ServiceContext): Promise<ServiceResult> {
    this.foodDevpigSchemaValidator.validateCheckoutRequest(rawBody);
    const request = ExtendedCheckoutCreateRequestSchema.parse(rawBody);
    const replay = this.readIdempotency(context.idempotencyKey, request);
    if (replay) {
      return replay;
    }

    const checkoutId = randomUUID();
    this.requestLogRepository.save({
      method: context.method,
      url: context.url,
      checkoutId,
      payload: request,
    });

    const { lineItems, subtotal } = this.buildLineItems(
      (request.line_items as unknown[]) ?? [],
    );

    const checkout: Record<string, unknown> = {
      ...request,
      id: checkoutId,
      status: CheckoutResponseStatusSchema.enum.incomplete,
      currency: request.currency ?? 'USD',
      line_items: lineItems,
      totals: [],
      links: [],
      ucp: (request as Record<string, unknown>).ucp ?? {
        version: '2026-01-11',
        capabilities: [
          {
            name: 'food.devpig.net.delivery',
            version: '2026-01-11',
            extends: 'dev.ucp.shopping.fulfillment',
            schema:
              'https://food.devpig.net/ucp/schemas/2026-01-11/capability.food_delivery.schema.json',
          },
        ],
      },
      fulfillment: this.fulfillmentService.enrichFulfillment(
        request.fulfillment as unknown as Record<string, unknown> | undefined,
        lineItems,
      ),
      platform: await this.extractPlatformConfig(context.ucpAgent),
    };

    this.recalculateTotals(checkout, subtotal);
    this.validateInventory(checkout);

    this.checkoutRepository.save(
      checkoutId,
      CheckoutResponseStatusSchema.enum.incomplete,
      checkout,
    );

    this.writeIdempotency(context.idempotencyKey, request, {
      status: 201,
      body: checkout,
    });

    return { status: 201, body: checkout };
  }

  async getCheckout(checkoutId: string, context: ServiceContext): Promise<ServiceResult> {
    this.requestLogRepository.save({
      method: context.method,
      url: context.url,
      checkoutId,
      payload: {},
    });

    const checkout = this.checkoutRepository.getById(checkoutId);
    if (!checkout) {
      throw new DomainError(404, 'checkout_not_found', 'Checkout session not found');
    }

    return { status: 200, body: checkout };
  }

  async updateCheckout(
    checkoutId: string,
    rawBody: unknown,
    context: ServiceContext,
  ): Promise<ServiceResult> {
    this.foodDevpigSchemaValidator.validateCheckoutRequest(rawBody);
    const request = ExtendedCheckoutUpdateRequestSchema.parse(rawBody);
    const replay = this.readIdempotency(context.idempotencyKey, request);
    if (replay) {
      return replay;
    }

    const existing = this.checkoutRepository.getById(checkoutId);
    if (!existing) {
      throw new DomainError(404, 'checkout_not_found', 'Checkout session not found');
    }

    this.guardCheckoutMutable(existing);

    this.requestLogRepository.save({
      method: context.method,
      url: context.url,
      checkoutId,
      payload: request,
    });

    const { lineItems, subtotal } = this.buildLineItems(
      (request.line_items as unknown[]) ?? [],
    );

    const updated: Record<string, unknown> = {
      ...existing,
      ...request,
      id: checkoutId,
      line_items: lineItems,
      fulfillment: this.fulfillmentService.enrichFulfillment(
        request.fulfillment as unknown as Record<string, unknown> | undefined,
        lineItems,
      ),
      platform: (await this.extractPlatformConfig(context.ucpAgent)) ?? existing.platform,
    };

    this.recalculateTotals(updated, subtotal);
    this.validateInventory(updated);

    const status = (existing.status as string) ?? CheckoutResponseStatusSchema.enum.incomplete;
    this.checkoutRepository.save(checkoutId, status, updated);

    this.writeIdempotency(context.idempotencyKey, request, {
      status: 200,
      body: updated,
    });

    return { status: 200, body: updated };
  }

  async completeCheckout(
    checkoutId: string,
    rawBody: unknown,
    context: ServiceContext,
  ): Promise<ServiceResult> {
    const request = CompleteCheckoutRequestSchema.parse(rawBody);
    const replay = this.readIdempotency(context.idempotencyKey, request);
    if (replay) {
      return replay;
    }

    const checkout = this.checkoutRepository.getById(checkoutId);
    if (!checkout) {
      throw new DomainError(404, 'checkout_not_found', 'Checkout session not found');
    }

    this.guardCheckoutMutable(checkout);

    this.requestLogRepository.save({
      method: context.method,
      url: context.url,
      checkoutId,
      payload: request,
    });

    this.validatePayment(request.payment_data as Record<string, unknown>);

    const reserved: Array<{ productId: string; quantity: number }> = [];
    const lineItems = (checkout.line_items as Array<Record<string, unknown>> | undefined) ?? [];

    try {
      for (const lineItem of lineItems) {
        const productId = String((lineItem.item as Record<string, unknown>).id);
        const quantity = Number(lineItem.quantity ?? 0);

        const ok = this.inventoryRepository.reserve(productId, quantity);
        if (!ok) {
          throw new DomainError(409, 'out_of_stock', `Item ${productId} is out of stock`);
        }

        reserved.push({ productId, quantity });
      }
    } catch (error) {
      for (const row of reserved) {
        this.inventoryRepository.release(row.productId, row.quantity);
      }
      throw error;
    }

    checkout.status = CheckoutResponseStatusSchema.enum.completed;

    const orderId = `ord_${randomUUID()}`;
    const order: Record<string, unknown> = {
      id: orderId,
      checkout_id: checkoutId,
      permalink_url: `http://localhost:8182/orders/${orderId}`,
      line_items: lineItems,
      totals: checkout.totals,
      fulfillment: {
        events: [],
        expectations: [],
      },
      ucp: checkout.ucp,
    };

    this.orderRepository.save(orderId, order);

    checkout.order_id = orderId;
    checkout.order_permalink_url = order.permalink_url;
    checkout.order = order;

    this.checkoutRepository.save(
      checkoutId,
      CheckoutResponseStatusSchema.enum.completed,
      checkout,
    );

    await this.notifyWebhook(checkout, 'order_placed', order);

    this.writeIdempotency(context.idempotencyKey, request, {
      status: 200,
      body: checkout,
    });

    return { status: 200, body: checkout };
  }

  async cancelCheckout(checkoutId: string, context: ServiceContext): Promise<ServiceResult> {
    const replay = this.readIdempotency(context.idempotencyKey, {});
    if (replay) {
      return replay;
    }

    const checkout = this.checkoutRepository.getById(checkoutId);
    if (!checkout) {
      throw new DomainError(404, 'checkout_not_found', 'Checkout session not found');
    }

    this.guardCheckoutMutable(checkout, 'cancel');

    this.requestLogRepository.save({
      method: context.method,
      url: context.url,
      checkoutId,
      payload: {},
    });

    checkout.status = CheckoutResponseStatusSchema.enum.canceled;
    this.checkoutRepository.save(
      checkoutId,
      CheckoutResponseStatusSchema.enum.canceled,
      checkout,
    );

    this.writeIdempotency(context.idempotencyKey, {}, { status: 200, body: checkout });

    return { status: 200, body: checkout };
  }

  async shipOrder(orderId: string): Promise<ServiceResult> {
    const order = this.orderRepository.getById(orderId);
    if (!order) {
      throw new DomainError(404, 'order_not_found', 'Order not found');
    }

    const fulfillment =
      (order.fulfillment as Record<string, unknown> | undefined) ??
      ({ events: [] } as Record<string, unknown>);

    const events = (fulfillment.events as Array<Record<string, unknown>> | undefined) ?? [];
    events.push({
      id: `evt_${randomUUID()}`,
      type: 'shipped',
      occurred_at: new Date().toISOString(),
      line_items: [],
    });

    fulfillment.events = events;
    order.fulfillment = fulfillment;

    this.orderRepository.save(orderId, order);

    const checkoutId = String(order.checkout_id ?? '');
    const checkout = this.checkoutRepository.getById(checkoutId);
    if (checkout) {
      await this.notifyWebhook(checkout, 'order_shipped', order);
    }

    return { status: 200, body: { status: 'shipped' } };
  }

  async getOrder(orderId: string, context: ServiceContext): Promise<ServiceResult> {
    this.requestLogRepository.save({
      method: context.method,
      url: context.url,
      payload: {},
    });

    const order = this.orderRepository.getById(orderId);
    if (!order) {
      throw new DomainError(404, 'order_not_found', 'Order not found');
    }

    return { status: 200, body: order };
  }

  async updateOrder(
    orderId: string,
    rawBody: unknown,
    context: ServiceContext,
  ): Promise<ServiceResult> {
    this.foodDevpigSchemaValidator.validateOrderUpdateRequest(rawBody);
    const parsed = OrderSchema.parse(rawBody);

    this.requestLogRepository.save({
      method: context.method,
      url: context.url,
      payload: parsed,
    });

    const existing = this.orderRepository.getById(orderId);
    if (!existing) {
      throw new DomainError(404, 'order_not_found', 'Order not found');
    }

    const updated = {
      ...parsed,
      id: orderId,
    } as Record<string, unknown>;

    this.orderRepository.save(orderId, updated);
    return { status: 200, body: updated };
  }

  private buildLineItems(lines: unknown[]): {
    lineItems: Array<Record<string, unknown>>;
    subtotal: number;
  } {
    if (!Array.isArray(lines) || lines.length === 0) {
      throw new DomainError(400, 'invalid_line_items', 'line_items must not be empty');
    }

    let subtotal = 0;

    const lineItems = lines.map((lineRaw, index) => {
      const line = lineRaw as Record<string, unknown>;
      const item = (line.item as Record<string, unknown> | undefined) ?? {};
      const productId = String(item.id ?? '');
      const quantity = Number(line.quantity ?? 0);

      if (!productId) {
        throw new DomainError(400, 'invalid_line_item', `Line item ${index} missing product id`);
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new DomainError(400, 'invalid_line_item', `Line item ${index} has invalid quantity`);
      }

      const product = this.catalogRepository.getProductById(productId);
      if (!product) {
        throw new DomainError(400, 'product_not_found', `Product ${productId} not found`);
      }

      const lineTotal = product.price * quantity;
      subtotal += lineTotal;

      return {
        id: (line.id as string | undefined) ?? `line_${index + 1}`,
        quantity,
        item: {
          id: product.id,
          title: product.title,
          price: product.price,
          image_url: product.image_url,
        },
        totals: [
          { type: 'subtotal', amount: lineTotal },
          { type: 'total', amount: lineTotal },
        ],
      };
    });

    return { lineItems, subtotal };
  }

  private recalculateTotals(checkout: Record<string, unknown>, subtotal: number): void {
    const totals: Array<Record<string, unknown>> = [{ type: 'subtotal', amount: subtotal }];

    const discounts = this.applyDiscounts(checkout, subtotal);
    if (discounts.discountAmount > 0) {
      totals.push({ type: 'discount', amount: -discounts.discountAmount });
    }

    const fulfillmentAmount = this.extractSelectedFulfillmentAmount(checkout);
    if (fulfillmentAmount > 0) {
      totals.push({ type: 'fulfillment', amount: fulfillmentAmount });
    }

    totals.push({ type: 'total', amount: subtotal - discounts.discountAmount + fulfillmentAmount });

    checkout.totals = totals;
  }

  private applyDiscounts(
    checkout: Record<string, unknown>,
    subtotal: number,
  ): { discountAmount: number } {
    const discountRequest =
      (checkout.discounts as Record<string, unknown> | undefined) ?? ({} as Record<string, unknown>);

    const codes = Array.isArray(discountRequest.codes)
      ? discountRequest.codes.map((code) => String(code))
      : [];

    if (codes.length === 0) {
      return { discountAmount: 0 };
    }

    const discountMap = new Map(
      this.catalogRepository
        .listDiscounts()
        .map((discount) => [discount.code.toUpperCase(), discount]),
    );

    let discountAmount = 0;
    const applied: Array<Record<string, unknown>> = [];

    for (const code of codes) {
      const found = discountMap.get(code.toUpperCase());
      if (!found) {
        continue;
      }

      let amount = 0;
      if (found.type === 'percentage') {
        amount = Math.floor((subtotal * found.value) / 100);
      } else if (found.type === 'fixed_amount') {
        amount = found.value;
      }

      discountAmount += amount;
      applied.push({
        code: found.code,
        type: found.type,
        amount,
      });
    }

    checkout.discounts = {
      ...discountRequest,
      applied,
    };

    return { discountAmount };
  }

  private extractSelectedFulfillmentAmount(checkout: Record<string, unknown>): number {
    const fulfillment = checkout.fulfillment as Record<string, unknown> | undefined;
    const methods = (fulfillment?.methods as Array<Record<string, unknown>> | undefined) ?? [];

    let total = 0;

    for (const method of methods) {
      const groups = (method.groups as Array<Record<string, unknown>> | undefined) ?? [];

      for (const group of groups) {
        const selectedOptionId = group.selected_option_id as string | undefined;
        if (!selectedOptionId) {
          continue;
        }

        const options = (group.options as Array<Record<string, unknown>> | undefined) ?? [];
        const selected = options.find((option) => option.id === selectedOptionId);
        if (!selected) {
          continue;
        }

        total += Number(selected.total ?? 0);
      }
    }

    return total;
  }

  private validatePayment(paymentData: Record<string, unknown>): void {
    const handlerId = String(paymentData.handler_id ?? '');
    const credential = (paymentData.credential as Record<string, unknown> | undefined) ?? {};
    const token = String(credential.token ?? '');

    if (!handlerId) {
      throw new DomainError(400, 'missing_payment_handler', 'Missing payment handler');
    }

    if (handlerId === 'mock_payment_handler') {
      if (token === 'fail_token') {
        throw new DomainError(402, 'payment_failed', 'Payment Failed: Insufficient Funds (Mock)');
      }

      if (token === 'fraud_token') {
        throw new DomainError(403, 'payment_blocked', 'Payment Failed: Fraud Detected (Mock)');
      }
    }
  }

  private validateInventory(checkout: Record<string, unknown>): void {
    const lineItems = (checkout.line_items as Array<Record<string, unknown>> | undefined) ?? [];

    for (const lineItem of lineItems) {
      const item = lineItem.item as Record<string, unknown>;
      const productId = String(item.id ?? '');
      const requested = Number(lineItem.quantity ?? 0);
      const available = this.inventoryRepository.getQuantity(productId);

      if (available === undefined || available < requested) {
        throw new DomainError(400, 'insufficient_stock', `Insufficient stock for item ${productId}`);
      }
    }
  }

  private guardCheckoutMutable(
    checkout: Record<string, unknown>,
    action: 'update' | 'cancel' = 'update',
  ): void {
    const status = String(checkout.status ?? '');
    if (
      status === CheckoutResponseStatusSchema.enum.completed ||
      status === CheckoutResponseStatusSchema.enum.canceled
    ) {
      const verb = action === 'cancel' ? 'cancel' : 'update';
      throw new DomainError(409, 'checkout_not_mutable', `Cannot ${verb} a ${status} checkout session`);
    }
  }

  private readIdempotency(idempotencyKey: string | undefined, payload: unknown): ServiceResult | undefined {
    if (!idempotencyKey) {
      return undefined;
    }

    const requestHash = this.hash(payload);
    const existing = this.idempotencyRepository.getByKey(idempotencyKey);

    if (!existing) {
      return undefined;
    }

    if (existing.requestHash !== requestHash) {
      throw new DomainError(
        409,
        'idempotency_hash_mismatch',
        'Idempotency key reused with different parameters',
      );
    }

    return {
      status: existing.responseStatus,
      body: JSON.parse(existing.responseBody) as Record<string, unknown>,
    };
  }

  private writeIdempotency(
    idempotencyKey: string | undefined,
    payload: unknown,
    result: ServiceResult,
  ): void {
    if (!idempotencyKey) {
      return;
    }

    this.idempotencyRepository.save({
      key: idempotencyKey,
      requestHash: this.hash(payload),
      responseStatus: result.status,
      responseBody: JSON.stringify(result.body),
    });
  }

  private hash(payload: unknown): string {
    const normalize = (input: unknown): unknown => {
      if (Array.isArray(input)) {
        return input.map((value) => normalize(value));
      }

      if (input && typeof input === 'object') {
        const record = input as Record<string, unknown>;
        const normalized: Record<string, unknown> = {};
        for (const key of Object.keys(record).sort()) {
          normalized[key] = normalize(record[key]);
        }
        return normalized;
      }

      return input;
    };

    return createHash('sha256').update(JSON.stringify(normalize(payload))).digest('hex');
  }

  private async extractPlatformConfig(
    ucpAgentHeader: string | undefined,
  ): Promise<Record<string, unknown> | undefined> {
    if (!ucpAgentHeader) {
      return undefined;
    }

    const match = ucpAgentHeader.match(/profile="([^"]+)"/);
    if (!match) {
      return undefined;
    }

    const uri = match[1];
    if (!uri) {
      return undefined;
    }

    try {
      let profile: Record<string, unknown> | undefined;

      if (uri.startsWith('data:')) {
        const payload = uri.split(',')[1];
        if (payload) {
          const json = Buffer.from(payload, 'base64').toString('utf-8');
          profile = JSON.parse(json) as Record<string, unknown>;
        }
      } else if (uri.startsWith('http://') || uri.startsWith('https://')) {
        const response = await fetch(uri);
        if (response.ok) {
          profile = (await response.json()) as Record<string, unknown>;
        }
      }

      const ucp = profile?.ucp as Record<string, unknown> | undefined;
      const capabilities = (ucp?.capabilities as Array<Record<string, unknown>> | undefined) ?? [];

      for (const capability of capabilities) {
        const config = capability.config as Record<string, unknown> | undefined;
        if (config?.webhook_url) {
          return { webhook_url: String(config.webhook_url) };
        }
      }
    } catch {
      return undefined;
    }

    return undefined;
  }

  private async notifyWebhook(
    checkout: Record<string, unknown>,
    eventType: string,
    order: Record<string, unknown>,
  ): Promise<void> {
    const platform = checkout.platform as Record<string, unknown> | undefined;
    const webhookUrl = platform?.webhook_url;

    if (!webhookUrl || typeof webhookUrl !== 'string') {
      return;
    }

    try {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          event_type: eventType,
          checkout_id: checkout.id,
          order,
        }),
      });
    } catch {
      // Best effort by design for scaffold stage.
    }
  }
}
