import React from 'react';
import { ShoppingBag, Sparkles, User as UserIcon } from 'lucide-react';
import type { AppRoute, UserProfile } from '../types.ts';

interface NavbarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  user: UserProfile | null;
  cartCount: number;
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

const NAV_ITEMS: Array<{ key: AppRoute; label: string }> = [
  { key: 'genie', label: 'Genie' },
  { key: 'restaurants', label: 'Restaurants' },
  { key: 'orders', label: 'Orders' },
  { key: 'developer', label: 'MCP & Evals' },
];

export const Navbar: React.FC<NavbarProps> = ({
  route,
  onNavigate,
  user,
  cartCount,
  onOpenAuth,
}) => {
  return (
    <header className="sticky top-0 z-40 h-16 bg-surface/95 backdrop-blur-sm border-b border-line">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-2.5 shrink-0 whitespace-nowrap group cursor-pointer"
        >
          <span className="w-8 h-8 rounded-lg bg-brand text-white flex items-center justify-center transition-colors group-hover:bg-brand-hover">
            <Sparkles className="w-4 h-4" strokeWidth={2} />
          </span>
          <span className="font-display text-[19px] font-semibold tracking-tight text-ink">
            Twiggy Genie
          </span>
        </button>

        {/* Zone 2: Primary nav links */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active =
              route === item.key ||
              (item.key === 'restaurants' && route === 'restaurant-detail');
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.key)}
                className={`px-3.5 py-1.5 rounded-lg text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-surface-muted text-ink'
                    : 'text-ink-muted hover:text-ink hover:bg-surface-muted/60'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single compact action area */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('genie')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-muted text-[13px] font-medium text-ink whitespace-nowrap shrink-0 cursor-pointer"
            title="Open Cart & Genie"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-brand" />
            <span className="tabular-nums font-mono">{cartCount}</span>
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-ink text-white hover:bg-ink/90 text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span className="max-w-[110px] truncate">{user.name.split(' ')[0]}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex items-center px-4 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Sign in
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <div className="md:hidden border-t border-line bg-surface px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const active =
            route === item.key ||
            (item.key === 'restaurants' && route === 'restaurant-detail');
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onNavigate(item.key)}
              className={`px-3 py-1 rounded text-[13px] font-medium whitespace-nowrap shrink-0 ${
                active ? 'bg-surface-muted text-ink' : 'text-ink-muted'
              }`}
            >
              {item.label}
            </button>
          );
        })}
        {user && (
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className={`px-3 py-1 rounded text-[13px] font-medium whitespace-nowrap shrink-0 ${
              route === 'profile' ? 'bg-surface-muted text-ink' : 'text-ink-muted'
            }`}
          >
            Profile
          </button>
        )}
      </div>
    </header>
  );
};
