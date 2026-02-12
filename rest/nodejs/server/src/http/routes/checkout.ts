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

import type { CheckoutService } from '../../domain/services/checkout-service.js';

export function createCheckoutRouter(checkoutService: CheckoutService): Router {
  const router = Router();

  router.post('/checkout-sessions', async (req, res, next) => {
    try {
      const result = await checkoutService.createCheckout(req.body, {
        method: req.method,
        url: req.originalUrl,
        idempotencyKey: req.header('Idempotency-Key') ?? undefined,
        ucpAgent: req.header('UCP-Agent') ?? undefined,
      });
      res.status(result.status).json(result.body);
    } catch (error) {
      next(error);
    }
  });

  router.get('/checkout-sessions/:id', async (req, res, next) => {
    try {
      const result = await checkoutService.getCheckout(req.params.id, {
        method: req.method,
        url: req.originalUrl,
      });
      res.status(result.status).json(result.body);
    } catch (error) {
      next(error);
    }
  });

  router.put('/checkout-sessions/:id', async (req, res, next) => {
    try {
      const result = await checkoutService.updateCheckout(req.params.id, req.body, {
        method: req.method,
        url: req.originalUrl,
        idempotencyKey: req.header('Idempotency-Key') ?? undefined,
        ucpAgent: req.header('UCP-Agent') ?? undefined,
      });
      res.status(result.status).json(result.body);
    } catch (error) {
      next(error);
    }
  });

  router.post('/checkout-sessions/:id/complete', async (req, res, next) => {
    try {
      const result = await checkoutService.completeCheckout(req.params.id, req.body, {
        method: req.method,
        url: req.originalUrl,
        idempotencyKey: req.header('Idempotency-Key') ?? undefined,
      });
      res.status(result.status).json(result.body);
    } catch (error) {
      next(error);
    }
  });

  router.post('/checkout-sessions/:id/cancel', async (req, res, next) => {
    try {
      const result = await checkoutService.cancelCheckout(req.params.id, {
        method: req.method,
        url: req.originalUrl,
        idempotencyKey: req.header('Idempotency-Key') ?? undefined,
      });
      res.status(result.status).json(result.body);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
