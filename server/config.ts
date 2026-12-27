export const CITY_CENTROIDS: Record<string, { lat: number; lng: number; defaultAddress: string }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, defaultAddress: 'MG Road, Bengaluru' },
  Mumbai: { lat: 19.076, lng: 72.8777, defaultAddress: 'Bandra West, Mumbai' },
  Delhi: { lat: 28.6139, lng: 77.209, defaultAddress: 'Connaught Place, New Delhi' },
  Hyderabad: { lat: 17.385, lng: 78.4867, defaultAddress: 'Banjara Hills, Hyderabad' },
  Pune: { lat: 18.5204, lng: 73.8567, defaultAddress: 'Koregaon Park, Pune' },
  Chennai: { lat: 13.0827, lng: 80.2707, defaultAddress: 'Indira Nagar, Adyar, Chennai' },
};

export const SUPPORTED_CITIES = Object.keys(CITY_CENTROIDS);

export const ALLERGENS = [
  'peanut',
  'tree_nut',
  'dairy',
  'gluten',
  'soy',
  'egg',
  'shellfish',
] as const;

export const HIGH_VALUE_APPROVAL_THRESHOLD = 2000;
export const CONFIRMATION_TTL_MINUTES = 5;
export const DELIVERY_FEE_FLAT = 35;
export const FREE_DELIVERY_THRESHOLD = 500;
export const GST_RATE = 0.05;

export function calculateEta(
  prepMinutes: number,
  restaurantLat: number,
  restaurantLng: number,
  restaurantCity: string,
  userLat?: number | null,
  userLng?: number | null,
  userCity?: string | null
): { etaMinutes: number; distanceKm: number; isApproximate: boolean } {
  const hasUserCoords =
    typeof userLat === 'number' &&
    Number.isFinite(userLat) &&
    typeof userLng === 'number' &&
    Number.isFinite(userLng);

  let targetLat = userLat ?? 0;
  let targetLng = userLng ?? 0;
  let isApproximate = false;

  if (!hasUserCoords) {
    const centroid =
      CITY_CENTROIDS[userCity ?? restaurantCity] ?? CITY_CENTROIDS[restaurantCity] ?? CITY_CENTROIDS['Bengaluru'];
    targetLat = centroid.lat;
    targetLng = centroid.lng;
    isApproximate = true;
  }

  const R = 6371; // km
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(targetLat - restaurantLat);
  const dLng = toRad(targetLng - restaurantLng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(restaurantLat)) *
      Math.cos(toRad(targetLat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = R * c;
  // Road distance multiplier (1.35x) capped nicely for intra-city demo consistency
  const roadKm = Math.min(Math.max(straightKm * 1.35, 0.8), 22);
  // Urban delivery speed ~22 km/h => ~2.7 min per km + 4 min pickup/handoff
  const travelMinutes = Math.round(roadKm * 2.5 + 4);
  return {
    etaMinutes: Math.max(prepMinutes + travelMinutes, prepMinutes + 6),
    distanceKm: Math.round(roadKm * 10) / 10,
    isApproximate,
  };
}

export function calculateTotals(subtotal: number): {
  subtotal: number;
  deliveryFee: number;
  gst: number;
  total: number;
} {
  const safeSubtotal = Math.max(0, Math.round(subtotal));
  const deliveryFee =
    safeSubtotal === 0 || safeSubtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE_FLAT;
  const gst = Math.round(safeSubtotal * GST_RATE);
  return {
    subtotal: safeSubtotal,
    deliveryFee,
    gst,
    total: safeSubtotal + deliveryFee + gst,
  };
}
