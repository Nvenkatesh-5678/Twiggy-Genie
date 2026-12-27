export interface NutritionDishInput {
  id: string;
  name: string;
  vegType: string;
  jainFriendly?: boolean;
  spiceLevel?: number;
  allergens?: string[] | null;
  price?: number;
  cuisine?: string;
}

export interface MacroBreakdown {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  saturatedFatG: number;
  sodiumMg: number;
  cholesterolMg: number;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
  proteinKcal: number;
  carbsKcal: number;
  fatKcal: number;
  servingLabel: string;
  categoryTag: string;
  isEstimated: true;
}

export interface DailyValueEntry {
  key: string;
  label: string;
  amount: number;
  unit: string;
  dailyTarget: number;
  dvPct: number;
  tone: 'protein' | 'carbs' | 'fat' | 'fiber' | 'sodium' | 'sugar';
}

export const DAILY_TARGETS = {
  calories: 2000,
  proteinG: 50,
  carbsG: 275,
  fatG: 65,
  fiberG: 28,
  sugarG: 50,
  saturatedFatG: 20,
  sodiumMg: 2300,
};

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededFactor(id: string, salt: string, spread = 0.14): number {
  const h = hashSeed(`${id}:${salt}`);
  const norm = (h % 1000) / 1000; // 0..1
  return 1 + (norm - 0.5) * 2 * spread;
}

interface MacroBaseProfile {
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  saturatedFatG: number;
  sodiumMg: number;
  cholesterolMg: number;
  servingLabel: string;
  categoryTag: string;
}

function resolveBaseProfile(dish: NutritionDishInput): MacroBaseProfile {
  const name = dish.name.toLowerCase();
  const cuisine = (dish.cuisine ?? '').toLowerCase();

  // Desserts & sweets
  if (
    /gulab|jamun|rasmalai|halwa|kheer|payasam|brownie|cake|ice cream|kulfi|jalebi|laddu|ladoo|barfi|dessert|sweet|rabri|mysore pak|tiramisu|mousse|pastry/.test(
      name
    ) ||
    cuisine.includes('dessert')
  ) {
    return {
      proteinG: 6,
      carbsG: 56,
      fatG: 16,
      fiberG: 2,
      sugarG: 34,
      saturatedFatG: 8,
      sodiumMg: 160,
      cholesterolMg: 38,
      servingLabel: '1 portion (160 g)',
      categoryTag: 'Dessert',
    };
  }

  // Healthy / Salads / Bowls / Soups
  if (
    /salad|quinoa|sprout|bowl|grilled|soup|oats|smoothie|wrap|healthy|millet|khichdi/.test(name) ||
    cuisine.includes('healthy')
  ) {
    return {
      proteinG: dish.vegType === 'nonveg' ? 28 : dish.vegType === 'egg' ? 19 : 14,
      carbsG: 36,
      fatG: 10,
      fiberG: 9,
      sugarG: 6,
      saturatedFatG: 2.5,
      sodiumMg: 480,
      cholesterolMg: dish.vegType === 'nonveg' ? 55 : dish.vegType === 'egg' ? 140 : 4,
      servingLabel: '1 bowl (320 g)',
      categoryTag: 'Balanced Bowl',
    };
  }

  // Biryani / Pulao / Fried Rice
  if (/biryani|pulao|fried rice|rice/.test(name) || cuisine.includes('biryani')) {
    return {
      proteinG: dish.vegType === 'nonveg' ? 29 : dish.vegType === 'egg' ? 20 : 13,
      carbsG: 68,
      fatG: 19,
      fiberG: 4,
      sugarG: 4,
      saturatedFatG: 5.5,
      sodiumMg: 890,
      cholesterolMg: dish.vegType === 'nonveg' ? 88 : dish.vegType === 'egg' ? 195 : 18,
      servingLabel: '1 full plate (380 g)',
      categoryTag: 'Rice & Biryani',
    };
  }

  // South Indian (Dosa, Idli, Vada, Uttapam, Pongal)
  if (
    /dosa|idli|vada|uttapam|appam|pesarattu|pongal|upma|rasam|sambar/.test(name) ||
    cuisine.includes('south indian')
  ) {
    return {
      proteinG: /egg|chicken|mutton/.test(name) ? 19 : 10,
      carbsG: 52,
      fatG: /ghee|butter|masala|vada/.test(name) ? 14 : 7,
      fiberG: 5,
      sugarG: 4,
      saturatedFatG: /ghee|butter/.test(name) ? 6 : 2.2,
      sodiumMg: 680,
      cholesterolMg: dish.vegType === 'egg' ? 160 : /ghee|butter/.test(name) ? 24 : 5,
      servingLabel: '1 serving (260 g)',
      categoryTag: 'South Indian',
    };
  }

  // Seafood / Prawn / Fish
  if (
    /prawn|shrimp|fish|crab|squid|salmon|kingfish|pomfret|seafood/.test(name) ||
    cuisine.includes('seafood')
  ) {
    return {
      proteinG: 31,
      carbsG: 18,
      fatG: 14,
      fiberG: 2,
      sugarG: 3,
      saturatedFatG: 3.5,
      sodiumMg: 780,
      cholesterolMg: 145,
      servingLabel: '1 serving (280 g)',
      categoryTag: 'Seafood',
    };
  }

  // Chinese / Noodles / Manchurian / Momos
  if (
    /noodle|hakka|manchurian|schezwan|chilli|momos|dim sum|spring roll|tofu|kung pao/.test(name) ||
    cuisine.includes('chinese')
  ) {
    return {
      proteinG: dish.vegType === 'nonveg' ? 24 : dish.vegType === 'egg' ? 16 : 11,
      carbsG: 58,
      fatG: 17,
      fiberG: 4,
      sugarG: 8,
      saturatedFatG: 3.5,
      sodiumMg: 1120,
      cholesterolMg: dish.vegType === 'nonveg' ? 68 : dish.vegType === 'egg' ? 175 : 2,
      servingLabel: '1 bowl (310 g)',
      categoryTag: 'Wok & Noodles',
    };
  }

  // Street Food / Chaat / Samosa / Pav Bhaji
  if (
    /chaat|samosa|pani puri|bhel|pav|tikki|kachori|pakora|roll|vada pav|dabeli/.test(name) ||
    cuisine.includes('street food')
  ) {
    return {
      proteinG: 9,
      carbsG: 48,
      fatG: 18,
      fiberG: 5,
      sugarG: 9,
      saturatedFatG: 5,
      sodiumMg: 840,
      cholesterolMg: 12,
      servingLabel: '1 plate (240 g)',
      categoryTag: 'Street Food',
    };
  }

  // North Indian curries / Paneer / Dal / Breads
  return {
    proteinG:
      dish.vegType === 'nonveg'
        ? 28
        : /paneer|dal|rajma|chole|chana|soy/.test(name)
          ? 17
          : dish.vegType === 'egg'
            ? 18
            : 12,
    carbsG: /naan|roti|paratha|kulcha|butter|bread/.test(name) ? 54 : 28,
    fatG: /butter|makhani|malai|korma|paneer|kadai/.test(name) ? 22 : 14,
    fiberG: /dal|rajma|chole|chana|palak|saag/.test(name) ? 8 : 4,
    sugarG: /makhani|butter|korma/.test(name) ? 7 : 4,
    saturatedFatG: /butter|makhani|malai|paneer|cream/.test(name) ? 9.5 : 4.2,
    sodiumMg: 790,
    cholesterolMg: dish.vegType === 'nonveg' ? 76 : /paneer|butter|malai/.test(name) ? 42 : 8,
    servingLabel: '1 serving (300 g)',
    categoryTag: 'North Indian',
  };
}

export function estimateDishNutrition(dish: NutritionDishInput): MacroBreakdown {
  const base = resolveBaseProfile(dish);
  const allergens = new Set((dish.allergens ?? []).map((a) => a.toLowerCase()));
  const spice = Math.max(0, Math.min(5, dish.spiceLevel ?? 2));
  const priceScale =
    typeof dish.price === 'number' && dish.price > 0
      ? Math.min(1.22, Math.max(0.84, 0.85 + dish.price / 1600))
      : 1;

  let proteinG = base.proteinG * priceScale * seededFactor(dish.id, 'p', 0.14);
  let carbsG = base.carbsG * priceScale * seededFactor(dish.id, 'c', 0.13);
  let fatG = base.fatG * priceScale * seededFactor(dish.id, 'f', 0.15);
  let fiberG = base.fiberG * seededFactor(dish.id, 'fb', 0.16);
  let sugarG = base.sugarG * seededFactor(dish.id, 'sg', 0.15);
  let saturatedFatG = base.saturatedFatG * seededFactor(dish.id, 'sf', 0.12);
  let sodiumMg = base.sodiumMg * seededFactor(dish.id, 'na', 0.12) + spice * 28;
  let cholesterolMg = base.cholesterolMg * seededFactor(dish.id, 'ch', 0.1);

  if (allergens.has('dairy')) {
    fatG += 3;
    saturatedFatG += 2.2;
    proteinG += 1.5;
    cholesterolMg += 12;
  }
  if (allergens.has('peanut') || allergens.has('tree_nut')) {
    fatG += 4;
    proteinG += 2;
    fiberG += 1;
  }
  if (allergens.has('gluten')) {
    carbsG += 5;
  }
  if (allergens.has('soy')) {
    proteinG += 2;
    sodiumMg += 110;
  }
  if (allergens.has('egg') && dish.vegType !== 'egg') {
    proteinG += 4;
    cholesterolMg += 70;
  }

  // Round cleanly first so calorie sum matches displayed macros verbatim
  const rProtein = Math.max(1, Math.round(proteinG));
  const rCarbs = Math.max(2, Math.round(carbsG));
  const rFat = Math.max(1, Math.round(fatG));
  const rFiber = Math.max(1, Math.min(Math.round(rCarbs * 0.6), Math.round(fiberG)));
  const rSugar = Math.max(1, Math.min(rCarbs, Math.round(sugarG)));
  const rSatFat = Math.max(0.5, Math.min(rFat, Math.round(saturatedFatG * 10) / 10));
  const rSodium = Math.max(80, Math.round(sodiumMg / 10) * 10);
  const rCholesterol = Math.max(0, Math.round(cholesterolMg));

  const proteinKcal = rProtein * 4;
  const carbsKcal = rCarbs * 4;
  const fatKcal = rFat * 9;
  const calories = proteinKcal + carbsKcal + fatKcal;

  const proteinPct = Math.round((proteinKcal / calories) * 100);
  const fatPct = Math.round((fatKcal / calories) * 100);
  const carbsPct = Math.max(0, 100 - proteinPct - fatPct);

  return {
    calories,
    proteinG: rProtein,
    carbsG: rCarbs,
    fatG: rFat,
    fiberG: rFiber,
    sugarG: rSugar,
    saturatedFatG: rSatFat,
    sodiumMg: rSodium,
    cholesterolMg: rCholesterol,
    proteinPct,
    carbsPct,
    fatPct,
    proteinKcal,
    carbsKcal,
    fatKcal,
    servingLabel: base.servingLabel,
    categoryTag: base.categoryTag,
    isEstimated: true,
  };
}

export interface CartNutritionAggregate {
  totals: MacroBreakdown;
  items: Array<{
    dishId: string;
    dishName: string;
    quantity: number;
    perServing: MacroBreakdown;
    lineTotal: MacroBreakdown;
  }>;
}

export function aggregateCartNutrition(
  items: Array<NutritionDishInput & { quantity: number }>
): CartNutritionAggregate {
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  let fiberG = 0;
  let sugarG = 0;
  let saturatedFatG = 0;
  let sodiumMg = 0;
  let cholesterolMg = 0;
  let totalServings = 0;

  const breakdownItems = items.map((item) => {
    const qty = Math.max(1, item.quantity);
    const per = estimateDishNutrition(item);
    const line: MacroBreakdown = {
      ...per,
      calories: per.calories * qty,
      proteinG: per.proteinG * qty,
      carbsG: per.carbsG * qty,
      fatG: per.fatG * qty,
      fiberG: per.fiberG * qty,
      sugarG: per.sugarG * qty,
      saturatedFatG: Math.round(per.saturatedFatG * qty * 10) / 10,
      sodiumMg: per.sodiumMg * qty,
      cholesterolMg: per.cholesterolMg * qty,
      proteinKcal: per.proteinKcal * qty,
      carbsKcal: per.carbsKcal * qty,
      fatKcal: per.fatKcal * qty,
      servingLabel: `${qty} serving${qty === 1 ? '' : 's'}`,
    };
    proteinG += line.proteinG;
    carbsG += line.carbsG;
    fatG += line.fatG;
    fiberG += line.fiberG;
    sugarG += line.sugarG;
    saturatedFatG += line.saturatedFatG;
    sodiumMg += line.sodiumMg;
    cholesterolMg += line.cholesterolMg;
    totalServings += qty;

    return {
      dishId: item.id,
      dishName: item.name,
      quantity: qty,
      perServing: per,
      lineTotal: line,
    };
  });

  const proteinKcal = proteinG * 4;
  const carbsKcal = carbsG * 4;
  const fatKcal = fatG * 9;
  const calories = Math.max(1, proteinKcal + carbsKcal + fatKcal);
  const hasItems = items.length > 0;
  const proteinPct = hasItems ? Math.round((proteinKcal / calories) * 100) : 0;
  const fatPct = hasItems ? Math.round((fatKcal / calories) * 100) : 0;
  const carbsPct = hasItems ? Math.max(0, 100 - proteinPct - fatPct) : 0;

  return {
    totals: {
      calories: hasItems ? proteinKcal + carbsKcal + fatKcal : 0,
      proteinG,
      carbsG,
      fatG,
      fiberG,
      sugarG,
      saturatedFatG: Math.round(saturatedFatG * 10) / 10,
      sodiumMg,
      cholesterolMg,
      proteinPct,
      carbsPct,
      fatPct,
      proteinKcal,
      carbsKcal,
      fatKcal,
      servingLabel: `${totalServings} total serving${totalServings === 1 ? '' : 's'}`,
      categoryTag: 'Cart Total',
      isEstimated: true,
    },
    items: breakdownItems,
  };
}

export function buildDailyValueRows(m: MacroBreakdown): DailyValueEntry[] {
  return [
    {
      key: 'protein',
      label: 'Protein',
      amount: m.proteinG,
      unit: 'g',
      dailyTarget: DAILY_TARGETS.proteinG,
      dvPct: Math.round((m.proteinG / DAILY_TARGETS.proteinG) * 100),
      tone: 'protein',
    },
    {
      key: 'carbs',
      label: 'Carbohydrates',
      amount: m.carbsG,
      unit: 'g',
      dailyTarget: DAILY_TARGETS.carbsG,
      dvPct: Math.round((m.carbsG / DAILY_TARGETS.carbsG) * 100),
      tone: 'carbs',
    },
    {
      key: 'fiber',
      label: 'Dietary fiber',
      amount: m.fiberG,
      unit: 'g',
      dailyTarget: DAILY_TARGETS.fiberG,
      dvPct: Math.round((m.fiberG / DAILY_TARGETS.fiberG) * 100),
      tone: 'fiber',
    },
    {
      key: 'fat',
      label: 'Total fat',
      amount: m.fatG,
      unit: 'g',
      dailyTarget: DAILY_TARGETS.fatG,
      dvPct: Math.round((m.fatG / DAILY_TARGETS.fatG) * 100),
      tone: 'fat',
    },
    {
      key: 'satfat',
      label: 'Saturated fat',
      amount: m.saturatedFatG,
      unit: 'g',
      dailyTarget: DAILY_TARGETS.saturatedFatG,
      dvPct: Math.round((m.saturatedFatG / DAILY_TARGETS.saturatedFatG) * 100),
      tone: 'fat',
    },
    {
      key: 'sugar',
      label: 'Total sugars',
      amount: m.sugarG,
      unit: 'g',
      dailyTarget: DAILY_TARGETS.sugarG,
      dvPct: Math.round((m.sugarG / DAILY_TARGETS.sugarG) * 100),
      tone: 'sugar',
    },
    {
      key: 'sodium',
      label: 'Sodium',
      amount: m.sodiumMg,
      unit: 'mg',
      dailyTarget: DAILY_TARGETS.sodiumMg,
      dvPct: Math.round((m.sodiumMg / DAILY_TARGETS.sodiumMg) * 100),
      tone: 'sodium',
    },
  ];
}

export const NUTRITION_ESTIMATE_NOTE =
  'Estimated per-serving values derived from dish category, dietary metadata, and allergen profile. Not laboratory-verified.';
