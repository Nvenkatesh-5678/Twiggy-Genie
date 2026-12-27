import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { db } from './index.ts';
import { dishes, restaurants } from './schema.ts';

const restaurantRecordSchema = z.object({
  id: z.string().regex(/^R\d{3}$/, 'Restaurant id must match R001 format'),
  name: z.string().min(1),
  city: z.string().min(1),
  cuisine: z.string().min(1),
  description: z.string(),
  lat: z.number().finite(),
  lng: z.number().finite(),
  rating: z.number().min(0).max(5),
  open_hours: z.string().min(1),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

const dishRecordSchema = z.object({
  id: z.string().regex(/^D\d{4}$/, 'Dish id must match D0001 format'),
  restaurant_id: z.string().regex(/^R\d{3}$/),
  name: z.string().min(1),
  veg_type: z.enum(['veg', 'egg', 'nonveg']),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.string()).nullable().optional(),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});

export interface SeedReport {
  restaurantsInsertedOrUpdated: number;
  dishesInsertedOrUpdated: number;
  invalidRestaurants: Array<{ index: number; error: string }>;
  invalidDishes: Array<{ index: number; error: string }>;
}

export async function seedDatabase(): Promise<SeedReport> {
  const baseDir = path.resolve(process.cwd(), 'public/assets/aistudio');
  const restaurantsPath = path.join(baseDir, 'restaurants_4b5456c2.json');
  const dishesPath = path.join(baseDir, 'dishes_c83e1dea.json');

  const rawRestaurants = JSON.parse(fs.readFileSync(restaurantsPath, 'utf8')) as unknown[];
  const rawDishes = JSON.parse(fs.readFileSync(dishesPath, 'utf8')) as unknown[];

  const invalidRestaurants: Array<{ index: number; error: string }> = [];
  const validRestaurants: Array<typeof restaurants.$inferInsert> = [];

  for (let i = 0; i < rawRestaurants.length; i++) {
    const parsed = restaurantRecordSchema.safeParse(rawRestaurants[i]);
    if (!parsed.success) {
      invalidRestaurants.push({ index: i, error: parsed.error.message });
      continue;
    }
    const r = parsed.data;
    validRestaurants.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: r.description,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      openHours: r.open_hours,
      isOpen: r.is_open,
      priceBand: r.price_band,
    });
  }

  const invalidDishes: Array<{ index: number; error: string }> = [];
  const validDishes: Array<typeof dishes.$inferInsert> = [];
  const restaurantIds = new Set(validRestaurants.map((r) => r.id));

  for (let i = 0; i < rawDishes.length; i++) {
    const parsed = dishRecordSchema.safeParse(rawDishes[i]);
    if (!parsed.success) {
      invalidDishes.push({ index: i, error: parsed.error.message });
      continue;
    }
    const d = parsed.data;
    if (!restaurantIds.has(d.restaurant_id)) {
      invalidDishes.push({ index: i, error: `Unknown restaurant_id: ${d.restaurant_id}` });
      continue;
    }
    const allergensVerified = Array.isArray(d.allergens);
    validDishes.push({
      id: d.id,
      restaurantId: d.restaurant_id,
      name: d.name,
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      spiceLevel: d.spice_level,
      allergens: allergensVerified
        ? d.allergens!.map((a) => a.trim().toLowerCase()).filter(Boolean)
        : null,
      allergensVerified,
      price: d.price,
      prepMinutes: d.prep_minutes,
      rating: d.rating,
    });
  }

  // Upsert restaurants in batches preserving exact IDs (R001-R120)
  for (let i = 0; i < validRestaurants.length; i += 40) {
    const batch = validRestaurants.slice(i, i + 40);
    for (const row of batch) {
      await db
        .insert(restaurants)
        .values(row)
        .onConflictDoUpdate({
          target: restaurants.id,
          set: {
            name: row.name,
            city: row.city,
            cuisine: row.cuisine,
            description: row.description,
            lat: row.lat,
            lng: row.lng,
            rating: row.rating,
            openHours: row.openHours,
            isOpen: row.isOpen,
            priceBand: row.priceBand,
          },
        });
    }
  }

  // Upsert dishes in chunks preserving exact IDs (D0001-D3000)
  for (let i = 0; i < validDishes.length; i += 200) {
    const batch = validDishes.slice(i, i + 200);
    await db
      .insert(dishes)
      .values(batch)
      .onConflictDoNothing({ target: dishes.id });
  }

  const report: SeedReport = {
    restaurantsInsertedOrUpdated: validRestaurants.length,
    dishesInsertedOrUpdated: validDishes.length,
    invalidRestaurants,
    invalidDishes,
  };

  if (invalidRestaurants.length > 0 || invalidDishes.length > 0) {
    console.warn('Seed completed with validation warnings:', {
      invalidRestaurants: invalidRestaurants.length,
      invalidDishes: invalidDishes.length,
    });
  }

  return report;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve('src/db/seed.ts');
if (isDirectRun) {
  import('dotenv/config').then(async () => {
    const report = await seedDatabase();
    console.log(JSON.stringify(report, null, 2));
    process.exit(0);
  });
}
