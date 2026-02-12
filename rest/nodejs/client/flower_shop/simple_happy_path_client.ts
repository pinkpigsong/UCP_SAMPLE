/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import { appendFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sdk = require('@ucp-js/sdk') as typeof import('@ucp-js/sdk');
const {
  ExtendedCheckoutCreateRequestSchema,
  ExtendedCheckoutUpdateRequestSchema,
  PaymentDataSchema,
} = sdk;

interface CliOptions {
  serverUrl: string;
  exportPath?: string;
}

function normalizePayment(payment: unknown): Record<string, unknown> {
  const base = ((payment as Record<string, unknown> | undefined) ?? {}) as Record<
    string,
    unknown
  >;

  const normalized: Record<string, unknown> = {
    ...base,
  };

  if (normalized.selected_instrument_id == null) {
    delete normalized.selected_instrument_id;
  }

  return normalized;
}

function parseCli(argv: string[]): CliOptions {
  const options: CliOptions = {
    serverUrl: 'http://localhost:8182',
  };

  for (const arg of argv.slice(2)) {
    if (arg.startsWith('--server_url=')) {
      options.serverUrl = arg.slice('--server_url='.length);
    }
    if (arg.startsWith('--export_requests_to=')) {
      options.exportPath = arg.slice('--export_requests_to='.length);
    }
  }

  return options;
}

function headers(): Record<string, string> {
  return {
    'UCP-Agent': 'profile="https://agent.example/profile"',
    'request-signature': 'test-signature',
    'request-id': randomUUID(),
    'Idempotency-Key': randomUUID(),
  };
}

function logFileInit(filePath: string, serverUrl: string): void {
  writeFileSync(
    filePath,
    [
      '# UCP Happy Path Interaction Log (Node.js)',
      '',
      '```bash',
      `export SERVER_URL=${serverUrl}`,
      '```',
      '',
    ].join('\n'),
    'utf-8',
  );
}

function logInteraction(
  filePath: string,
  title: string,
  method: string,
  url: string,
  requestHeaders: Record<string, string>,
  requestBody: unknown,
  responseStatus: number,
  responseBody: unknown,
): void {
  const content = [
    `## ${title}`,
    '',
    '### Request',
    '',
    '```json',
    JSON.stringify(
      {
        method,
        url,
        headers: requestHeaders,
        body: requestBody,
      },
      null,
      2,
    ),
    '```',
    '',
    '### Response',
    '',
    '```json',
    JSON.stringify(
      {
        status: responseStatus,
        body: responseBody,
      },
      null,
      2,
    ),
    '```',
    '',
  ].join('\n');

  appendFileSync(filePath, content, 'utf-8');
}

async function jsonRequest(
  method: string,
  url: string,
  requestHeaders: Record<string, string>,
  body?: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(url, {
    method,
    headers: {
      ...requestHeaders,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const parsed = (await response.json()) as Record<string, unknown>;
  return { status: response.status, body: parsed };
}

async function main(): Promise<void> {
  const options = parseCli(process.argv);
  if (options.exportPath) {
    logFileInit(options.exportPath, options.serverUrl);
  }

  // Step 0: Discovery
  const discovery = await jsonRequest(
    'GET',
    `${options.serverUrl}/.well-known/ucp`,
    {},
  );
  if (options.exportPath) {
    logInteraction(
      options.exportPath,
      'Step 0: Discovery',
      'GET',
      `${options.serverUrl}/.well-known/ucp`,
      {},
      null,
      discovery.status,
      discovery.body,
    );
  }
  if (discovery.status !== 200) {
    throw new Error(`Discovery failed: ${JSON.stringify(discovery.body)}`);
  }

  const handlers =
    ((discovery.body.payment as Record<string, unknown> | undefined)?.handlers as
      | Array<Record<string, unknown>>
      | undefined) ?? [];

  // Step 1: Create checkout
  const createPayload = ExtendedCheckoutCreateRequestSchema.parse({
    currency: 'USD',
    line_items: [
      {
        quantity: 1,
        item: {
          id: 'bouquet_roses',
          title: 'Red Rose',
        },
      },
    ],
    payment: {
      handlers,
      instruments: [],
    },
    buyer: {
      full_name: 'John Doe',
      email: 'john.doe@example.com',
    },
  });

  const createResult = await jsonRequest(
    'POST',
    `${options.serverUrl}/checkout-sessions`,
    headers(),
    createPayload,
  );
  if (options.exportPath) {
    logInteraction(
      options.exportPath,
      'Step 1: Create Checkout Session',
      'POST',
      `${options.serverUrl}/checkout-sessions`,
      headers(),
      createPayload,
      createResult.status,
      createResult.body,
    );
  }
  if (![200, 201].includes(createResult.status)) {
    throw new Error(`Create checkout failed: ${JSON.stringify(createResult.body)}`);
  }

  const checkoutId = String(createResult.body.id);

  // Step 2: Add second item
  const line1 = ((createResult.body.line_items as Array<Record<string, unknown>>)[0] ?? {}) as Record<
    string,
    unknown
  >;
  const updatePayload = ExtendedCheckoutUpdateRequestSchema.parse({
    id: checkoutId,
    currency: 'USD',
    payment: normalizePayment(createResult.body.payment),
    line_items: [
      {
        id: line1.id,
        quantity: 1,
        item: {
          id: 'bouquet_roses',
          title: 'Red Rose',
        },
      },
      {
        quantity: 2,
        item: {
          id: 'pot_ceramic',
          title: 'Ceramic Pot',
        },
      },
    ],
  });

  const updateResult = await jsonRequest(
    'PUT',
    `${options.serverUrl}/checkout-sessions/${checkoutId}`,
    headers(),
    updatePayload,
  );
  if (options.exportPath) {
    logInteraction(
      options.exportPath,
      'Step 2: Add Items',
      'PUT',
      `${options.serverUrl}/checkout-sessions/${checkoutId}`,
      headers(),
      updatePayload,
      updateResult.status,
      updateResult.body,
    );
  }
  if (updateResult.status !== 200) {
    throw new Error(`Update checkout failed: ${JSON.stringify(updateResult.body)}`);
  }

  // Step 3: Apply discount
  const discountPayload = ExtendedCheckoutUpdateRequestSchema.parse({
    ...updatePayload,
    discounts: {
      codes: ['10OFF'],
    },
  });

  const discountResult = await jsonRequest(
    'PUT',
    `${options.serverUrl}/checkout-sessions/${checkoutId}`,
    headers(),
    discountPayload,
  );
  if (options.exportPath) {
    logInteraction(
      options.exportPath,
      'Step 3: Apply Discount',
      'PUT',
      `${options.serverUrl}/checkout-sessions/${checkoutId}`,
      headers(),
      discountPayload,
      discountResult.status,
      discountResult.body,
    );
  }
  if (discountResult.status !== 200) {
    throw new Error(`Discount update failed: ${JSON.stringify(discountResult.body)}`);
  }

  // Step 4: Trigger fulfillment generation
  const fulfillmentTrigger = ExtendedCheckoutUpdateRequestSchema.parse({
    ...discountPayload,
    fulfillment: {
      methods: [{ type: 'shipping' }],
    },
  });

  const fulfillmentResult = await jsonRequest(
    'PUT',
    `${options.serverUrl}/checkout-sessions/${checkoutId}`,
    headers(),
    fulfillmentTrigger,
  );
  if (options.exportPath) {
    logInteraction(
      options.exportPath,
      'Step 4: Trigger Fulfillment',
      'PUT',
      `${options.serverUrl}/checkout-sessions/${checkoutId}`,
      headers(),
      fulfillmentTrigger,
      fulfillmentResult.status,
      fulfillmentResult.body,
    );
  }
  if (fulfillmentResult.status !== 200) {
    throw new Error(`Fulfillment trigger failed: ${JSON.stringify(fulfillmentResult.body)}`);
  }

  const method =
    ((((fulfillmentResult.body.fulfillment as Record<string, unknown> | undefined)?.methods as
      | Array<Record<string, unknown>>
      | undefined) ?? [])[0] as Record<string, unknown> | undefined) ?? {};

  const destinationId =
    (((method.destinations as Array<Record<string, unknown>> | undefined) ?? [])[0]?.id as
      | string
      | undefined) ??
    '';

  // Step 5: Select destination
  const destinationPayload = ExtendedCheckoutUpdateRequestSchema.parse({
    ...discountPayload,
    fulfillment: {
      methods: [
        {
          type: 'shipping',
          selected_destination_id: destinationId,
        },
      ],
    },
  });

  const destinationResult = await jsonRequest(
    'PUT',
    `${options.serverUrl}/checkout-sessions/${checkoutId}`,
    headers(),
    destinationPayload,
  );
  if (options.exportPath) {
    logInteraction(
      options.exportPath,
      'Step 5: Select Destination',
      'PUT',
      `${options.serverUrl}/checkout-sessions/${checkoutId}`,
      headers(),
      destinationPayload,
      destinationResult.status,
      destinationResult.body,
    );
  }
  if (destinationResult.status !== 200) {
    throw new Error(`Destination selection failed: ${JSON.stringify(destinationResult.body)}`);
  }

  const methodAfterDestination =
    ((((destinationResult.body.fulfillment as Record<string, unknown> | undefined)?.methods as
      | Array<Record<string, unknown>>
      | undefined) ?? [])[0] as Record<string, unknown> | undefined) ?? {};

  const optionId =
    (((((methodAfterDestination.groups as Array<Record<string, unknown>> | undefined) ?? [])[0]
      ?.options as Array<Record<string, unknown>> | undefined) ?? [])[0]?.id as
      | string
      | undefined) ??
    '';

  // Step 6: Select option
  const optionPayload = ExtendedCheckoutUpdateRequestSchema.parse({
    ...discountPayload,
    fulfillment: {
      methods: [
        {
          type: 'shipping',
          selected_destination_id: destinationId,
          groups: [
            {
              selected_option_id: optionId,
            },
          ],
        },
      ],
    },
  });

  const optionResult = await jsonRequest(
    'PUT',
    `${options.serverUrl}/checkout-sessions/${checkoutId}`,
    headers(),
    optionPayload,
  );
  if (options.exportPath) {
    logInteraction(
      options.exportPath,
      'Step 6: Select Option',
      'PUT',
      `${options.serverUrl}/checkout-sessions/${checkoutId}`,
      headers(),
      optionPayload,
      optionResult.status,
      optionResult.body,
    );
  }
  if (optionResult.status !== 200) {
    throw new Error(`Option selection failed: ${JSON.stringify(optionResult.body)}`);
  }

  // Step 7: Complete checkout
  const completePayload = PaymentDataSchema.parse({
    payment_data: {
      id: 'instr_1',
      type: 'card',
      brand: 'Visa',
      last_digits: '1234',
      handler_id: 'mock_payment_handler',
      handler_name: 'mock_payment_handler',
      credential: {
        type: 'token',
        token: 'success_token',
      },
      billing_address: {
        street_address: '123 Main St',
        address_locality: 'Anytown',
        address_region: 'CA',
        address_country: 'US',
        postal_code: '12345',
      },
    },
  });

  const completeResult = await jsonRequest(
    'POST',
    `${options.serverUrl}/checkout-sessions/${checkoutId}/complete`,
    headers(),
    {
      ...completePayload,
      risk_signals: {
        ip: '127.0.0.1',
        runtime: 'nodejs',
      },
    },
  );
  if (options.exportPath) {
    logInteraction(
      options.exportPath,
      'Step 7: Complete Checkout',
      'POST',
      `${options.serverUrl}/checkout-sessions/${checkoutId}/complete`,
      headers(),
      completePayload,
      completeResult.status,
      completeResult.body,
    );
  }
  if (completeResult.status !== 200) {
    throw new Error(`Complete checkout failed: ${JSON.stringify(completeResult.body)}`);
  }

  // eslint-disable-next-line no-console
  console.log('Happy path completed successfully.');
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(completeResult.body, null, 2));
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
