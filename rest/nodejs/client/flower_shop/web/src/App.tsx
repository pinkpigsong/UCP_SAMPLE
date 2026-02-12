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
}

interface DashboardAction {
  id: string;
  label: string;
  tone: 'primary' | 'neutral' | 'danger';
  disabled: boolean;
  onClick: () => Promise<void>;
}

const DEFAULT_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8182';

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

function JsonPane({title, data}: {title: string; data: JsonValue | null}) {
  return (
    <article className="json-pane">
      <header>{title}</header>
      <pre>{data ? JSON.stringify(data, null, 2) : '아직 데이터가 없습니다.'}</pre>
    </article>
  );
}

export default function App() {
  const [apiBaseUrl, setApiBaseUrl] = useState(DEFAULT_API_BASE_URL);
  const [simulationSecret, setSimulationSecret] = useState('super-secret-sim-key');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [discovery, setDiscovery] = useState<JsonValue | null>(null);
  const [checkout, setCheckout] = useState<Record<string, JsonValue> | null>(null);
  const [order, setOrder] = useState<Record<string, JsonValue> | null>(null);
  const [lastResponse, setLastResponse] = useState<JsonValue | null>(null);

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
  ): void => {
    const entry: ActivityEntry = {
      id: crypto.randomUUID(),
      at: nowLabel(),
      action,
      status,
      ok,
      note,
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
      headers['UCP-Agent'] = 'profile="https://agent.example/profile"';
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

      setLastResponse(parsed);
      pushActivity(actionLabel, response.status, response.ok, response.ok ? 'OK' : '실패');

      if (!response.ok) {
        setErrorMessage(`${actionLabel} 실패 (${response.status})`);
      }

      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setErrorMessage(`${actionLabel} 네트워크 오류: ${message}`);
      pushActivity(actionLabel, 0, false, message);
      return null;
    } finally {
      setBusyActionId(null);
    }
  };

  const discover = async (): Promise<void> => {
    const result = await callApi('discover', 'Discovery', 'GET', '/.well-known/ucp');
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

    const base = buildBaseUpdatePayload(checkout);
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

    const base = buildBaseUpdatePayload(checkout);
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

    const base = buildBaseUpdatePayload(checkout);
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

    const base = buildBaseUpdatePayload(checkout);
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

    const base = buildBaseUpdatePayload(checkout);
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

  const actionDisabled = busyActionId !== null;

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
        <p className="chip">UCP FLOW</p>
        <h1>Flower Shop Action Dashboard</h1>
        <p className="subtitle">
          버튼으로 UCP 액션을 실행하고, 상태와 API 응답을 한 화면에서 확인합니다.
        </p>
      </header>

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
          <div className="log-table">
            {activity.length === 0 && <p className="empty">아직 로그가 없습니다.</p>}
            {activity.map((entry) => (
              <div key={entry.id} className="log-row">
                <span>{entry.at}</span>
                <span>{entry.action}</span>
                <span className={entry.ok ? 'ok' : 'fail'}>
                  {entry.status === 0 ? 'ERR' : entry.status}
                </span>
                <span>{entry.note}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel json-grid">
          <JsonPane title="Discovery Response" data={discovery} />
          <JsonPane title="Checkout Response" data={checkout} />
          <JsonPane title="Order Response" data={order} />
          <JsonPane title="Last Raw Response" data={lastResponse} />
        </section>
      </section>
    </main>
  );
}
