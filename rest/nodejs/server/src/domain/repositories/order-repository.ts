/*
 * Copyright 2026 UCP Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 */

export interface OrderRepository {
  getById(orderId: string): Record<string, unknown> | undefined;
  save(orderId: string, order: Record<string, unknown>): void;
}
