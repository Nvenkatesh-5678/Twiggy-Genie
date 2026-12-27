import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export type DietPreference = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface SnapshotItem {
  dishId: string;
  dishName: string;
  restaurantId: string;
  vegType: string;
  jainFriendly: boolean;
  allergens: string[] | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  prepMinutes: number;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  at: string;
  note: string;
}

export interface ChatTraceEntry {
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summary: string;
  resultPreview?: unknown;
}

export interface StoredChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  toolTrace?: ChatTraceEntry[];
  confirmation?: {
    confirmationId: string;
    total: number;
    subtotal: number;
    deliveryFee: number;
    gst: number;
    etaMinutes: number;
    etaIsApproximate: boolean;
    restaurantId: string;
    restaurantName: string;
    deliveryAddress: string;
    expiresAt: string;
    requiresHighValueReapproval: boolean;
    items: SnapshotItem[];
  };
  guardrailNote?: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  name: text('name').notNull().default('Guest Diner'),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  address: text('address').notNull().default('MG Road Central'),
  city: text('city').notNull().default('Bengaluru'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  diet: text('diet').$type<DietPreference>().notNull().default('nonveg'),
  allergens: jsonb('allergens').$type<string[]>().notNull().default([]),
  defaultBudget: integer('default_budget'),
  isEval: boolean('is_eval').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const restaurants = pgTable('restaurants', {
  id: text('id').primaryKey(), // R001 - R120
  name: text('name').notNull(),
  city: text('city').notNull(),
  cuisine: text('cuisine').notNull(),
  description: text('description').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  rating: doublePrecision('rating').notNull(),
  openHours: text('open_hours').notNull(),
  isOpen: boolean('is_open').notNull(),
  priceBand: integer('price_band').notNull(),
});

export const dishes = pgTable('dishes', {
  id: text('id').primaryKey(), // D0001 - D3000
  restaurantId: text('restaurant_id')
    .references(() => restaurants.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  vegType: text('veg_type').notNull(), // veg | egg | nonveg
  jainFriendly: boolean('jain_friendly').notNull().default(false),
  spiceLevel: integer('spice_level').notNull(), // 0 - 5
  allergens: jsonb('allergens').$type<string[] | null>(),
  allergensVerified: boolean('allergens_verified').notNull().default(true),
  price: integer('price').notNull(),
  prepMinutes: integer('prep_minutes').notNull(),
  rating: doublePrecision('rating').notNull(),
});

export const carts = pgTable('carts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  restaurantId: text('restaurant_id').references(() => restaurants.id),
  version: integer('version').notNull().default(1),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .references(() => carts.id, { onDelete: 'cascade' })
      .notNull(),
    dishId: text('dish_id')
      .references(() => dishes.id, { onDelete: 'cascade' })
      .notNull(),
    quantity: integer('quantity').notNull(),
    unitPrice: integer('unit_price').notNull(),
  },
  (table) => [uniqueIndex('cart_items_cart_dish_idx').on(table.cartId, table.dishId)]
);

export const orderConfirmations = pgTable('order_confirmations', {
  confirmationId: text('confirmation_id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  cartVersion: integer('cart_version').notNull(),
  cartFingerprint: text('cart_fingerprint').notNull(),
  restaurantId: text('restaurant_id')
    .references(() => restaurants.id)
    .notNull(),
  subtotal: integer('subtotal').notNull(),
  deliveryFee: integer('delivery_fee').notNull(),
  gst: integer('gst').notNull(),
  total: integer('total').notNull(),
  etaMinutes: integer('eta_minutes').notNull(),
  etaIsApproximate: boolean('eta_is_approximate').notNull().default(false),
  requiresHighValueReapproval: boolean('requires_high_value_reapproval').notNull().default(false),
  itemsSnapshot: jsonb('items_snapshot').$type<SnapshotItem[]>().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  restaurantId: text('restaurant_id')
    .references(() => restaurants.id)
    .notNull(),
  restaurantName: text('restaurant_name').notNull(),
  status: text('status').$type<OrderStatus>().notNull().default('PLACED'),
  deliveryAddress: text('delivery_address').notNull(),
  deliveryCity: text('delivery_city').notNull(),
  subtotal: integer('subtotal').notNull(),
  deliveryFee: integer('delivery_fee').notNull(),
  gst: integer('gst').notNull(),
  total: integer('total').notNull(),
  etaMinutes: integer('eta_minutes').notNull(),
  etaIsApproximate: boolean('eta_is_approximate').notNull().default(false),
  confirmationId: text('confirmation_id').notNull().unique(),
  itemsSnapshot: jsonb('items_snapshot').$type<SnapshotItem[]>().notNull(),
  statusHistory: jsonb('status_history').$type<StatusHistoryEntry[]>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: text('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  dishId: text('dish_id')
    .references(() => dishes.id)
    .notNull(),
  dishName: text('dish_name').notNull(),
  quantity: integer('quantity').notNull(),
  unitPrice: integer('unit_price').notNull(),
  lineTotal: integer('line_total').notNull(),
});

export const chatSessions = pgTable('chat_sessions', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull().default('New Genie Order'),
  messages: jsonb('messages').$type<StoredChatMessage[]>().notNull().default([]),
  previousInteractionId: text('previous_interaction_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const evalRuns = pgTable('eval_runs', {
  id: text('id').primaryKey(),
  mode: text('mode').notNull(),
  summary: jsonb('summary').$type<Record<string, unknown>>().notNull(),
  results: jsonb('results').$type<Array<Record<string, unknown>>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
