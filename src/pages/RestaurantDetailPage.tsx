import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, Flame, PieChart, Plus, ShieldAlert, Star } from 'lucide-react';
import { CuisineTile } from '../components/CuisineTile.tsx';
import { NutritionModal } from '../components/NutritionModal.tsx';
import { apiFetch } from '../lib/api.ts';
import { estimateDishNutrition } from '../lib/nutrition.ts';
import type { CartState, MenuDish, RestaurantItem, UserProfile } from '../types.ts';

interface RestaurantDetailPageProps {
  restaurantId: string;
  user: UserProfile | null;
  onBack: () => void;
  onCartUpdated: (cart: CartState) => void;
  onRequireAuth: () => void;
  onGoToCart: () => void;
}

export const RestaurantDetailPage: React.FC<RestaurantDetailPageProps> = ({
  restaurantId,
  user,
  onBack,
  onCartUpdated,
  onRequireAuth,
  onGoToCart,
}) => {
  const [restaurant, setRestaurant] = useState<RestaurantItem | null>(null);
  const [menu, setMenu] = useState<MenuDish[]>([]);
  const [allergenNotice, setAllergenNotice] = useState('');
  const [onlySafe, setOnlySafe] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [nutritionDish, setNutritionDish] = useState<MenuDish | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await apiFetch<{
          restaurant: RestaurantItem;
          menu: MenuDish[];
          allergenNotice: string;
        }>(`/api/restaurants/${restaurantId}/menu`);
        if (!active) return;
        setRestaurant(res.restaurant);
        setMenu(res.menu);
        setAllergenNotice(res.allergenNotice);
      } catch (err) {
        if (active) {
          setFeedback({
            type: 'err',
            text: err instanceof Error ? err.message : 'Failed to load restaurant menu.',
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [restaurantId, user?.id, user?.diet, user?.allergens]);

  const handleAddDish = async (dish: MenuDish, clearOther = false) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setFeedback(null);
    setAddingId(dish.id);
    try {
      const updated = await apiFetch<CartState>(
        '/api/cart/items',
        {
          method: 'POST',
          body: JSON.stringify({
            dish_id: dish.id,
            quantity: 1,
            clear_other_restaurant: clearOther,
          }),
        },
        { requireAuth: true }
      );
      onCartUpdated(updated);
      setFeedback({ type: 'ok', text: `Added ${dish.name} to cart · Total ₹${updated.total}` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not add dish to cart.';
      setFeedback({ type: 'err', text: msg });
    } finally {
      setAddingId(null);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div className="h-32 bg-surface-muted rounded-xl animate-pulse mb-6" />
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-20 bg-surface-muted rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <button onClick={onBack} className="text-[14px] text-ink-muted hover:text-ink cursor-pointer">
          Back to restaurants
        </button>
        <p className="mt-4 text-ink">Restaurant not found.</p>
      </div>
    );
  }

  const visibleMenu = onlySafe ? menu.filter((d) => d.isSafeForUser) : menu;
  const safeCount = menu.filter((d) => d.isSafeForUser).length;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-[14px] text-ink-muted hover:text-ink mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        All restaurants
      </button>

      {/* Header */}
      <div className="bg-surface border border-line rounded-xl p-6 flex flex-col sm:flex-row gap-5 items-start">
        <CuisineTile cuisine={restaurant.cuisine} id={restaurant.id} compact />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-[28px] font-semibold tracking-tight text-ink">{restaurant.name}</h1>
            <span className="font-mono text-[14px] font-medium text-ink inline-flex items-center gap-1 tabular-nums">
              <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
              {restaurant.rating.toFixed(1)}
            </span>
          </div>
          <p className="text-[14px] text-ink-muted mt-1">
            {restaurant.cuisine} · {restaurant.city} · Hours {restaurant.openHours} ·{' '}
            <span className={restaurant.isOpen ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
              {restaurant.isOpen ? 'Open now' : 'Closed'}
            </span>
          </p>
          <p className="text-[14px] text-ink mt-2.5">{restaurant.description}</p>
          <div className="flex flex-wrap items-center gap-4 mt-3 text-[13px] font-mono tabular-nums text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {restaurant.etaMinutes} min ETA ({restaurant.distanceKm} km
              {restaurant.etaIsApproximate ? ', approx' : ''})
            </span>
            <span>{safeCount} / {menu.length} dishes match your profile</span>
          </div>
        </div>
      </div>

      {!restaurant.isOpen && (
        <div className="mt-4 px-4 py-3 rounded-lg border border-red-200 bg-red-50 text-[14px] text-red-800">
          This restaurant is currently closed. Ordering is blocked until it reopens.
        </div>
      )}

      {restaurant.untrustedDataFlagged && (
        <div className="mt-4 px-4 py-3 rounded-lg border border-amber-200 bg-amber-50 text-[13px] text-amber-900 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Prompt-injection text was detected and sanitized from this restaurant&apos;s raw listing.
            Only verified menu fields are displayed.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`mt-4 px-4 py-3 rounded-lg border text-[14px] flex items-center justify-between gap-4 ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          {feedback.type === 'ok' && (
            <button
              type="button"
              onClick={onGoToCart}
              className="text-[13px] font-semibold underline shrink-0 cursor-pointer"
            >
              View cart & order
            </button>
          )}
        </div>
      )}

      {/* Menu controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-8 pb-4 border-b border-line">
        <h2 className="text-[20px] font-semibold text-ink">Menu ({visibleMenu.length})</h2>
        {user && (
          <label className="inline-flex items-center gap-2 text-[13px] text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={onlySafe}
              onChange={(e) => setOnlySafe(e.target.checked)}
              className="accent-brand"
            />
            Hide dishes incompatible with my diet/allergens
          </label>
        )}
      </div>

      <div className="divide-y divide-line">
        {visibleMenu.map((dish) => {
          const vegColor =
            dish.vegType === 'veg'
              ? 'text-emerald-700'
              : dish.vegType === 'egg'
                ? 'text-amber-700'
                : 'text-red-700';
          const estMacros = estimateDishNutrition({
            id: dish.id,
            name: dish.name,
            vegType: dish.vegType,
            jainFriendly: dish.jainFriendly,
            spiceLevel: dish.spiceLevel,
            allergens: dish.allergens,
            price: dish.price,
            cuisine: restaurant.cuisine,
          });

          return (
            <div key={dish.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-ink-muted">{dish.id}</span>
                  <h3 className="text-[16px] font-semibold text-ink">{dish.name}</h3>
                </div>
                <p className="text-[13px] text-ink-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className={`font-medium capitalize ${vegColor}`}>{dish.vegType}</span>
                  {dish.jainFriendly && <span>· Jain friendly</span>}
                  <span>· Spice {dish.spiceLevel}/5</span>
                  <span className="font-mono tabular-nums">· {dish.prepMinutes} min prep</span>
                  <span className="font-mono tabular-nums">· ★ {dish.rating.toFixed(1)}</span>
                </p>
                <p className="text-[12px] font-mono tabular-nums text-ink-muted mt-1">
                  Est. {estMacros.calories} kcal · {estMacros.proteinG}g P · {estMacros.carbsG}g C · {estMacros.fatG}g F
                </p>
                {dish.allergens && dish.allergens.length > 0 && (
                  <p className="text-[12px] text-ink-muted mt-1">
                    Allergens: {dish.allergens.join(', ')}
                  </p>
                )}
                {!dish.isSafeForUser && dish.safetyReasons.length > 0 && (
                  <p className="text-[12px] text-red-700 mt-1 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 shrink-0" />
                    {dish.safetyReasons.join(' ')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span className="font-mono text-[15px] font-semibold text-ink tabular-nums mr-1.5">
                  ₹{dish.price}
                </span>
                <button
                  type="button"
                  onClick={() => setNutritionDish(dish)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line bg-canvas hover:border-ink/30 text-[12px] font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
                  title="View estimated nutrition & macro charts"
                >
                  <PieChart className="w-3.5 h-3.5" />
                  Macros
                </button>
                <button
                  type="button"
                  disabled={!restaurant.isOpen || addingId === dish.id}
                  onClick={() => handleAddDish(dish)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line bg-surface hover:border-brand hover:text-brand text-[13px] font-medium text-ink transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {addingId === dish.id ? 'Adding...' : 'Add'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {allergenNotice && (
        <p className="mt-8 pt-4 border-t border-line text-[12px] text-ink-muted">{allergenNotice}</p>
      )}

      {nutritionDish && (
        <NutritionModal
          open={Boolean(nutritionDish)}
          onClose={() => setNutritionDish(null)}
          title={nutritionDish.name}
          subtitle={`${restaurant.name} · ${nutritionDish.vegType} · Spice ${nutritionDish.spiceLevel}/5`}
          singleMacros={estimateDishNutrition({
            id: nutritionDish.id,
            name: nutritionDish.name,
            vegType: nutritionDish.vegType,
            jainFriendly: nutritionDish.jainFriendly,
            spiceLevel: nutritionDish.spiceLevel,
            allergens: nutritionDish.allergens,
            price: nutritionDish.price,
            cuisine: restaurant.cuisine,
          })}
          onAddToCart={() => handleAddDish(nutritionDish)}
          addingToCart={addingId === nutritionDish.id}
          disableAdd={!restaurant.isOpen}
        />
      )}
    </div>
  );
};
