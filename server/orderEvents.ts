import { EventEmitter } from 'node:events';
import { eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { orders, type OrderStatus, type StatusHistoryEntry } from '../src/db/schema.ts';

export const orderEventBus = new EventEmitter();
orderEventBus.setMaxListeners(100);

const LIFECYCLE_STEPS: Array<{ status: OrderStatus; delayMs: number; note: string }> = [
  { status: 'ACCEPTED', delayMs: 8000, note: 'Restaurant accepted your order and assigned a kitchen ticket.' },
  { status: 'PREPARING', delayMs: 14000, note: 'Chefs are preparing your dishes fresh.' },
  { status: 'OUT_FOR_DELIVERY', delayMs: 16000, note: 'Delivery partner picked up your order and is en route.' },
  { status: 'DELIVERED', delayMs: 18000, note: 'Order delivered. Enjoy your meal!' },
];

const activeTimers = new Map<string, NodeJS.Timeout[]>();

export function cancelOrderSimulation(orderId: string): void {
  const timers = activeTimers.get(orderId);
  if (timers) {
    for (const t of timers) clearTimeout(t);
    activeTimers.delete(orderId);
  }
}

export function scheduleOrderSimulation(orderId: string): void {
  cancelOrderSimulation(orderId);
  const timers: NodeJS.Timeout[] = [];
  let cumulativeDelay = 0;

  for (const step of LIFECYCLE_STEPS) {
    cumulativeDelay += step.delayMs;
    const timer = setTimeout(async () => {
      try {
        const rows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
        const current = rows[0];
        if (!current || current.status === 'CANCELLED' || current.status === 'DELIVERED') {
          cancelOrderSimulation(orderId);
          return;
        }
        const entry: StatusHistoryEntry = {
          status: step.status,
          at: new Date().toISOString(),
          note: step.note,
        };
        const updatedHistory = [...(Array.isArray(current.statusHistory) ? current.statusHistory : []), entry];
        const [updated] = await db
          .update(orders)
          .set({
            status: step.status,
            statusHistory: updatedHistory,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, orderId))
          .returning();

        if (updated) {
          orderEventBus.emit(`order:${orderId}`, updated);
        }
        if (step.status === 'DELIVERED') {
          cancelOrderSimulation(orderId);
        }
      } catch (err) {
        console.error('Order lifecycle simulation tick failed:', orderId, err);
      }
    }, cumulativeDelay);
    timer.unref?.();
    timers.push(timer);
  }

  activeTimers.set(orderId, timers);
}
