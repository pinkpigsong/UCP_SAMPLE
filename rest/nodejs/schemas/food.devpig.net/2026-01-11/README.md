<!--
   Copyright 2026 UCP Authors

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0
-->

# food.devpig.net UCP 엔터프라이즈 스키마

이 디렉토리는 `food.devpig.net` 도메인을 위한 UCP 확장 스키마 세트입니다.
기본 UCP shopping 계약(`checkout`, `fulfillment`, `order`)은 유지하고,
배달앱 도메인 속성을 벤더 네임스페이스 `food_devpig_net`으로 확장합니다.

## 포함된 스키마

- `capability.food_delivery.schema.json`  
  Discovery capability 항목(`food.devpig.net.delivery`)용 엔터프라이즈 구성 스키마
- `checkout.extensions.food_devpig_net.schema.json`  
  Checkout 생성/수정 요청에 첨부할 도메인 확장 데이터 스키마
- `fulfillment.extensions.food_devpig_net.schema.json`  
  배달/픽업 수행 관련 실행 데이터(ETA, courier, SLA 등) 스키마
- `order.event.food_devpig_net.schema.json`  
  주문 이행 이벤트(`fulfillment.events[]`)용 표준 이벤트 타입 스키마
- `webhook.food_devpig_net.order_updated.schema.json`  
  플랫폼 webhook payload 표준 스키마

## Discovery capability 예시

```json
{
  "name": "food.devpig.net.delivery",
  "version": "2026-01-11",
  "spec": "https://food.devpig.net/ucp/specs/food-delivery",
  "schema": "https://food.devpig.net/ucp/schemas/2026-01-11/capability.food_delivery.schema.json",
  "extends": "dev.ucp.shopping.fulfillment",
  "config": {
    "tenant_id": "devpig-prod",
    "default_currency": "KRW",
    "supported_order_types": ["delivery", "pickup"],
    "supports_scheduled_order": true,
    "dispatch": { "mode": "hybrid" },
    "webhook": { "url": "https://platform.example.com/ucp/webhooks/order" }
  }
}
```

## 운용 원칙

- 스키마 버전은 날짜 기반(`YYYY-MM-DD`)으로 고정합니다.
- 하위 호환을 깨는 변경은 새 버전 디렉토리에서만 수행합니다.
- 신규 필드는 `food_devpig_net` 하위에만 추가합니다.

