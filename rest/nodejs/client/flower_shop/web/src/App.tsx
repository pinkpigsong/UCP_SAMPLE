import {useMemo, useState} from 'react';

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | {[key: string]: JsonValue};

interface ApiResult {
  ok: boolean;
  status: number;
  body: JsonValue;
}

interface ActivityEntry {
  id: string;
  at: string;
  action: string;
  status: number;
  ok: boolean;
  note: string;
  detail: JsonValue;
}

interface DashboardAction {
  id: string;
  label: string;
  tone: 'primary' | 'neutral' | 'danger';
  disabled: boolean;
  onClick: () => Promise<void>;
}

interface DynamicPerspective {
  title: string;
  description: string;
  visual: string;
}

interface DynamicScene {
  step: string;
  customer: DynamicPerspective;
  merchant: DynamicPerspective;
}

interface DomainCapability {
  name: string;
  version: string;
  extends: string;
  spec: string;
  schema: string;
}

const DEFAULT_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8182';
const DEFAULT_SIMULATION_SECRET = 'super-secret-sim-key';
const DEFAULT_CAPABILITY_DOMAIN = 'food.devpig.net';

const DEFAULT_SCENE: DynamicScene = {
  step: '대시보드 준비 상태',
  customer: {
    title: '주문 준비',
    description:
      '고객은 아직 주문을 시작하지 않았습니다. Discovery부터 실행해 결제/배송 가능 정보를 먼저 확인합니다.',
    visual: '🧭',
  },
  merchant: {
    title: '연결 대기',
    description:
      '상점 시스템은 호출 대기 상태입니다. API 엔드포인트와 환경값이 정상인지부터 점검할 수 있습니다.',
    visual: '🏬',
  },
};

const SCENE_BY_ACTION_ID: Record<string, DynamicScene> = {
  discover: {
    step: '1) Discovery',
    customer: {
      title: '결제/주문 가능 여부 확인',
      description:
        '고객은 어떤 결제 핸들러와 주문 capability가 열려 있는지 확인합니다. 서비스 신뢰도를 판단하는 첫 단계입니다.',
      visual: '🔎',
    },
    merchant: {
      title: '서비스 메타데이터 노출',
      description:
        '상점은 `.well-known/ucp`로 capability, 스키마 버전, 결제 핸들러 구성을 노출해 플랫폼과 계약을 맞춥니다.',
      visual: '🧾',
    },
  },
  create: {
    step: '2) Create Checkout',
    customer: {
      title: '첫 장바구니 생성',
      description:
        '고객이 첫 상품을 담아 체크아웃 세션을 생성합니다. 이제 주문은 서버의 추적 가능한 상태가 됩니다.',
      visual: '🛒',
    },
    merchant: {
      title: '체크아웃 세션 발급',
      description:
        '상점은 checkout ID를 발급하고 기본 totals를 계산해 이후 업데이트/결제/취소 흐름의 기준점을 만듭니다.',
      visual: '🧩',
    },
  },
  'add-items': {
    step: '3) Add Items',
    customer: {
      title: '상품 추가/수량 조정',
      description:
        '고객은 장바구니를 수정하며 원하는 구성으로 주문을 구체화합니다.',
      visual: '📦',
    },
    merchant: {
      title: '재고/금액 재계산',
      description:
        '상점은 라인아이템을 다시 계산하고 재고 가능 여부를 검증해 유효한 주문 상태를 유지합니다.',
      visual: '📊',
    },
  },
  discount: {
    step: '4) Apply Discount',
    customer: {
      title: '쿠폰/할인 적용',
      description:
        '고객은 할인 코드를 넣어 결제 금액을 낮추고, 즉시 총액 변화를 확인합니다.',
      visual: '🏷️',
    },
    merchant: {
      title: '정책 기반 할인 계산',
      description:
        '상점은 할인 정책을 검증하고 subtotal/discount/total을 일관된 규칙으로 다시 계산합니다.',
      visual: '💰',
    },
  },
  'fulfillment-trigger': {
    step: '5) Trigger Fulfillment',
    customer: {
      title: '배송 방식 선택 시작',
      description:
        '고객은 수령 방식(배달/픽업 등)을 선택할 수 있는 단계로 진입합니다.',
      visual: '🚚',
    },
    merchant: {
      title: '이행 옵션 생성',
      description:
        '상점은 목적지/옵션 그룹을 구성해 고객이 실제 가능한 배송 선택지를 고를 수 있게 준비합니다.',
      visual: '🗺️',
    },
  },
  destination: {
    step: '6) Select Destination',
    customer: {
      title: '수령지 확정',
      description:
        '고객이 배송지를 선택해 실제 비용/도착 가능 시간이 반영될 준비를 합니다.',
      visual: '📍',
    },
    merchant: {
      title: '배송지 유효성 검증',
      description:
        '상점은 선택된 destination을 기준으로 요금/가용성/정책을 검증합니다.',
      visual: '✅',
    },
  },
  option: {
    step: '7) Select Option',
    customer: {
      title: '배송 옵션 결정',
      description:
        '고객이 일반/빠른배송 등 옵션을 선택하고 최종 결제 전 가격을 확정합니다.',
      visual: '⚡',
    },
    merchant: {
      title: '배송비/ETA 반영',
      description:
        '상점은 선택 옵션의 비용과 시간을 totals에 반영하고 complete 가능 상태로 이동시킵니다.',
      visual: '⏱️',
    },
  },
  complete: {
    step: '8) Complete Checkout',
    customer: {
      title: '결제 완료 및 주문 확정',
      description:
        '고객은 결제를 마치고 주문 번호를 받습니다. 이후 배송 상태를 추적할 수 있습니다.',
      visual: '✅',
    },
    merchant: {
      title: 'Order 생성/연동',
      description:
        '상점은 주문 객체를 생성하고 checkout 상태를 완료로 전환한 뒤 후속 webhook 연동을 시작합니다.',
      visual: '📨',
    },
  },
  'refresh-checkout': {
    step: 'Checkout 상태 재조회',
    customer: {
      title: '진행 상태 확인',
      description: '고객 관점에서 최신 체크아웃 상태를 새로고침해 변화를 바로 확인합니다.',
      visual: '🔄',
    },
    merchant: {
      title: '세션 상태 검증',
      description: '상점은 저장된 세션 데이터와 현재 응답이 일치하는지 점검합니다.',
      visual: '🧪',
    },
  },
  'refresh-order': {
    step: 'Order 상태 재조회',
    customer: {
      title: '주문 추적',
      description:
        '고객은 주문이 정상 생성됐는지, 배송 이벤트가 반영됐는지 최신 상태를 확인합니다.',
      visual: '📦',
    },
    merchant: {
      title: '주문 무결성 확인',
      description:
        '상점은 order 이벤트 누락 없이 저장됐는지 운영 관점에서 재검증합니다.',
      visual: '🛠️',
    },
  },
  simulate: {
    step: '배송 시뮬레이션',
    customer: {
      title: '배송 이벤트 체감',
      description:
        '고객 입장에서는 배송 진행 이벤트가 생기며 주문 상태가 다음 단계로 이동합니다.',
      visual: '🚴',
    },
    merchant: {
      title: '테스트 이벤트 주입',
      description:
        '상점은 Simulation Secret으로 테스트 이벤트를 넣어 운영 시나리오를 빠르게 재현합니다.',
      visual: '🧪',
    },
  },
  cancel: {
    step: '체크아웃 취소',
    customer: {
      title: '주문 중단',
      description: '고객은 결제 전 체크아웃을 취소해 주문 흐름을 중단할 수 있습니다.',
      visual: '🛑',
    },
    merchant: {
      title: '세션 종료 처리',
      description: '상점은 취소 상태를 저장하고 더 이상 변경되지 않도록 세션을 잠급니다.',
      visual: '🔒',
    },
  },
};

function asRecord(value: JsonValue | undefined | null): Record<string, JsonValue> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, JsonValue>;
}

function nowLabel(): string {
  const now = new Date();
  return now.toLocaleTimeString('ko-KR', {
    hour12: false,
  });
}

function parseResponse(text: string): JsonValue {
  if (!text) {
    return {empty: true};
  }

  try {
    return JSON.parse(text) as JsonValue;
  } catch {
    return {raw: text};
  }
}

function normalizePayment(payment: JsonValue | undefined): Record<string, JsonValue> {
  const base = asRecord(payment) ?? {};
  const normalized: Record<string, JsonValue> = {
    ...base,
  };
  if (normalized.selected_instrument_id == null) {
    delete normalized.selected_instrument_id;
  }
  return normalized;
}

function getLineItems(checkout: Record<string, JsonValue>): Array<Record<string, JsonValue>> {
  const lineItemsRaw = checkout.line_items;
  if (!Array.isArray(lineItemsRaw)) {
    return [];
  }

  return lineItemsRaw
    .map((lineItem) => asRecord(lineItem))
    .filter((lineItem): lineItem is Record<string, JsonValue> => lineItem !== null);
}

function buildBaseUpdatePayload(
  checkout: Record<string, JsonValue>,
  capabilityDomain: string,
): Record<string, JsonValue> | null {
  const checkoutId = checkout.id;
  const currency = checkout.currency;

  if (typeof checkoutId !== 'string' || typeof currency !== 'string') {
    return null;
  }

  const baseLineItems = getLineItems(checkout).map((lineItem, index) => {
    const item = asRecord(lineItem.item) ?? {};
    const lineItemId = lineItem.id;
    const quantity = lineItem.quantity;

    return {
      id: typeof lineItemId === 'string' ? lineItemId : `line_${index + 1}`,
      quantity: typeof quantity === 'number' ? quantity : 1,
      item: {
        id: typeof item.id === 'string' ? item.id : '',
        title: typeof item.title === 'string' ? item.title : '',
      },
    };
  });

  return {
    id: checkoutId,
    currency,
    payment: normalizePayment(checkout.payment),
    line_items: baseLineItems,
    ucp: buildUcpPayload(capabilityDomain),
  };
}

function getTotal(checkout: Record<string, JsonValue> | null): number | null {
  if (!checkout) {
    return null;
  }

  const totals = checkout.totals;
  if (!Array.isArray(totals)) {
    return null;
  }

  const totalRow = totals
    .map((entry) => asRecord(entry))
    .find((entry) => entry?.type === 'total');

  if (!totalRow) {
    return null;
  }

  const amount = totalRow.amount;
  return typeof amount === 'number' ? amount : null;
}

function normalizeDomain(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }

  const withScheme = /^https?:\/\//iu.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withScheme).host;
  } catch {
    return trimmed
      .replace(/^https?:\/\//iu, '')
      .replace(/\/.*$/u, '')
      .replace(/\/+$/u, '');
  }
}

function buildDomainUrl(domain: string, path: string): string {
  const normalized = normalizeDomain(domain);
  if (!normalized) {
    return '';
  }
  return `https://${normalized}${path.startsWith('/') ? path : `/${path}`}`;
}

function buildDomainCapability(domain: string): DomainCapability {
  const normalizedDomain = normalizeDomain(domain) || DEFAULT_CAPABILITY_DOMAIN;
  return {
    name: `${normalizedDomain}.delivery`,
    version: '2026-01-11',
    extends: 'dev.ucp.shopping.fulfillment',
    spec: buildDomainUrl(normalizedDomain, '/ucp/specs/food-delivery'),
    schema: buildDomainUrl(
      normalizedDomain,
      '/ucp/schemas/2026-01-11/capability.food_delivery.schema.json',
    ),
  };
}

function buildUcpPayload(domain: string): Record<string, JsonValue> {
  return {
    version: '2026-01-11',
    capabilities: [buildDomainCapability(domain) as unknown as JsonValue],
  };
}

function getSceneByAction(actionId: string | null): DynamicScene {
  if (!actionId) {
    return DEFAULT_SCENE;
  }
  return SCENE_BY_ACTION_ID[actionId] ?? DEFAULT_SCENE;
}

export default function App() {
  const [apiBaseUrl, setApiBaseUrl] = useState(DEFAULT_API_BASE_URL);
  const [capabilityDomain, setCapabilityDomain] = useState(DEFAULT_CAPABILITY_DOMAIN);
  const [simulationSecret, setSimulationSecret] = useState(DEFAULT_SIMULATION_SECRET);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [activeSceneActionId, setActiveSceneActionId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [openedLogId, setOpenedLogId] = useState<string | null>(null);
  const [discovery, setDiscovery] = useState<JsonValue | null>(null);
  const [checkout, setCheckout] = useState<Record<string, JsonValue> | null>(null);
  const [order, setOrder] = useState<Record<string, JsonValue> | null>(null);

  const checkoutId =
    checkout && typeof checkout.id === 'string' ? checkout.id : null;

  const orderId = useMemo(() => {
    if (checkout && typeof checkout.order_id === 'string') {
      return checkout.order_id;
    }
    if (order && typeof order.id === 'string') {
      return order.id;
    }
    return null;
  }, [checkout, order]);

  const checkoutStatus =
    checkout && typeof checkout.status === 'string' ? checkout.status : '없음';

  const totalAmount = getTotal(checkout);

  const updateStateFromCheckout = (payload: JsonValue): void => {
    const checkoutRecord = asRecord(payload);
    if (!checkoutRecord) {
      return;
    }

    setCheckout(checkoutRecord);

    const orderRecord = asRecord(checkoutRecord.order);
    if (orderRecord) {
      setOrder(orderRecord);
    }
  };

  const pushActivity = (
    action: string,
    status: number,
    ok: boolean,
    note: string,
    detail: JsonValue,
  ): void => {
    const entry: ActivityEntry = {
      id: crypto.randomUUID(),
      at: nowLabel(),
      action,
      status,
      ok,
      note,
      detail,
    };

    setActivity((previous) => [entry, ...previous].slice(0, 60));
  };

  const callApi = async (
    actionId: string,
    actionLabel: string,
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    body?: JsonValue,
    extraHeaders?: Record<string, string>,
  ): Promise<ApiResult | null> => {
    setBusyActionId(actionId);
    setActiveSceneActionId(actionId);
    setErrorMessage('');

    const url = `${apiBaseUrl.replace(/\/$/u, '')}${path}`;

    const headers: Record<string, string> = {
      'request-id': crypto.randomUUID(),
      ...extraHeaders,
    };

    if (!headers['Idempotency-Key'] && method !== 'GET') {
      headers['Idempotency-Key'] = crypto.randomUUID();
    }

    if (!headers['UCP-Agent']) {
      const profileUrl =
        buildDomainUrl(capabilityDomain, '/agent/profile') || 'https://agent.example/profile';
      headers['UCP-Agent'] = `profile="${profileUrl}"`;
    }

    if (body) {
      headers['Content-Type'] = 'application/json';
    }

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      const text = await response.text();
      const parsed = parseResponse(text);
      const result: ApiResult = {
        ok: response.ok,
        status: response.status,
        body: parsed,
      };

      pushActivity(
        actionLabel,
        response.status,
        response.ok,
        response.ok ? 'OK' : '실패',
        parsed,
      );

      if (!response.ok) {
        setErrorMessage(`${actionLabel} 실패 (${response.status})`);
      }

      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setErrorMessage(`${actionLabel} 네트워크 오류: ${message}`);
      pushActivity(actionLabel, 0, false, message, {error: message});
      return null;
    } finally {
      setBusyActionId(null);
    }
  };

  const discover = async (): Promise<void> => {
    const normalizedDomain = normalizeDomain(capabilityDomain);
    const path = normalizedDomain
      ? `/.well-known/ucp?domain=${encodeURIComponent(normalizedDomain)}`
      : '/.well-known/ucp';
    const result = await callApi('discover', 'Discovery', 'GET', path);
    if (result?.ok) {
      setDiscovery(result.body);
    }
  };

  const createCheckout = async (): Promise<void> => {
    const discoveryRecord = asRecord(discovery);
    const payment = asRecord(discoveryRecord?.payment);
    const handlers = Array.isArray(payment?.handlers) ? payment.handlers : [];

    const payload: JsonValue = {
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
      ucp: buildUcpPayload(capabilityDomain),
    };

    const result = await callApi(
      'create',
      'Create Checkout',
      'POST',
      '/checkout-sessions',
      payload,
    );

    if (result?.ok) {
      updateStateFromCheckout(result.body);
    }
  };

  const addItems = async (): Promise<void> => {
    if (!checkout) {
      setErrorMessage('먼저 체크아웃을 생성하세요.');
      return;
    }

    const base = buildBaseUpdatePayload(checkout, capabilityDomain);
    if (!base) {
      setErrorMessage('체크아웃 데이터가 유효하지 않습니다.');
      return;
    }

    const currentLines = getLineItems(checkout);
    const roseLine = currentLines.find((line) => {
      const item = asRecord(line.item);
      return item?.id === 'bouquet_roses';
    });

    const payload: JsonValue = {
      ...base,
      line_items: [
        {
          id: roseLine && typeof roseLine.id === 'string' ? roseLine.id : 'line_1',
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
    };

    const result = await callApi(
      'add-items',
      'Add Items',
      'PUT',
      `/checkout-sessions/${checkoutId}`,
      payload,
    );

    if (result?.ok) {
      updateStateFromCheckout(result.body);
    }
  };

  const applyDiscount = async (): Promise<void> => {
    if (!checkout) {
      setErrorMessage('먼저 체크아웃을 생성하세요.');
      return;
    }

    const base = buildBaseUpdatePayload(checkout, capabilityDomain);
    if (!base) {
      setErrorMessage('체크아웃 데이터가 유효하지 않습니다.');
      return;
    }

    const payload: JsonValue = {
      ...base,
      discounts: {
        codes: ['10OFF'],
      },
    };

    const result = await callApi(
      'discount',
      'Apply Discount',
      'PUT',
      `/checkout-sessions/${checkoutId}`,
      payload,
    );

    if (result?.ok) {
      updateStateFromCheckout(result.body);
    }
  };

  const triggerFulfillment = async (): Promise<void> => {
    if (!checkout) {
      setErrorMessage('먼저 체크아웃을 생성하세요.');
      return;
    }

    const base = buildBaseUpdatePayload(checkout, capabilityDomain);
    if (!base) {
      setErrorMessage('체크아웃 데이터가 유효하지 않습니다.');
      return;
    }

    const payload: JsonValue = {
      ...base,
      fulfillment: {
        methods: [{type: 'shipping'}],
      },
    };

    const result = await callApi(
      'fulfillment-trigger',
      'Trigger Fulfillment',
      'PUT',
      `/checkout-sessions/${checkoutId}`,
      payload,
    );

    if (result?.ok) {
      updateStateFromCheckout(result.body);
    }
  };

  const selectDestination = async (): Promise<void> => {
    if (!checkout) {
      setErrorMessage('체크아웃 데이터가 없습니다.');
      return;
    }

    const base = buildBaseUpdatePayload(checkout, capabilityDomain);
    if (!base) {
      setErrorMessage('체크아웃 데이터가 유효하지 않습니다.');
      return;
    }

    const fulfillment = asRecord(checkout.fulfillment);
    const method = Array.isArray(fulfillment?.methods)
      ? asRecord(fulfillment.methods[0])
      : null;

    const destinationId =
      method && Array.isArray(method.destinations)
        ? asRecord(method.destinations[0])?.id
        : null;

    if (typeof destinationId !== 'string') {
      setErrorMessage('선택할 배송지가 없습니다.');
      return;
    }

    const payload: JsonValue = {
      ...base,
      fulfillment: {
        methods: [
          {
            type: 'shipping',
            selected_destination_id: destinationId,
          },
        ],
      },
    };

    const result = await callApi(
      'destination',
      'Select Destination',
      'PUT',
      `/checkout-sessions/${checkoutId}`,
      payload,
    );

    if (result?.ok) {
      updateStateFromCheckout(result.body);
    }
  };

  const selectOption = async (): Promise<void> => {
    if (!checkout) {
      setErrorMessage('체크아웃 데이터가 없습니다.');
      return;
    }

    const base = buildBaseUpdatePayload(checkout, capabilityDomain);
    if (!base) {
      setErrorMessage('체크아웃 데이터가 유효하지 않습니다.');
      return;
    }

    const fulfillment = asRecord(checkout.fulfillment);
    const method = Array.isArray(fulfillment?.methods)
      ? asRecord(fulfillment.methods[0])
      : null;

    const destinationId =
      method && typeof method.selected_destination_id === 'string'
        ? method.selected_destination_id
        : Array.isArray(method?.destinations)
          ? asRecord(method?.destinations?.[0])?.id
          : null;

    let optionId: JsonValue = null;
    if (method && Array.isArray(method.groups)) {
      const firstGroup = asRecord(method.groups[0]);
      const options = firstGroup && Array.isArray(firstGroup.options) ? firstGroup.options : null;
      const firstOption = options ? asRecord(options[0]) : null;
      optionId = firstOption?.id ?? null;
    }

    if (typeof destinationId !== 'string' || typeof optionId !== 'string') {
      setErrorMessage('선택할 배송 옵션이 없습니다.');
      return;
    }

    const payload: JsonValue = {
      ...base,
      fulfillment: {
        methods: [
          {
            type: 'shipping',
            selected_destination_id: destinationId,
            groups: [{selected_option_id: optionId}],
          },
        ],
      },
    };

    const result = await callApi(
      'option',
      'Select Option',
      'PUT',
      `/checkout-sessions/${checkoutId}`,
      payload,
    );

    if (result?.ok) {
      updateStateFromCheckout(result.body);
    }
  };

  const completeCheckout = async (): Promise<void> => {
    if (!checkoutId) {
      setErrorMessage('먼저 체크아웃을 생성하세요.');
      return;
    }

    const payload: JsonValue = {
      payment_data: {
        id: 'instr_my_card',
        type: 'card',
        handler_id: 'mock_payment_handler',
        handler_name: 'mock_payment_handler',
        brand: 'Visa',
        last_digits: '4242',
        credential: {
          type: 'token',
          token: 'success_token',
        },
        billing_address: {
          street_address: '123 Main St',
          address_locality: 'Seoul',
          address_region: 'KR',
          address_country: 'US',
          postal_code: '04524',
        },
      },
      risk_signals: {
        ui: 'react-dashboard',
        ts: new Date().toISOString(),
      },
    };

    const result = await callApi(
      'complete',
      'Complete Checkout',
      'POST',
      `/checkout-sessions/${checkoutId}/complete`,
      payload,
    );

    if (result?.ok) {
      updateStateFromCheckout(result.body);
    }
  };

  const refreshCheckout = async (): Promise<void> => {
    if (!checkoutId) {
      setErrorMessage('조회할 체크아웃 ID가 없습니다.');
      return;
    }

    const result = await callApi(
      'refresh-checkout',
      'Refresh Checkout',
      'GET',
      `/checkout-sessions/${checkoutId}`,
    );

    if (result?.ok) {
      updateStateFromCheckout(result.body);
    }
  };

  const refreshOrder = async (): Promise<void> => {
    if (!orderId) {
      setErrorMessage('조회할 주문 ID가 없습니다.');
      return;
    }

    const result = await callApi(
      'refresh-order',
      'Refresh Order',
      'GET',
      `/orders/${orderId}`,
    );

    if (result?.ok) {
      const orderRecord = asRecord(result.body);
      if (orderRecord) {
        setOrder(orderRecord);
      }
    }
  };

  const simulateShipping = async (): Promise<void> => {
    if (!orderId) {
      setErrorMessage('시뮬레이션할 주문 ID가 없습니다.');
      return;
    }

    const result = await callApi(
      'simulate',
      'Simulate Shipping',
      'POST',
      `/testing/simulate-shipping/${orderId}`,
      undefined,
      {
        'Simulation-Secret': simulationSecret,
      },
    );

    if (result?.ok) {
      await refreshOrder();
    }
  };

  const cancelCheckout = async (): Promise<void> => {
    if (!checkoutId) {
      setErrorMessage('취소할 체크아웃 ID가 없습니다.');
      return;
    }

    const result = await callApi(
      'cancel',
      'Cancel Checkout',
      'POST',
      `/checkout-sessions/${checkoutId}/cancel`,
    );

    if (result?.ok) {
      updateStateFromCheckout(result.body);
    }
  };

  const openWellKnownPopup = (): void => {
    const normalizedDomain = normalizeDomain(capabilityDomain);
    const query = normalizedDomain ? `?domain=${encodeURIComponent(normalizedDomain)}` : '';
    const url = `${apiBaseUrl.replace(/\/$/u, '')}/.well-known/ucp${query}`;
    const popup = window.open(
      url,
      'ucp-well-known',
      'width=980,height=760,menubar=no,toolbar=no,location=yes,status=yes,resizable=yes,scrollbars=yes',
    );
    if (!popup) {
      setErrorMessage('팝업이 차단되었습니다. 브라우저에서 팝업 허용 후 다시 시도하세요.');
    }
  };

  const resetAllData = (): void => {
    if (busyActionId) {
      setErrorMessage('요청 실행 중에는 초기화할 수 없습니다.');
      return;
    }

    setApiBaseUrl(DEFAULT_API_BASE_URL);
    setCapabilityDomain(DEFAULT_CAPABILITY_DOMAIN);
    setSimulationSecret(DEFAULT_SIMULATION_SECRET);
    setErrorMessage('');
    setActivity([]);
    setOpenedLogId(null);
    setDiscovery(null);
    setCheckout(null);
    setOrder(null);
    setActiveSceneActionId(null);
  };

  const actionDisabled = busyActionId !== null;
  const latestActivity = activity[0] ?? null;
  const historyActivities = activity.slice(1);
  const activeScene = getSceneByAction(activeSceneActionId);

  const actions: DashboardAction[] = [
    {
      id: 'discover',
      label: '1. Discovery',
      tone: 'primary',
      disabled: actionDisabled,
      onClick: discover,
    },
    {
      id: 'create',
      label: '2. Create Checkout',
      tone: 'primary',
      disabled: actionDisabled,
      onClick: createCheckout,
    },
    {
      id: 'add-items',
      label: '3. Add Items',
      tone: 'neutral',
      disabled: actionDisabled || !checkoutId,
      onClick: addItems,
    },
    {
      id: 'discount',
      label: '4. Apply Discount',
      tone: 'neutral',
      disabled: actionDisabled || !checkoutId,
      onClick: applyDiscount,
    },
    {
      id: 'fulfillment-trigger',
      label: '5. Trigger Fulfillment',
      tone: 'neutral',
      disabled: actionDisabled || !checkoutId,
      onClick: triggerFulfillment,
    },
    {
      id: 'destination',
      label: '6. Select Destination',
      tone: 'neutral',
      disabled: actionDisabled || !checkoutId,
      onClick: selectDestination,
    },
    {
      id: 'option',
      label: '7. Select Option',
      tone: 'neutral',
      disabled: actionDisabled || !checkoutId,
      onClick: selectOption,
    },
    {
      id: 'complete',
      label: '8. Complete Checkout',
      tone: 'primary',
      disabled: actionDisabled || !checkoutId,
      onClick: completeCheckout,
    },
    {
      id: 'refresh-checkout',
      label: 'Refresh Checkout',
      tone: 'neutral',
      disabled: actionDisabled || !checkoutId,
      onClick: refreshCheckout,
    },
    {
      id: 'refresh-order',
      label: 'Refresh Order',
      tone: 'neutral',
      disabled: actionDisabled || !orderId,
      onClick: refreshOrder,
    },
    {
      id: 'simulate',
      label: 'Simulate Shipping',
      tone: 'neutral',
      disabled: actionDisabled || !orderId,
      onClick: simulateShipping,
    },
    {
      id: 'cancel',
      label: 'Cancel Checkout',
      tone: 'danger',
      disabled: actionDisabled || !checkoutId,
      onClick: cancelCheckout,
    },
  ];

  return (
    <main className="page">
      <header className="hero">
        <div className="hero-head">
          <p className="chip">UCP FLOW</p>
          <div className="hero-options">
            <button className="option-btn" type="button" onClick={openWellKnownPopup}>
              OPEN .WELL-KNOWN/UCP
            </button>
            <button
              className="option-btn danger"
              type="button"
              onClick={resetAllData}
              disabled={actionDisabled}
            >
              RESET DATA
            </button>
          </div>
        </div>
        <h1>Flower Shop Action Dashboard</h1>
        <p className="subtitle">
          버튼으로 UCP 액션을 실행하고, 단계별 고객/상점 관점 스토리를 함께 확인합니다.
        </p>
      </header>

      <section className="perspective-strip">
        <div className="story-head">
          <p className="story-chip">STEP STORYBOARD</p>
          <h2>{activeScene.step}</h2>
          <small>{busyActionId ? '현재 요청 실행 중' : '마지막 실행 단계 기준'}</small>
        </div>
        <article className="perspective-card customer">
          <div className="perspective-head">
            <p className="perspective-chip">CUSTOMER VIEW</p>
            <h2>{activeScene.customer.title}</h2>
          </div>
          <div className="perspective-visual" aria-hidden="true">
            {activeScene.customer.visual}
          </div>
          <p className="perspective-copy">{activeScene.customer.description}</p>
        </article>
        <article className="perspective-card merchant">
          <div className="perspective-head">
            <p className="perspective-chip">MERCHANT VIEW</p>
            <h2>{activeScene.merchant.title}</h2>
          </div>
          <div className="perspective-visual" aria-hidden="true">
            {activeScene.merchant.visual}
          </div>
          <p className="perspective-copy">{activeScene.merchant.description}</p>
        </article>
      </section>

      <section className="top-cards">
        <article>
          <h2>Checkout</h2>
          <p>{checkoutId ?? '없음'}</p>
          <small>{checkoutStatus}</small>
        </article>
        <article>
          <h2>Order</h2>
          <p>{orderId ?? '없음'}</p>
          <small>{order ? '연결됨' : '대기'}</small>
        </article>
        <article>
          <h2>Total (USD cents)</h2>
          <p>{totalAmount ?? '-'}</p>
          <small>{busyActionId ? `${busyActionId} 실행 중` : '대기 중'}</small>
        </article>
      </section>

      <section className="layout">
        <aside className="panel controls">
          <h3>환경 설정</h3>
          <label>
            API Base URL
            <input
              value={apiBaseUrl}
              onChange={(event) => setApiBaseUrl(event.target.value)}
              placeholder="http://localhost:8182"
            />
          </label>
          <label>
            Capability Domain
            <input
              value={capabilityDomain}
              onChange={(event) => setCapabilityDomain(event.target.value)}
              placeholder="food.devpig.net"
            />
          </label>
          <label>
            Simulation Secret
            <input
              value={simulationSecret}
              onChange={(event) => setSimulationSecret(event.target.value)}
              placeholder="super-secret-sim-key"
            />
          </label>

          {errorMessage && <p className="error">{errorMessage}</p>}

          <div className="actions">
            {actions.map((action) => (
              <button
                key={action.id}
                className={`action-btn ${action.tone}`}
                onClick={() => {
                  void action.onClick();
                }}
                disabled={action.disabled}
              >
                {action.label}
              </button>
            ))}
          </div>
        </aside>

        <section className="panel log-panel">
          <h3>실행 로그</h3>
          {!latestActivity && <p className="empty">아직 로그가 없습니다.</p>}
          {latestActivity && (
            <article className="latest-log">
              <div className="latest-log-head">
                <strong>{latestActivity.action}</strong>
                <span>{latestActivity.at}</span>
                <span className={latestActivity.ok ? 'ok' : 'fail'}>
                  {latestActivity.status === 0 ? 'ERR' : latestActivity.status}
                </span>
              </div>
              <p className="latest-log-note">{latestActivity.note}</p>
              <pre>{JSON.stringify(latestActivity.detail, null, 2)}</pre>
            </article>
          )}

          {historyActivities.length > 0 && (
            <div className="log-table">
              {historyActivities.map((entry) => {
                const opened = openedLogId === entry.id;
                return (
                  <div key={entry.id} className="log-row">
                    <div className="log-row-summary">
                      <span>{entry.at}</span>
                      <span>{entry.action}</span>
                      <span className={entry.ok ? 'ok' : 'fail'}>
                        {entry.status === 0 ? 'ERR' : entry.status}
                      </span>
                      <span>{entry.note}</span>
                    </div>
                    <button
                      className="view-log-btn"
                      onClick={() => setOpenedLogId(opened ? null : entry.id)}
                      type="button"
                    >
                      VIEW LOG
                    </button>
                    {opened && <pre className="log-detail">{JSON.stringify(entry.detail, null, 2)}</pre>}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
