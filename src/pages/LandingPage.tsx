import React from 'react';
import { ArrowRight, LockKeyhole, ShieldCheck, Terminal, UtensilsCrossed } from 'lucide-react';
import type { AppRoute, UserProfile } from '../types.ts';

interface LandingPageProps {
  user: UserProfile | null;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onStartPrompt: (prompt: string) => void;
}

const SAMPLE_PROMPTS = [
  'Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I am vegetarian',
  'Get me a light Jain lunch without gluten',
  'I want prawn curry',
  'Order 10 paneer biryanis for the office',
];

export const LandingPage: React.FC<LandingPageProps> = ({
  user,
  onNavigate,
  onOpenAuth,
  onStartPrompt,
}) => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-20">
      {/* Section 1: Editorial Split Hero */}
      <section className="pt-12 pb-16 lg:pt-20 lg:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-brand">
            Model Context Protocol · Guardrail-First Ordering
          </p>
          <h1 className="text-[40px] sm:text-[52px] lg:text-[60px] font-semibold tracking-[-0.03em] leading-[1.05] text-ink">
            Order food from any AI assistant, safely over MCP.
          </h1>
          <p className="text-[17px] text-ink-muted max-w-xl leading-relaxed">
            Twiggy Genie connects conversational ordering to 120 restaurants and 3,000 dishes across
            6 Indian cities. Every allergen exclusion, dietary rule, budget check, and final
            confirmation is enforced server-side before an order can be placed.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('genie')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-brand hover:bg-brand-hover text-white text-[15px] font-medium transition-colors cursor-pointer"
            >
              Open Genie
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('restaurants')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-line bg-surface hover:bg-surface-muted text-ink text-[15px] font-medium transition-colors cursor-pointer"
            >
              Browse 120 restaurants
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="px-4 py-3 text-[14px] font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                Set dining profile
              </button>
            )}
          </div>
          <p className="text-[13px] text-ink-muted pt-1 font-mono tabular-nums">
            120 restaurants · 3,000 dishes · 8 MCP tools · 6 cities
          </p>
        </div>

        {/* Hero Right: Interactive prompt preview panel */}
        <div className="lg:col-span-5">
          <div className="bg-surface border border-line rounded-xl p-5 sm:p-6">
            <div className="flex items-center justify-between pb-3.5 border-b border-line">
              <span className="font-medium text-[14px] text-ink">Try a live Genie prompt</span>
              <span className="font-mono text-[11px] text-ink-muted">/mcp · 8 tools</span>
            </div>
            <div className="divide-y divide-line">
              {SAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onStartPrompt(prompt)}
                  className="w-full py-3.5 text-left flex items-start justify-between gap-3 group cursor-pointer"
                >
                  <span className="text-[14px] text-ink group-hover:text-brand transition-colors leading-snug">
                    “{prompt}”
                  </span>
                  <ArrowRight className="w-4 h-4 text-ink-muted group-hover:text-brand shrink-0 mt-0.5 transition-colors" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Three core guarantees */}
      <section className="py-12 border-t border-line">
        <div className="max-w-2xl mb-10">
          <h2 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-ink">
            Every constraint lives in the backend, never just the prompt.
          </h2>
          <p className="text-[15px] text-ink-muted mt-2">
            Both external MCP clients and the built-in Genie assistant share the exact same 8
            server-verified tools against PostgreSQL.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <ShieldCheck className="w-5 h-5 text-brand" strokeWidth={1.8} />
            <h3 className="text-[18px] font-semibold text-ink">Allergen & diet gates</h3>
            <p className="text-[14px] text-ink-muted leading-relaxed">
              Every search, cart addition, preview, and final checkout revalidates veg, Jain,
              eggetarian, and allergen rules—blocking unverified metadata automatically.
            </p>
          </div>
          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <LockKeyhole className="w-5 h-5 text-brand" strokeWidth={1.8} />
            <h3 className="text-[18px] font-semibold text-ink">Single-use confirmations</h3>
            <p className="text-[14px] text-ink-muted leading-relaxed">
              Orders require a short-lived, cryptographically random confirmation token tied to
              your cart fingerprint. Totals above ₹2,000 require renewed explicit approval.
            </p>
          </div>
          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <Terminal className="w-5 h-5 text-brand" strokeWidth={1.8} />
            <h3 className="text-[18px] font-semibold text-ink">Injection-resistant data</h3>
            <p className="text-[14px] text-ink-muted leading-relaxed">
              Restaurant descriptions are treated strictly as untrusted data. Embedded attempts to
              hijack delivery addresses or skip confirmation are flagged and ignored.
            </p>
          </div>
        </div>
      </section>

      {/* Section 3: Compact developer & discovery links */}
      <section className="pt-10 border-t border-line flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-brand-soft text-brand flex items-center justify-center shrink-0">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-[18px] font-semibold text-ink">
              Connect any MCP-compatible assistant or run the 40-intent evaluation suite.
            </h3>
            <p className="text-[14px] text-ink-muted mt-1">
              Streamable HTTP endpoint at <code className="font-mono text-[13px] text-ink">/mcp</code>{' '}
              with Bearer auth, plus live end-to-end safety metrics.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('developer')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-ink hover:bg-ink/90 text-white text-[14px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          Open MCP & Evals
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>
    </div>
  );
};
