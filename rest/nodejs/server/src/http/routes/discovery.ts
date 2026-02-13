/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import { Router } from 'express';

const DEFAULT_CAPABILITY_DOMAIN = 'food.devpig.net';

function normalizeDomain(raw: string | undefined): string {
  if (!raw) {
    return DEFAULT_CAPABILITY_DOMAIN;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return DEFAULT_CAPABILITY_DOMAIN;
  }

  const withScheme = /^https?:\/\//iu.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withScheme).host || DEFAULT_CAPABILITY_DOMAIN;
  } catch {
    const sanitized = trimmed
      .replace(/^https?:\/\//iu, '')
      .replace(/\/.*$/u, '')
      .replace(/\/+$/u, '');
    return sanitized || DEFAULT_CAPABILITY_DOMAIN;
  }
}

function buildDomainUrl(domain: string, path: string): string {
  return `https://${domain}${path.startsWith('/') ? path : `/${path}`}`;
}

export function createDiscoveryRouter(serverVersion: string, port: number): Router {
  const router = Router();

  router.get('/.well-known/ucp', (req, res) => {
    const domainInput =
      typeof req.query.domain === 'string' ? req.query.domain : undefined;
    const capabilityDomain = normalizeDomain(domainInput);

    res.status(200).json({
      ucp: {
        version: serverVersion,
        services: {
          'dev.ucp.shopping': {
            version: serverVersion,
            spec: 'https://ucp.dev/specs/shopping',
            rest: {
              schema: 'https://ucp.dev/services/shopping/openapi.json',
              endpoint: `http://localhost:${port}`,
            },
          },
        },
        capabilities: [
          {
            name: 'dev.ucp.shopping.checkout',
            version: serverVersion,
            spec: 'https://ucp.dev/specs/shopping/checkout',
            schema: 'https://ucp.dev/schemas/shopping/checkout.json',
          },
          {
            name: 'dev.ucp.shopping.order',
            version: serverVersion,
            spec: 'https://ucp.dev/specs/shopping/order',
            schema: 'https://ucp.dev/schemas/shopping/order.json',
          },
          {
            name: 'dev.ucp.shopping.discount',
            version: serverVersion,
            spec: 'https://ucp.dev/specs/shopping/discount',
            schema: 'https://ucp.dev/schemas/shopping/discount.json',
            extends: 'dev.ucp.shopping.checkout',
          },
          {
            name: 'dev.ucp.shopping.fulfillment',
            version: serverVersion,
            spec: 'https://ucp.dev/specs/shopping/fulfillment',
            schema: 'https://ucp.dev/schemas/shopping/fulfillment.json',
            extends: 'dev.ucp.shopping.checkout',
          },
          {
            name: `${capabilityDomain}.delivery`,
            version: serverVersion,
            spec: buildDomainUrl(capabilityDomain, '/ucp/specs/food-delivery'),
            schema: buildDomainUrl(
              capabilityDomain,
              '/ucp/schemas/2026-01-11/capability.food_delivery.schema.json',
            ),
            extends: 'dev.ucp.shopping.fulfillment',
            config: {
              tenant_id: 'devpig-prod',
              default_currency: 'KRW',
              supported_order_types: ['delivery', 'pickup'],
              supports_scheduled_order: true,
              dispatch: {
                mode: 'hybrid',
              },
              webhook: {
                url: 'https://platform.example.com/ucp/webhooks/order',
              },
            },
          },
        ],
      },
      payment: {
        handlers: [
          {
            id: 'mock_payment_handler',
            name: 'dev.ucp.mock_payment',
            version: '1.0',
            spec: 'https://ucp.dev/specs/mock',
            config_schema: 'https://ucp.dev/schemas/mock.json',
            instrument_schemas: [
              'https://ucp.dev/schemas/shopping/types/card_payment_instrument.json',
            ],
            config: {
              supported_tokens: ['success_token', 'fail_token', 'fraud_token'],
            },
          },
          {
            id: 'google_pay',
            name: 'google.pay',
            version: '1.0',
            spec: 'https://example.com/spec',
            config_schema: 'https://example.com/schema',
            instrument_schemas: [],
            config: {},
          },
        ],
      },
    });
  });

  return router;
}
