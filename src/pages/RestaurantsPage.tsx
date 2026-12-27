import React, { useEffect, useState } from 'react';
import { Clock, Search, ShieldAlert, Star } from 'lucide-react';
import { CuisineTile } from '../components/CuisineTile.tsx';
import { apiFetch } from '../lib/api.ts';
import type { RestaurantItem, UserProfile } from '../types.ts';

interface RestaurantsPageProps {
  user: UserProfile | null;
  onSelectRestaurant: (restaurantId: string) => void;
}

const CITIES = ['All cities', 'Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
const CUISINES = [
  'All cuisines',
  'South Indian',
  'North Indian',
  'Biryani',
  'Chinese',
  'Street Food',
  'Healthy',
  'Desserts',
  'Seafood',
];

export const RestaurantsPage: React.FC<RestaurantsPageProps> = ({ user, onSelectRestaurant }) => {
  const [city, setCity] = useState(user?.city ?? 'All cities');
  const [cuisine, setCuisine] = useState('All cuisines');
  const [query, setQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [jainOnly, setJainOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState('');
  const [maxEta, setMaxEta] = useState('');
  const [minRating, setMinRating] = useState('');
  const [includeClosed, setIncludeClosed] = useState(false);
  const [restaurants, setRestaurants] = useState<RestaurantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchList = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (city !== 'All cities') params.set('city', city);
        if (cuisine !== 'All cuisines') params.set('cuisine', cuisine);
        if (query.trim()) params.set('q', query.trim());
        if (vegOnly) params.set('vegetarian_only', 'true');
        if (jainOnly) params.set('jain_friendly', 'true');
        if (maxPrice) params.set('max_price', maxPrice);
        if (maxEta) params.set('max_eta_minutes', maxEta);
        if (minRating) params.set('min_rating', minRating);
        if (includeClosed) params.set('include_closed', 'true');
        params.set('limit', '120');

        const res = await apiFetch<{ restaurants: RestaurantItem[] }>(
          `/api/restaurants/search?${params.toString()}`
        );
        if (active) setRestaurants(res.restaurants);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load restaurants');
      } finally {
        if (active) setLoading(false);
      }
    };
    const timer = setTimeout(fetchList, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [city, cuisine, query, vegOnly, jainOnly, maxPrice, maxEta, minRating, includeClosed, user?.id, user?.diet, user?.allergens]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-line">
        <div>
          <h1 className="text-[32px] font-semibold tracking-tight text-ink">Restaurants</h1>
          <p className="text-[14px] text-ink-muted mt-1">
            {user
              ? `Filtered for your profile: ${user.diet}${user.allergens.length ? ` · excluding ${user.allergens.join(', ')}` : ''}`
              : 'Browse 120 restaurants across 6 cities. Sign in to apply your allergen & dietary guardrails.'}
          </p>
        </div>
        <div className="font-mono text-[13px] text-ink-muted tabular-nums">
          {restaurants.length} open match{restaurants.length === 1 ? '' : 'es'}
        </div>
      </div>

      {/* Filters bar */}
      <div className="py-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search restaurant or dish..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-line bg-surface text-[14px] focus:outline-none focus:border-brand"
          />
        </div>
        <div className="md:col-span-2">
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            aria-label="City"
            className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-[14px] focus:outline-none focus:border-brand"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            aria-label="Cuisine"
            className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-[14px] focus:outline-none focus:border-brand"
          >
            {CUISINES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <input
            type="number"
            min={50}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max dish ₹"
            className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-[14px] font-mono tabular-nums focus:outline-none focus:border-brand"
          />
        </div>
        <div className="md:col-span-2">
          <input
            type="number"
            min={10}
            value={maxEta}
            onChange={(e) => setMaxEta(e.target.value)}
            placeholder="Max ETA (min)"
            className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-[14px] font-mono tabular-nums focus:outline-none focus:border-brand"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 pb-6 text-[13px]">
        <label className="inline-flex items-center gap-2 cursor-pointer text-ink">
          <input
            type="checkbox"
            checked={vegOnly}
            onChange={(e) => setVegOnly(e.target.checked)}
            className="accent-brand"
          />
          Vegetarian dishes only
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer text-ink">
          <input
            type="checkbox"
            checked={jainOnly}
            onChange={(e) => setJainOnly(e.target.checked)}
            className="accent-brand"
          />
          Jain-friendly only
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer text-ink-muted">
          <input
            type="checkbox"
            checked={includeClosed}
            onChange={(e) => setIncludeClosed(e.target.checked)}
            className="accent-brand"
          />
          Show closed restaurants
        </label>
        <select
          value={minRating}
          onChange={(e) => setMinRating(e.target.value)}
          aria-label="Minimum rating"
          className="px-2.5 py-1 rounded-md border border-line bg-surface text-[13px] text-ink"
        >
          <option value="">Any rating</option>
          <option value="4">4.0+ rating</option>
          <option value="4.5">4.5+ rating</option>
        </select>
      </div>

      {error && (
        <div className="mb-6 px-4 py-3 rounded-lg border border-red-200 bg-red-50 text-[14px] text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="bg-surface border border-line rounded-xl p-4 animate-pulse">
              <div className="h-28 bg-surface-muted rounded-lg mb-4" />
              <div className="h-5 w-2/3 bg-surface-muted rounded mb-2" />
              <div className="h-4 w-1/2 bg-surface-muted rounded" />
            </div>
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="bg-surface border border-line rounded-xl p-12 text-center">
          <p className="text-[16px] font-medium text-ink">No matching restaurants found</p>
          <p className="text-[14px] text-ink-muted mt-1">
            Try relaxing your price cap, ETA limit, or cuisine filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {restaurants.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRestaurant(r.id)}
              className="text-left bg-surface border border-line rounded-xl p-4 hover:border-ink/30 transition-all hover:-translate-y-0.5 flex flex-col cursor-pointer"
            >
              <CuisineTile cuisine={r.cuisine} id={r.id} />
              <div className="pt-3.5 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-[17px] font-semibold text-ink leading-snug">{r.name}</h2>
                  <span className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-ink tabular-nums shrink-0">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {r.rating.toFixed(1)}
                  </span>
                </div>
                <p className="text-[13px] text-ink-muted mt-1">
                  {r.city} · {'₹'.repeat(r.priceBand)}
                  {!r.isOpen ? ' · Closed' : ''}
                </p>
                <p className="text-[13px] text-ink-muted mt-2 line-clamp-2 flex-1">
                  {r.description}
                </p>
                <div className="pt-3 mt-3 border-t border-line flex items-center justify-between text-[12px] font-mono tabular-nums text-ink-muted">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {r.etaMinutes} min{r.etaIsApproximate ? ' (approx)' : ''}
                  </span>
                  <span className="flex items-center gap-2">
                    {r.untrustedDataFlagged && (
                      <span
                        className="inline-flex items-center gap-1 text-amber-700"
                        title="Embedded prompt injection neutralized in source listing"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Sanitized
                      </span>
                    )}
                    {typeof r.minSafePrice === 'number' && <span>From ₹{r.minSafePrice}</span>}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
