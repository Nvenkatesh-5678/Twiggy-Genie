import React from 'react';
import {
  CakeSlice,
  Fish,
  Flame,
  Leaf,
  Soup,
  UtensilsCrossed,
  Wheat,
} from 'lucide-react';

const CUISINE_STYLES: Record<string, { bg: string; fg: string; code: string; Icon: typeof Flame }> = {
  'South Indian': { bg: 'bg-[#F5EFE4]', fg: 'text-[#8C5214]', code: 'SI', Icon: Wheat },
  'North Indian': { bg: 'bg-[#F7ECE6]', fg: 'text-[#9C3D18]', code: 'NI', Icon: Flame },
  Biryani: { bg: 'bg-[#F6EDE0]', fg: 'text-[#A64B00]', code: 'BY', Icon: Soup },
  Chinese: { bg: 'bg-[#F4EAE9]', fg: 'text-[#8F2924]', code: 'CN', Icon: UtensilsCrossed },
  'Street Food': { bg: 'bg-[#F7EFE2]', fg: 'text-[#9A5B0C]', code: 'SF', Icon: Flame },
  Healthy: { bg: 'bg-[#EAF3EC]', fg: 'text-[#1E6B3A]', code: 'HL', Icon: Leaf },
  Desserts: { bg: 'bg-[#F6EDF0]', fg: 'text-[#8A3452]', code: 'DS', Icon: CakeSlice },
  Seafood: { bg: 'bg-[#EAF1F5]', fg: 'text-[#1E5673]', code: 'SE', Icon: Fish },
};

export const CuisineTile: React.FC<{
  cuisine: string;
  id?: string;
  compact?: boolean;
}> = ({ cuisine, id, compact = false }) => {
  const style = CUISINE_STYLES[cuisine] ?? {
    bg: 'bg-surface-muted',
    fg: 'text-ink-muted',
    code: 'TG',
    Icon: UtensilsCrossed,
  };
  const Icon = style.Icon;

  if (compact) {
    return (
      <div
        className={`w-11 h-11 rounded-lg ${style.bg} ${style.fg} flex items-center justify-center shrink-0 border border-black/5`}
      >
        <Icon className="w-5 h-5" strokeWidth={1.7} />
      </div>
    );
  }

  return (
    <div
      className={`h-28 w-full rounded-lg ${style.bg} ${style.fg} relative overflow-hidden border border-black/5 flex flex-col justify-between p-3.5`}
    >
      <div className="flex items-start justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wider opacity-75">
          {id ?? style.code}
        </span>
        <Icon className="w-5 h-5 opacity-80" strokeWidth={1.6} />
      </div>
      <div className="flex items-end justify-between">
        <span className="font-display text-[20px] font-semibold tracking-tight leading-none">
          {cuisine}
        </span>
      </div>
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="w-24 h-24 absolute -bottom-7 -right-6 opacity-[0.08] pointer-events-none"
      >
        <circle cx="60" cy="60" r="46" fill="none" stroke="currentColor" strokeWidth="10" />
        <circle cx="60" cy="60" r="22" fill="none" stroke="currentColor" strokeWidth="6" />
      </svg>
    </div>
  );
};
