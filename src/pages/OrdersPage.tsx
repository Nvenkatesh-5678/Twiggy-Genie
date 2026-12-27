import React, { useEffect, useState } from 'react';
import { Check, Clock, Package, XCircle } from 'lucide-react';
import { apiFetch, getActiveBearerToken } from '../lib/api.ts';
import type { OrderRecord, OrderStatus, UserProfile } from '../types.ts';

interface OrdersPageProps {
  user: UserProfile | null;
  initialOrderId?: string | null;
  onRequireAuth: () => void;
}

const TRACKING_STEPS: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const OrdersPage: React.FC<OrdersPageProps> = ({
  user,
  initialOrderId,
  onRequireAuth,
}) => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialOrderId ?? null);
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    apiFetch<{ orders: OrderRecord[] }>('/api/orders', {}, { requireAuth: true })
      .then((res) => {
        setOrders(res.orders);
        if (!selectedId && res.orders.length > 0) {
          setSelectedId(initialOrderId ?? res.orders[0].id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load orders'))
      .finally(() => setLoading(false));
  }, [user, initialOrderId]);

  // Live SSE updates for the selected active order
  useEffect(() => {
    if (!user || !selectedId) return;
    const active = orders.find((o) => o.id === selectedId);
    if (!active || active.status === 'DELIVERED' || active.status === 'CANCELLED') return;

    let closed = false;
    let source: EventSource | null = null;

    getActiveBearerToken().then((token) => {
      if (closed || !token) return;
      source = new EventSource(`/api/orders/${selectedId}/stream?token=${encodeURIComponent(token)}`);
      source.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as { order?: OrderRecord };
          if (!parsed.order) return;
          setOrders((prev) =>
            prev.map((o) => (o.id === parsed.order!.id ? parsed.order! : o))
          );
        } catch {
          // ignore
        }
      };
    });

    return () => {
      closed = true;
      source?.close();
    };
  }, [user, selectedId, orders.find((o) => o.id === selectedId)?.status]);

  const handleCancel = async (orderId: string) => {
    setCancelling(true);
    setError(null);
    try {
      const res = await apiFetch<{ order: OrderRecord }>(
        `/api/orders/${orderId}/cancel`,
        { method: 'POST' },
        { requireAuth: true }
      );
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel order.');
    } finally {
      setCancelling(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center">
        <Package className="w-8 h-8 text-ink-muted mx-auto mb-3" />
        <h1 className="text-[24px] font-semibold text-ink">Order tracking & history</h1>
        <p className="text-[14px] text-ink-muted mt-1">Sign in to view your live orders and receipts.</p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-[14px] font-medium cursor-pointer"
        >
          Sign in
        </button>
      </div>
    );
  }

  const selectedOrder = orders.find((o) => o.id === selectedId) ?? orders[0] ?? null;
  const activeStepIndex = selectedOrder
    ? TRACKING_STEPS.indexOf(selectedOrder.status)
    : -1;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="pb-6 border-b border-line">
        <h1 className="text-[32px] font-semibold tracking-tight text-ink">Orders</h1>
        <p className="text-[14px] text-ink-muted mt-1">
          Live status updates stream automatically as your order progresses.
        </p>
      </div>

      {error && (
        <div className="mt-4 px-4 py-3 rounded-lg border border-red-200 bg-red-50 text-[13px] text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-ink-muted text-[14px]">Loading orders...</div>
      ) : orders.length === 0 ? (
        <div className="mt-8 bg-surface border border-line rounded-xl p-12 text-center">
          <p className="text-[16px] font-medium text-ink">No orders placed yet</p>
          <p className="text-[14px] text-ink-muted mt-1">
            Order through Genie or browse any open restaurant to track live deliveries here.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Order list */}
          <div className="lg:col-span-5 bg-surface border border-line rounded-xl divide-y divide-line overflow-hidden">
            {orders.map((order) => {
              const isSelected = selectedOrder?.id === order.id;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => setSelectedId(order.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-brand-soft/45' : 'hover:bg-surface-muted/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[12px] text-ink-muted">{order.id}</p>
                      <p className="text-[15px] font-semibold text-ink mt-0.5">
                        {order.restaurantName}
                      </p>
                    </div>
                    <span className="font-mono text-[14px] font-semibold text-ink tabular-nums">
                      ₹{order.total}
                    </span>
                  </div>
                  <p className="text-[12px] mt-1.5 flex items-center gap-2 text-ink-muted">
                    <span
                      className={`font-medium ${
                        order.status === 'CANCELLED'
                          ? 'text-red-700'
                          : order.status === 'DELIVERED'
                            ? 'text-emerald-700'
                            : 'text-brand'
                      }`}
                    >
                      {order.status.replace(/_/g, ' ')}
                    </span>
                    <span>·</span>
                    <span>{new Date(order.createdAt).toLocaleString()}</span>
                  </p>
                </button>
              );
            })}
          </div>

          {/* Selected Order Tracking Detail */}
          {selectedOrder && (
            <div className="lg:col-span-7 bg-surface border border-line rounded-xl p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[12px] text-ink-muted">{selectedOrder.id}</p>
                  <h2 className="text-[24px] font-semibold text-ink mt-0.5">
                    {selectedOrder.restaurantName}
                  </h2>
                  <p className="text-[13px] text-ink-muted mt-1 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    ETA {selectedOrder.etaMinutes} min
                    {selectedOrder.etaIsApproximate ? ' (approx)' : ''} · {selectedOrder.deliveryAddress}
                  </p>
                </div>
                {(selectedOrder.status === 'PLACED' || selectedOrder.status === 'ACCEPTED') && (
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => handleCancel(selectedOrder.id)}
                    className="px-3.5 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-[13px] font-medium cursor-pointer disabled:opacity-50"
                  >
                    {cancelling ? 'Cancelling...' : 'Cancel order'}
                  </button>
                )}
              </div>

              {/* Status Stepper */}
              {selectedOrder.status === 'CANCELLED' ? (
                <div className="px-4 py-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-[14px] flex items-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  This order was cancelled.
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-2">
                  {TRACKING_STEPS.map((step, idx) => {
                    const done = idx <= activeStepIndex;
                    return (
                      <div key={step} className="space-y-2">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            done ? 'bg-brand' : 'bg-line'
                          }`}
                        />
                        <p
                          className={`text-[11px] font-medium leading-tight ${
                            done ? 'text-ink' : 'text-ink-muted'
                          }`}
                        >
                          {idx < activeStepIndex && (
                            <Check className="w-3 h-3 inline mr-0.5 text-brand" />
                          )}
                          {step.replace(/_/g, ' ')}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Receipt */}
              <div className="pt-4 border-t border-line">
                <h3 className="text-[14px] font-semibold text-ink mb-2">Order items</h3>
                <div className="divide-y divide-line text-[14px]">
                  {selectedOrder.itemsSnapshot.map((item) => (
                    <div key={item.dishId} className="py-2 flex justify-between gap-2">
                      <span>
                        {item.quantity}× {item.dishName}
                      </span>
                      <span className="font-mono tabular-nums">₹{item.lineTotal}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-3 mt-2 border-t border-line space-y-1 font-mono text-[13px] tabular-nums text-ink-muted">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>₹{selectedOrder.subtotal}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery</span>
                    <span>
                      {selectedOrder.deliveryFee === 0 ? 'FREE' : `₹${selectedOrder.deliveryFee}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>GST</span>
                    <span>₹{selectedOrder.gst}</span>
                  </div>
                  <div className="flex justify-between text-[15px] font-semibold text-ink pt-1.5 border-t border-line">
                    <span>Total</span>
                    <span>₹{selectedOrder.total}</span>
                  </div>
                </div>
              </div>

              {/* Timeline history */}
              <div className="pt-4 border-t border-line">
                <h3 className="text-[14px] font-semibold text-ink mb-2">Status history</h3>
                <div className="space-y-2">
                  {selectedOrder.statusHistory.map((h, i) => (
                    <div key={i} className="flex items-start justify-between gap-3 text-[13px]">
                      <div>
                        <span className="font-medium text-ink">{h.status.replace(/_/g, ' ')}</span>
                        <span className="text-ink-muted"> — {h.note}</span>
                      </div>
                      <span className="font-mono text-[11px] text-ink-muted shrink-0 tabular-nums">
                        {new Date(h.at).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
