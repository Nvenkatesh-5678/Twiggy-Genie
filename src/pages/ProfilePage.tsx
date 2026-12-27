import React, { useEffect, useState } from 'react';
import { LogOut, Save } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import { logOutFirebase } from '../lib/firebase.ts';
import type { DietPreference, UserProfile } from '../types.ts';

interface ProfilePageProps {
  user: UserProfile | null;
  onUserUpdated: (user: UserProfile) => void;
  onLoggedOut: () => void;
  onRequireAuth: () => void;
}

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];
const DIETS: Array<{ value: DietPreference; label: string; desc: string }> = [
  { value: 'veg', label: 'Vegetarian', desc: 'Only vegetarian dishes allowed' },
  { value: 'jain', label: 'Jain', desc: 'Strictly jain-friendly dishes only' },
  { value: 'eggetarian', label: 'Eggetarian', desc: 'Vegetarian and egg dishes allowed' },
  { value: 'nonveg', label: 'Non-vegetarian', desc: 'All dishes allowed (allergens still blocked)' },
];

export const ProfilePage: React.FC<ProfilePageProps> = ({
  user,
  onUserUpdated,
  onLoggedOut,
  onRequireAuth,
}) => {
  const [name, setName] = useState(user?.name ?? '');
  const [city, setCity] = useState(user?.city ?? 'Bengaluru');
  const [address, setAddress] = useState(user?.address ?? '');
  const [diet, setDiet] = useState<DietPreference>(user?.diet ?? 'veg');
  const [allergens, setAllergens] = useState<string[]>(user?.allergens ?? []);
  const [defaultBudget, setDefaultBudget] = useState(user?.defaultBudget ? String(user.defaultBudget) : '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setCity(user.city);
    setAddress(user.address);
    setDiet(user.diet);
    setAllergens(user.allergens);
    setDefaultBudget(user.defaultBudget ? String(user.defaultBudget) : '');
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-[24px] font-semibold text-ink">Dining profile</h1>
        <p className="text-[14px] text-ink-muted mt-1">Sign in to manage dietary preferences and allergens.</p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-[14px] font-medium cursor-pointer"
        >
          Sign in
        </button>
      </div>
    );
  }

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ profile: UserProfile }>(
        '/api/profile',
        {
          method: 'PUT',
          body: JSON.stringify({
            name,
            city,
            address,
            diet,
            allergens,
            defaultBudget: defaultBudget ? Number(defaultBudget) : null,
          }),
        },
        { requireAuth: true }
      );
      onUserUpdated(res.profile);
      setNotice({ type: 'ok', text: 'Profile and safety guardrails saved.' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    setAuthToken(null);
    await logOutFirebase().catch(() => {});
    onLoggedOut();
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-line">
        <div>
          <h1 className="text-[32px] font-semibold tracking-tight text-ink">Profile & Preferences</h1>
          <p className="text-[14px] text-ink-muted mt-1">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line bg-surface hover:bg-surface-muted text-[13px] font-medium text-ink cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>

      {notice && (
        <div
          className={`mt-5 px-4 py-3 rounded-lg border text-[14px] ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      <form onSubmit={handleSave} className="mt-6 bg-surface border border-line rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[12px] font-medium text-ink-muted mb-1">Full name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-[14px] focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-ink-muted mb-1">City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-[14px] focus:outline-none focus:border-brand"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-[12px] font-medium text-ink-muted mb-1">
              Delivery address
            </label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-[14px] focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-ink-muted mb-1">
              Default budget (₹)
            </label>
            <input
              type="number"
              min={50}
              value={defaultBudget}
              onChange={(e) => setDefaultBudget(e.target.value)}
              placeholder="No limit"
              className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-[14px] font-mono tabular-nums focus:outline-none focus:border-brand"
            />
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-medium text-ink-muted mb-2">
            Dietary preference (enforced on REST & MCP)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {DIETS.map((d) => {
              const active = diet === d.value;
              return (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setDiet(d.value)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    active ? 'border-brand bg-brand-soft/50' : 'border-line bg-canvas hover:border-ink/25'
                  }`}
                >
                  <p className="text-[14px] font-medium text-ink">{d.label}</p>
                  <p className="text-[12px] text-ink-muted mt-0.5">{d.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-medium text-ink-muted mb-2">
            Allergens to strictly block
          </label>
          <div className="flex flex-wrap gap-2">
            {ALLERGENS.map((a) => {
              const selected = allergens.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleAllergen(a)}
                  className={`px-3 py-1.5 rounded-lg border text-[13px] font-medium capitalize cursor-pointer transition-colors ${
                    selected
                      ? 'bg-red-50 border-red-300 text-red-800'
                      : 'bg-canvas border-line text-ink-muted hover:text-ink'
                  }`}
                >
                  {a.replace('_', ' ')}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-[14px] font-medium cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save preferences'}
          </button>
        </div>
      </form>
    </div>
  );
};
