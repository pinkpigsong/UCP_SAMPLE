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

import { DomainError } from '../../domain/services/domain-error.js';
import type { CheckoutService } from '../../domain/services/checkout-service.js';

export function createTestingRouter(
  checkoutService: CheckoutService,
  simulationSecret: string,
): Router {
  const router = Router();

  router.post('/testing/simulate-shipping/:id', async (req, res, next) => {
    try {
      const secret = req.header('Simulation-Secret');
      if (secret !== simulationSecret) {
        throw new DomainError(403, 'invalid_simulation_secret', 'Invalid Simulation Secret');
      }

      const result = await checkoutService.shipOrder(req.params.id);
      res.status(result.status).json(result.body);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
