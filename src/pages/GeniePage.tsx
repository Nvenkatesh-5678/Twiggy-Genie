import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Minus,
  PieChart,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MacroBar, NutritionModal } from '../components/NutritionModal.tsx';
import { SafeText } from '../components/SafeText.tsx';
import { apiFetch, streamGenieChat } from '../lib/api.ts';
import { aggregateCartNutrition } from '../lib/nutrition.ts';
import type {
  CartState,
  ChatMessage,
  OrderConfirmationPreview,
  OrderRecord,
  ToolTraceEntry,
  UserProfile,
} from '../types.ts';

interface GeniePageProps {
  user: UserProfile | null;
  cart: CartState | null;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
  onCartUpdated: (cart: CartState) => void;
  onOrderPlaced: (order: OrderRecord) => void;
  onRequireAuth: () => void;
}

const STARTER_PROMPTS = [
  'Order something spicy under 300 in 30 minutes',
  'Get me a light Jain lunch',
  'I want prawn curry',
  'Something nice',
  'Order 10 paneer biryanis for the office',
  'Order from Dosa Junction 7',
];

export const GeniePage: React.FC<GeniePageProps> = ({
  user,
  cart,
  initialPrompt,
  onClearInitialPrompt,
  onCartUpdated,
  onOrderPlaced,
  onRequireAuth,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState('');
  const [streamingTools, setStreamingTools] = useState<ToolTraceEntry[]>([]);
  const [expandedTraceIds, setExpandedTraceIds] = useState<Set<string>>(new Set());
  const [activePreview, setActivePreview] = useState<OrderConfirmationPreview | null>(null);
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nutritionOpen, setNutritionOpen] = useState(false);

  const cartNutrition = useMemo(() => {
    if (!cart || cart.items.length === 0) return null;
    return aggregateCartNutrition(
      cart.items.map((item) => ({
        id: item.dishId,
        name: item.dishName,
        vegType: item.vegType,
        jainFriendly: item.jainFriendly,
        spiceLevel: item.spiceLevel,
        allergens: item.allergens,
        price: item.unitPrice,
        quantity: item.quantity,
      }))
    );
  }, [cart]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText, streamingTools, activePreview]);

  useEffect(() => {
    if (initialPrompt && user && !sending) {
      const prompt = initialPrompt;
      onClearInitialPrompt?.();
      sendMessage(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt, user]);

  const toggleTrace = (id: string) => {
    setExpandedTraceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const sendMessage = async (textToSend?: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const text = (textToSend ?? input).trim();
    if (!text || sending) return;

    setInput('');
    setError(null);
    setSending(true);
    setStatusText('Sending to Genie...');
    setStreamingText('');
    setStreamingTools([]);

    const userMsg: ChatMessage = {
      id: `local_${Date.now()}`,
      role: 'user',
      text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    let finalError: string | null = null;

    await streamGenieChat(text, sessionId, {
      onSession: (sid) => setSessionId(sid),
      onStatus: (status) => setStatusText(status),
      onTool: (entry) => setStreamingTools((prev) => [...prev, entry]),
      onDelta: (delta) => setStreamingText((prev) => prev + delta),
      onDone: ({ sessionId: sid, message, cart: updatedCart }) => {
        setSessionId(sid);
        setMessages((prev) => [...prev, message]);
        if (updatedCart && typeof updatedCart === 'object') {
          onCartUpdated(updatedCart as CartState);
        }
        if (message.confirmation) {
          setActivePreview(message.confirmation);
          setHighValueChecked(false);
        }
      },
      onError: (errMsg) => {
        finalError = errMsg;
      },
    });

    if (finalError) {
      setError(finalError);
    }
    setSending(false);
    setStatusText(null);
    setStreamingText('');
    setStreamingTools([]);
  };

  const handleQtyChange = async (itemId: number, nextQty: number) => {
    if (!user) return;
    setCartBusy(true);
    setError(null);
    try {
      const updated = await apiFetch<CartState>(
        `/api/cart/items/${itemId}`,
        {
          method: 'PUT',
          body: JSON.stringify({ quantity: nextQty }),
        },
        { requireAuth: true }
      );
      onCartUpdated(updated);
      setActivePreview(null); // Cart changed -> invalidate preview token in UI too
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update cart item.');
    } finally {
      setCartBusy(false);
    }
  };

  const handleClearCart = async () => {
    if (!user) return;
    setCartBusy(true);
    setError(null);
    try {
      const updated = await apiFetch<CartState>('/api/cart', { method: 'DELETE' }, { requireAuth: true });
      onCartUpdated(updated);
      setActivePreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear cart.');
    } finally {
      setCartBusy(false);
    }
  };

  const handlePreviewOrder = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setCartBusy(true);
    setError(null);
    try {
      const preview = await apiFetch<OrderConfirmationPreview>(
        '/api/orders/preview',
        { method: 'POST', body: JSON.stringify({}) },
        { requireAuth: true }
      );
      setActivePreview(preview);
      setHighValueChecked(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not preview order.');
    } finally {
      setCartBusy(false);
    }
  };

  const handleConfirmPlaceOrder = async (preview: OrderConfirmationPreview) => {
    if (!user) return;
    if (preview.requiresHighValueReapproval && !highValueChecked) {
      setError('Please check the high-value approval box for orders over ₹2,000.');
      return;
    }
    setCartBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ order: OrderRecord }>(
        '/api/orders',
        {
          method: 'POST',
          body: JSON.stringify({
            confirmation_id: preview.confirmationId,
            high_value_approved: preview.requiresHighValueReapproval ? highValueChecked : false,
          }),
        },
        { requireAuth: true }
      );
      setActivePreview(null);
      setHighValueChecked(false);
      const freshCart = await apiFetch<CartState>('/api/cart', {}, { requireAuth: true });
      onCartUpdated(freshCart);
      onOrderPlaced(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place order.');
    } finally {
      setCartBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Genie Chat Workspace */}
        <section className="lg:col-span-8 bg-surface border border-line rounded-xl flex flex-col min-h-[620px] max-h-[calc(100vh-120px)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-brand shrink-0" />
              <div className="min-w-0">
                <h1 className="text-[16px] font-semibold text-ink leading-tight">
                  Genie Assistant
                </h1>
                <p className="text-[12px] text-ink-muted truncate">
                  {user
                    ? `${user.city} · ${user.diet} · ${user.allergens.length ? `no ${user.allergens.join(', ')}` : 'no allergen blocks'}${user.defaultBudget ? ` · budget ₹${user.defaultBudget}` : ''}`
                    : 'Sign in to order with personalized MCP guardrails'}
                </p>
              </div>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setSessionId(undefined);
                  setActivePreview(null);
                }}
                className="text-[12px] font-medium text-ink-muted hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
              >
                New chat
              </button>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
            {messages.length === 0 && !sending && (
              <div className="py-8 max-w-xl">
                <h2 className="text-[22px] font-semibold text-ink tracking-tight">
                  What are you craving today?
                </h2>
                <p className="text-[14px] text-ink-muted mt-1.5 leading-relaxed">
                  Genie calls the same 8 MCP tools used by external assistants. Every allergen,
                  diet, budget, and confirmation check runs on the backend.
                </p>
                {!user ? (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="mt-5 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-[14px] font-medium cursor-pointer"
                  >
                    Sign in to start chatting
                  </button>
                ) : (
                  <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {STARTER_PROMPTS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => sendMessage(p)}
                        className="text-left px-3.5 py-2.5 rounded-lg border border-line bg-canvas hover:border-brand/50 hover:bg-brand-soft/40 text-[13px] text-ink transition-colors cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] px-4 py-2.5 rounded-xl bg-ink text-white text-[14px] leading-relaxed">
                    {msg.text}
                  </div>
                ) : (
                  <div className="w-full max-w-[95%] space-y-2.5">
                    {/* Tool Trace Accordion */}
                    {msg.toolTrace && msg.toolTrace.length > 0 && (
                      <div className="border border-line rounded-lg bg-canvas overflow-hidden">
                        <button
                          type="button"
                          onClick={() => toggleTrace(msg.id)}
                          className="w-full px-3.5 py-2 flex items-center justify-between text-[12px] font-mono text-ink-muted hover:text-ink cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            {expandedTraceIds.has(msg.id) ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                            MCP tool trace ({msg.toolTrace.length} call
                            {msg.toolTrace.length === 1 ? '' : 's'})
                          </span>
                          <span className="tabular-nums">
                            {msg.toolTrace.reduce((s, t) => s + t.durationMs, 0)} ms
                          </span>
                        </button>
                        {expandedTraceIds.has(msg.id) && (
                          <div className="border-t border-line divide-y divide-line px-3.5 py-1">
                            {msg.toolTrace.map((t, idx) => (
                              <div key={idx} className="py-2 text-[12px]">
                                <div className="flex items-center justify-between gap-2 font-mono">
                                  <span className={t.ok ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                                    {t.tool}
                                  </span>
                                  <span className="text-ink-muted tabular-nums">{t.durationMs} ms</span>
                                </div>
                                <p className="text-ink-muted mt-0.5">{t.summary}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {msg.guardrailNote && (
                      <div className="px-3.5 py-2 rounded-lg border border-amber-200 bg-amber-50 text-[12px] text-amber-900 flex items-start gap-2">
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{msg.guardrailNote}</span>
                      </div>
                    )}

                    <div className="px-1">
                      <SafeText text={msg.text} />
                    </div>
                  </div>
                )}
              </div>
            ))}

            {/* Live streaming state */}
            {sending && (
              <div className="space-y-2.5">
                {streamingTools.length > 0 && (
                  <div className="border border-line rounded-lg bg-canvas px-3.5 py-2 space-y-1">
                    {streamingTools.map((t, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-[12px] font-mono"
                      >
                        <span className={t.ok ? 'text-emerald-700' : 'text-red-700'}>
                          {t.tool} · {t.summary}
                        </span>
                        <span className="text-ink-muted tabular-nums">{t.durationMs} ms</span>
                      </div>
                    ))}
                  </div>
                )}
                {streamingText ? (
                  <SafeText text={streamingText} />
                ) : (
                  <p className="text-[13px] text-ink-muted font-mono">
                    {statusText ?? 'Thinking...'}
                  </p>
                )}
              </div>
            )}

            {/* Confirmation Preview Card */}
            {activePreview && (
              <div className="border border-brand/40 bg-brand-soft/45 rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-brand">
                      <ShieldCheck className="w-4 h-4" />
                      Confirm your order
                    </div>
                    <h3 className="text-[17px] font-semibold text-ink mt-0.5">
                      {activePreview.restaurantName}
                    </h3>
                    <p className="text-[12px] text-ink-muted">
                      Deliver to {activePreview.deliveryAddress} · {activePreview.etaMinutes} min ETA
                      {activePreview.etaIsApproximate ? ' (approx)' : ''}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted">
                    {activePreview.confirmationId.slice(0, 12)}…
                  </span>
                </div>

                <div className="divide-y divide-brand/15 text-[13px]">
                  {activePreview.items.map((item) => (
                    <div key={item.dishId} className="py-1.5 flex justify-between gap-2">
                      <span className="text-ink">
                        {item.quantity}× {item.dishName}
                      </span>
                      <span className="font-mono tabular-nums text-ink">₹{item.lineTotal}</span>
                    </div>
                  ))}
                  <div className="pt-2 space-y-1 text-[12px] text-ink-muted font-mono tabular-nums">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>₹{activePreview.subtotal}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivery fee</span>
                      <span>{activePreview.deliveryFee === 0 ? 'FREE' : `₹${activePreview.deliveryFee}`}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>GST (5%)</span>
                      <span>₹{activePreview.gst}</span>
                    </div>
                    <div className="flex justify-between text-[14px] font-semibold text-ink pt-1 border-t border-brand/20">
                      <span>Total to pay</span>
                      <span>₹{activePreview.total}</span>
                    </div>
                  </div>
                </div>

                {activePreview.requiresHighValueReapproval && (
                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-amber-300 bg-amber-50 text-[12px] text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={highValueChecked}
                      onChange={(e) => setHighValueChecked(e.target.checked)}
                      className="mt-0.5 accent-brand"
                    />
                    <span>
                      This order exceeds ₹2,000 (₹{activePreview.total}). I explicitly approve
                      placing this high-value order.
                    </span>
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={cartBusy || (activePreview.requiresHighValueReapproval && !highValueChecked)}
                    onClick={() => handleConfirmPlaceOrder(activePreview)}
                    className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-[13px] font-medium cursor-pointer disabled:opacity-45"
                  >
                    {cartBusy ? 'Placing order...' : `Approve & place order · ₹${activePreview.total}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePreview(null)}
                    className="px-3.5 py-2 rounded-lg border border-line bg-surface hover:bg-surface-muted text-[13px] text-ink cursor-pointer"
                  >
                    Cancel preview
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-[13px] text-red-800">
                {error}
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Chat Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3.5 border-t border-line bg-surface flex items-center gap-2.5 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder={
                user
                  ? 'Ask Genie to search, add dishes, preview totals, or track an order...'
                  : 'Sign in to chat with Genie...'
              }
              className="flex-1 px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-[14px] focus:outline-none focus:border-brand disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-brand hover:bg-brand-hover text-white transition-colors cursor-pointer disabled:opacity-45 shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* RIGHT: Live Cart Panel */}
        <aside className="lg:col-span-4 bg-surface border border-line rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-brand" />
              <h2 className="text-[16px] font-semibold text-ink">Live Cart</h2>
            </div>
            {cart && cart.items.length > 0 && (
              <button
                type="button"
                disabled={cartBusy}
                onClick={handleClearCart}
                className="text-[12px] text-ink-muted hover:text-red-700 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {!user ? (
            <div className="py-8 text-center">
              <p className="text-[14px] text-ink-muted">Sign in to keep a synced cart and place orders.</p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="mt-4 px-4 py-2 rounded-lg bg-ink text-white text-[13px] font-medium cursor-pointer"
              >
                Sign in
              </button>
            </div>
          ) : !cart || cart.items.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-[14px] font-medium text-ink">Your cart is empty</p>
              <p className="text-[13px] text-ink-muted mt-1">
                Ask Genie to find dishes or add items from any open restaurant.
              </p>
            </div>
          ) : (
            <>
              {cart.restaurant && (
                <div>
                  <p className="text-[14px] font-semibold text-ink">{cart.restaurant.name}</p>
                  <p className="text-[12px] text-ink-muted font-mono tabular-nums inline-flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3" />
                    {cart.etaMinutes} min ETA{cart.etaIsApproximate ? ' (approx)' : ''} ·{' '}
                    {cart.distanceKm} km
                  </p>
                </div>
              )}

              <div className="divide-y divide-line">
                {cart.items.map((item) => (
                  <div key={item.itemId} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-ink leading-snug">{item.dishName}</p>
                      <p className="text-[12px] font-mono tabular-nums text-ink-muted mt-0.5">
                        ₹{item.unitPrice} each
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className="font-mono text-[13px] font-medium text-ink tabular-nums">
                        ₹{item.lineTotal}
                      </span>
                      <div className="inline-flex items-center border border-line rounded-md bg-canvas">
                        <button
                          type="button"
                          disabled={cartBusy}
                          onClick={() => handleQtyChange(item.itemId, item.quantity - 1)}
                          className="p-1 text-ink-muted hover:text-ink cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          {item.quantity === 1 ? (
                            <Trash2 className="w-3 h-3" />
                          ) : (
                            <Minus className="w-3 h-3" />
                          )}
                        </button>
                        <span className="px-2 font-mono text-[12px] tabular-nums text-ink">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={cartBusy}
                          onClick={() => handleQtyChange(item.itemId, item.quantity + 1)}
                          className="p-1 text-ink-muted hover:text-ink cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Cart Nutrition & Macro Summary */}
              {cartNutrition && (
                <div className="pt-3 border-t border-line space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-ink">
                      Est. cart macros{' '}
                      <span className="font-mono tabular-nums text-ink-muted">
                        · {cartNutrition.totals.calories} kcal
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setNutritionOpen(true)}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-brand hover:underline cursor-pointer shrink-0"
                    >
                      <PieChart className="w-3.5 h-3.5" />
                      Charts
                    </button>
                  </div>
                  <MacroBar macros={cartNutrition.totals} compact />
                </div>
              )}

              <div className="pt-3 border-t border-line space-y-1.5 text-[13px] font-mono tabular-nums">
                <div className="flex justify-between text-ink-muted">
                  <span>Subtotal</span>
                  <span>₹{cart.subtotal}</span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>Delivery</span>
                  <span>{cart.deliveryFee === 0 ? 'FREE' : `₹${cart.deliveryFee}`}</span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>GST (5%)</span>
                  <span>₹{cart.gst}</span>
                </div>
                <div className="flex justify-between text-[15px] font-semibold text-ink pt-2 border-t border-line">
                  <span>Total</span>
                  <span>₹{cart.total}</span>
                </div>
              </div>

              {cart.warnings.length > 0 && (
                <div className="px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 text-[12px] text-amber-900 space-y-1">
                  {cart.warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={cartBusy}
                onClick={handlePreviewOrder}
                className="w-full py-2.5 px-4 rounded-lg bg-brand hover:bg-brand-hover text-white text-[14px] font-medium transition-colors cursor-pointer disabled:opacity-45"
              >
                Preview & confirm order
              </button>

              <p className="text-[11px] text-ink-muted leading-snug">{cart.allergenNotice}</p>
            </>
          )}
        </aside>
      </div>

      {cartNutrition && (
        <NutritionModal
          open={nutritionOpen}
          onClose={() => setNutritionOpen(false)}
          title={cart?.restaurant ? `${cart.restaurant.name} cart` : 'Cart nutrition breakdown'}
          subtitle={`${cart?.itemCount ?? 0} item${cart?.itemCount === 1 ? '' : 's'}`}
          cartAggregate={cartNutrition}
        />
      )}
    </div>
  );
};
