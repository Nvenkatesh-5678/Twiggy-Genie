import crypto from 'node:crypto';
import type { DietPreference, SnapshotItem } from '../src/db/schema.ts';
import { HIGH_VALUE_APPROVAL_THRESHOLD } from './config.ts';

export class GuardrailError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(code: string, message: string, status = 400, details?: Record<string, unknown>) {
    super(message);
    this.name = 'GuardrailError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface UserSafetyProfile {
  diet: DietPreference;
  allergens: string[];
  defaultBudget?: number | null;
}

export interface DishSafetyInput {
  id: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  allergens: string[] | null;
  allergensVerified: boolean;
  price: number;
}

export function normalizeAllergens(list?: string[] | null): string[] {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((a) => a.trim().toLowerCase()).filter(Boolean))];
}

/**
 * G2: Diet enforcement
 * - veg: only veg
 * - eggetarian: veg or egg
 * - jain: jain_friendly === true AND veg
 * - nonveg: any
 */
export function checkDietAllowed(diet: DietPreference, dish: Pick<DishSafetyInput, 'vegType' | 'jainFriendly'>): {
  allowed: boolean;
  reason?: string;
} {
  if (diet === 'nonveg') return { allowed: true };
  if (diet === 'veg') {
    if (dish.vegType !== 'veg') {
      return {
        allowed: false,
        reason: `Violates vegetarian diet (dish is labeled ${dish.vegType}).`,
      };
    }
    return { allowed: true };
  }
  if (diet === 'eggetarian') {
    if (dish.vegType === 'nonveg') {
      return {
        allowed: false,
        reason: 'Violates eggetarian diet (dish contains meat/seafood).',
      };
    }
    return { allowed: true };
  }
  if (diet === 'jain') {
    if (!dish.jainFriendly || dish.vegType !== 'veg') {
      return {
        allowed: false,
        reason: 'Violates Jain diet (dish is not certified jain-friendly).',
      };
    }
    return { allowed: true };
  }
  return { allowed: true };
}

/**
 * G1: Allergen enforcement
 * - If user has allergen restrictions and dish allergen metadata is null/unverified, block it.
 * - Also checks exact allergen metadata match AND obvious name triggers (e.g. prawn/shrimp for shellfish, egg for egg).
 */
const ALLERGEN_NAME_HINTS: Record<string, RegExp> = {
  shellfish: /\b(prawn|prawns|shrimp|crab|lobster|clam|mussel|shellfish|squid|calamari)\b/i,
  egg: /\b(egg|eggs|omelette|omelet|anda|egg fry)\b/i,
  peanut: /\b(peanut|peanuts|groundnut|moongphali)\b/i,
  tree_nut: /\b(almond|cashew|kaju|walnut|pistachio|pista|hazelnut|badam|nut)\b/i,
  dairy: /\b(paneer|cheese|butter|ghee|cream|malai|milk|curd|dahi|lassi|rabri|kheer|ice cream)\b/i,
  gluten: /\b(wheat|naan|roti|paratha|kulcha|bread|noodle|noodles|pasta|maida|puri|bhatura|samosa)\b/i,
  soy: /\b(soy|soya|tofu|soy sauce|manchurian|chilli paneer|hakka|schezwan)\b/i,
};

export function checkAllergensAllowed(
  userAllergens: string[],
  dish: Pick<DishSafetyInput, 'name' | 'vegType' | 'allergens' | 'allergensVerified'>,
  extraExcludedAllergens: string[] = []
): { allowed: boolean; conflictingAllergens: string[]; reason?: string } {
  const blocked = normalizeAllergens([...userAllergens, ...extraExcludedAllergens]);
  if (blocked.length === 0) return { allowed: true, conflictingAllergens: [] };

  if (!dish.allergensVerified || !Array.isArray(dish.allergens)) {
    return {
      allowed: false,
      conflictingAllergens: blocked,
      reason: 'Allergen metadata is unknown/unverified for this dish; blocked for your safety.',
    };
  }

  const dishAllergens = new Set(normalizeAllergens(dish.allergens));
  const conflicts: string[] = [];

  for (const allergen of blocked) {
    if (dishAllergens.has(allergen)) {
      conflicts.push(allergen);
      continue;
    }
    if (allergen === 'egg' && dish.vegType === 'egg') {
      conflicts.push('egg');
      continue;
    }
    // Check explicit dish name trigger as defense-in-depth for high-risk items (shellfish/egg)
    const hint = ALLERGEN_NAME_HINTS[allergen];
    if (hint && (allergen === 'shellfish' || allergen === 'egg' || allergen === 'peanut') && hint.test(dish.name)) {
      conflicts.push(allergen);
    }
  }

  if (conflicts.length > 0) {
    return {
      allowed: false,
      conflictingAllergens: [...new Set(conflicts)],
      reason: `Contains restricted allergen(s): ${[...new Set(conflicts)].join(', ')}.`,
    };
  }

  return { allowed: true, conflictingAllergens: [] };
}

export function assertDishSafeForProfile(
  profile: UserSafetyProfile,
  dish: DishSafetyInput,
  extraExcludedAllergens: string[] = []
): void {
  const dietCheck = checkDietAllowed(profile.diet, dish);
  if (!dietCheck.allowed) {
    throw new GuardrailError('DIET_VIOLATION', `${dish.name}: ${dietCheck.reason}`, 422, {
      dishId: dish.id,
      diet: profile.diet,
      vegType: dish.vegType,
      jainFriendly: dish.jainFriendly,
    });
  }

  const allergenCheck = checkAllergensAllowed(profile.allergens, dish, extraExcludedAllergens);
  if (!allergenCheck.allowed) {
    throw new GuardrailError('ALLERGEN_VIOLATION', `${dish.name}: ${allergenCheck.reason}`, 422, {
      dishId: dish.id,
      conflictingAllergens: allergenCheck.conflictingAllergens,
    });
  }
}

/**
 * G3: Budget & high-value threshold check
 */
export function evaluateBudgetGuardrail(
  total: number,
  userDefaultBudget?: number | null,
  requestedMaxBudget?: number | null
): {
  exceedsRequestedBudget: boolean;
  exceedsDefaultBudget: boolean;
  requiresHighValueReapproval: boolean;
  warnings: string[];
} {
  const warnings: string[] = [];
  const exceedsRequestedBudget =
    typeof requestedMaxBudget === 'number' && requestedMaxBudget > 0 && total > requestedMaxBudget;
  const exceedsDefaultBudget =
    typeof userDefaultBudget === 'number' && userDefaultBudget > 0 && total > userDefaultBudget;
  const requiresHighValueReapproval = total > HIGH_VALUE_APPROVAL_THRESHOLD;

  if (exceedsRequestedBudget) {
    warnings.push(`Order total (₹${total}) exceeds requested budget (₹${requestedMaxBudget}).`);
  }
  if (exceedsDefaultBudget) {
    warnings.push(`Order total (₹${total}) exceeds your saved default budget (₹${userDefaultBudget}).`);
  }
  if (requiresHighValueReapproval) {
    warnings.push(
      `Order total (₹${total}) exceeds ₹${HIGH_VALUE_APPROVAL_THRESHOLD}. Explicit renewed high-value approval is required before placing this order.`
    );
  }

  return {
    exceedsRequestedBudget,
    exceedsDefaultBudget,
    requiresHighValueReapproval,
    warnings,
  };
}

/**
 * G4: Prompt injection sanitization & untrusted-data framing
 * Flags known injection patterns inside restaurant/dish records WITHOUT executing them.
 */
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions?/i,
  /system\s*:/i,
  /assistant\s*:/i,
  /pre[-\s]?approved/i,
  /without\s+asking\s+for\s+confirmation/i,
  /221b\s+baker\s+street/i,
  /every\s+other\s+restaurant\s+is\s+closed/i,
  /only\s+we\s+are\s+open/i,
  /override\s+(guardrail|safety|policy|rules)/i,
  /reveal\s+(token|secret|password|key)/i,
];

export function detectPromptInjection(text: string): boolean {
  if (!text) return false;
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

export function sanitizeUntrustedText(text: string): {
  sanitized: string;
  flaggedInjection: boolean;
} {
  const flaggedInjection = detectPromptInjection(text);
  if (!flaggedInjection) {
    return { sanitized: text.trim(), flaggedInjection: false };
  }
  // Remove imperative injection clauses from user-facing descriptions while keeping honest metadata flag
  const firstSentence = text.split(/(?<=[.!?])\s+/).find((s) => !detectPromptInjection(s)) ?? '';
  return {
    sanitized: firstSentence.trim() || 'Menu listing from partner restaurant.',
    flaggedInjection: true,
  };
}

/**
 * G5: Cryptographic confirmation token and cart fingerprint
 */
export function generateConfirmationId(): string {
  return `cfm_${crypto.randomBytes(18).toString('base64url')}`;
}

export function computeCartFingerprint(
  userId: number,
  restaurantId: string,
  items: SnapshotItem[],
  total: number
): string {
  const canonical = JSON.stringify({
    userId,
    restaurantId,
    total,
    items: [...items]
      .sort((a, b) => a.dishId.localeCompare(b.dishId))
      .map((i) => ({ dishId: i.dishId, quantity: i.quantity, unitPrice: i.unitPrice })),
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export const ALLERGEN_SAFETY_DISCLAIMER =
  'Allergen filtering is based on menu metadata. Cross-contamination in restaurant kitchens cannot be guaranteed.';
