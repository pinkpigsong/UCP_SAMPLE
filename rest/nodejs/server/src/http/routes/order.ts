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

export function createOrderRouter(checkoutService: CheckoutService): Router {
  const router = Router();

  router.get('/orders/:id', async (req, res, next) => {
    try {
      const result = await checkoutService.getOrder(req.params.id, {
        method: req.method,
        url: req.originalUrl,
      });
      res.status(result.status).json(result.body);
    } catch (error) {
      next(error);
    }
  });

  router.put('/orders/:id', async (req, res, next) => {
    try {
      const result = await checkoutService.updateOrder(req.params.id, req.body, {
        method: req.method,
        url: req.originalUrl,
      });
      res.status(result.status).json(result.body);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
