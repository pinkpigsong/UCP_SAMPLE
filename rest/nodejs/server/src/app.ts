/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

import express from 'express';
import { ZodError } from 'zod';

import type { ServerEnv } from './config/env.js';
import { DomainError } from './domain/services/domain-error.js';
import { createCheckoutRouter } from './http/routes/checkout.js';
import { createDiscoveryRouter } from './http/routes/discovery.js';
import { createOrderRouter } from './http/routes/order.js';
import { createTestingRouter } from './http/routes/testing.js';

import type { CheckoutService } from './domain/services/checkout-service.js';

export function createApp(env: ServerEnv, checkoutService: CheckoutService): express.Express {
  const app = express();

  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      [
        'Content-Type',
        'UCP-Agent',
        'Idempotency-Key',
        'request-signature',
        'request-id',
        'Simulation-Secret',
      ].join(', '),
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json());
  app.use((req, _res, next) => {
    // Keep scaffold logging minimal and deterministic.
    // eslint-disable-next-line no-console
    console.log(`${req.method} ${req.originalUrl}`);
    next();
  });

  app.use(createDiscoveryRouter(env.serverVersion, env.port));
  app.use(createCheckoutRouter(checkoutService));
  app.use(createOrderRouter(checkoutService));
  app.use(createTestingRouter(checkoutService, env.simulationSecret));

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof DomainError) {
      res.status(error.status).json({ detail: error.message, code: error.code });
      return;
    }

    if (error instanceof ZodError) {
      res.status(422).json({
        detail: 'Payload validation failed',
        code: 'validation_error',
        issues: error.issues,
      });
      return;
    }

    res.status(500).json({
      detail: 'Internal server error',
      code: 'internal_error',
    });
  });

  return app;
}
