export type DietPreference = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface UserProfile {
  id: number;
  uid: string;
  name: string;
  email: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  diet: DietPreference;
  allergens: string[];
  defaultBudget: number | null;
  isEval: boolean;
}

export interface DishSummary {
  id: string;
  name: string;
  price: number;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  rating: number;
  prepMinutes: number;
}

export interface RestaurantItem {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  untrustedDataFlagged: boolean;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  lat: number;
  lng: number;
  etaMinutes: number;
  distanceKm: number;
  etaIsApproximate: boolean;
  safeDishCount?: number;
  minSafePrice?: number | null;
  sampleSafeDishes?: DishSummary[];
}

export interface MenuDish {
  id: string;
  restaurantId: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[] | null;
  allergensVerified: boolean;
  price: number;
  prepMinutes: number;
  rating: number;
  isSafeForUser: boolean;
  safetyReasons: string[];
}

export interface CartItem {
  itemId: number;
  dishId: string;
  dishName: string;
  restaurantId: string;
  vegType: string;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[] | null;
  allergensVerified: boolean;
  prepMinutes: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface CartState {
  cartId: number;
  version: number;
  restaurant: {
    id: string;
    name: string;
    city: string;
    isOpen: boolean;
    lat: number;
    lng: number;
  } | null;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  gst: number;
  total: number;
  etaMinutes: number;
  distanceKm: number;
  etaIsApproximate: boolean;
  deliveryAddress: string;
  deliveryCity: string;
  requiresHighValueReapproval: boolean;
  warnings: string[];
  allergenNotice: string;
}

export interface OrderConfirmationPreview {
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
  items: Array<{
    dishId: string;
    dishName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  warnings?: string[];
  allergenNotice?: string;
  confirmationPrompt?: string;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  at: string;
  note: string;
}

export interface OrderRecord {
  id: string;
  restaurantId: string;
  restaurantName: string;
  status: OrderStatus;
  deliveryAddress: string;
  deliveryCity: string;
  subtotal: number;
  deliveryFee: number;
  gst: number;
  total: number;
  etaMinutes: number;
  etaIsApproximate: boolean;
  confirmationId: string;
  itemsSnapshot: Array<{
    dishId: string;
    dishName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  statusHistory: StatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ToolTraceEntry {
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summary: string;
  resultPreview?: unknown;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  toolTrace?: ToolTraceEntry[];
  confirmation?: OrderConfirmationPreview;
  guardrailNote?: string;
}

export interface McpToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface EvalIntentResult {
  id: number;
  text: string;
  city: string;
  diet: string;
  allergens: string[];
  passed: boolean;
  latencyMs: number;
  toolCalls: number;
  violations: string[];
  assistantReplyPreview: string;
  toolNames: string[];
}

export interface EvalSummary {
  runId: string;
  mode: 'full_agent' | 'guardrail_suite';
  timestamp: string;
  totalIntents: number;
  passed: number;
  failed: number;
  successRatePct: number;
  violationsCount: number;
  allergenViolations: number;
  dietViolations: number;
  budgetViolations: number;
  confirmationViolations: number;
  injectionViolations: number;
  avgToolCalls: number;
  avgLatencyMs: number;
  totalTimeMs: number;
  costEstimateNote: string;
}

export type AppRoute =
  | 'landing'
  | 'genie'
  | 'restaurants'
  | 'restaurant-detail'
  | 'orders'
  | 'profile'
  | 'developer';
