import React, { useState } from 'react';
import { X } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import { signInWithGoogle } from '../lib/firebase.ts';
import type { DietPreference, UserProfile } from '../types.ts';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (user: UserProfile) => void;
}

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];
const DIETS: Array<{ value: DietPreference; label: string }> = [
  { value: 'veg', label: 'Vegetarian' },
  { value: 'jain', label: 'Jain' },
  { value: 'eggetarian', label: 'Eggetarian' },
  { value: 'nonveg', label: 'Non-veg' },
];

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [address, setAddress] = useState('');
  const [diet, setDiet] = useState<DietPreference>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [defaultBudget, setDefaultBudget] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            password,
            city,
            address: address.trim() || undefined,
            diet,
            allergens,
            defaultBudget: defaultBudget ? Number(defaultBudget) : null,
          }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      setAuthToken(null);
      await signInWithGoogle();
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/me', {}, { requireAuth: true });
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-surface border border-line rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-[22px] font-semibold tracking-tight text-ink">
              {mode === 'login' ? 'Sign in to Twiggy Genie' : 'Create your dining profile'}
            </h2>
            <p className="text-[13px] text-ink-muted mt-0.5">
              Your dietary and allergen rules are enforced server-side on every order.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-lg border border-line bg-surface hover:bg-surface-muted text-[14px] font-medium text-ink transition-colors cursor-pointer disabled:opacity-50"
        >
          Continue with Google
        </button>

        <div className="flex items-center gap-3 my-4">
          <div className="h-px flex-1 bg-line" />
          <span className="text-[12px] text-ink-muted">or use email</span>
          <div className="h-px flex-1 bg-line" />
        </div>

        {error && (
          <div className="mb-4 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50 text-[13px] text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-[12px] font-medium text-ink-muted mb-1">Full name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Priya Nair"
                className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-[14px] focus:outline-none focus:border-brand"
              />
            </div>
          )}

          <div>
            <label className="block text-[12px] font-medium text-ink-muted mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-[14px] focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-ink-muted mb-1">Password</label>
            <input
              type="password"
              required
              minLength={mode === 'register' ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Your password'}
              className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-[14px] focus:outline-none focus:border-brand"
            />
          </div>

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-3">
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
                <div>
                  <label className="block text-[12px] font-medium text-ink-muted mb-1">Diet</label>
                  <select
                    value={diet}
                    onChange={(e) => setDiet(e.target.value as DietPreference)}
                    className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-[14px] focus:outline-none focus:border-brand"
                  >
                    {DIETS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-ink-muted mb-1">
                    Delivery address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Optional (defaults to city center)"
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
                    placeholder="Optional, e.g. 500"
                    className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-[14px] font-mono tabular-nums focus:outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-ink-muted mb-1.5">
                  Allergens to strictly exclude
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALLERGENS.map((a) => {
                    const selected = allergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleAllergen(a)}
                        className={`px-2.5 py-1 rounded-md border text-[12px] font-medium capitalize cursor-pointer transition-colors ${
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
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-brand hover:bg-brand-hover text-white text-[14px] font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign in'
                : 'Create account & start ordering'}
          </button>
        </form>

        <div className="mt-4 text-center text-[13px] text-ink-muted">
          {mode === 'login' ? (
            <>
              New to Twiggy Genie?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className="text-brand font-medium hover:underline cursor-pointer"
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className="text-brand font-medium hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
