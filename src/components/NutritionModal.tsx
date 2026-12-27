import React, { useState } from 'react';
import { Flame, Plus, X } from 'lucide-react';
import {
  DAILY_TARGETS,
  NUTRITION_ESTIMATE_NOTE,
  buildDailyValueRows,
  type CartNutritionAggregate,
  type MacroBreakdown,
} from '../lib/nutrition.ts';

export const MACRO_COLORS = {
  protein: '#15803D', // emerald-700
  carbs: '#E85D04', // Twiggy orange
  fat: '#D97706', // amber-600
  fiber: '#0F766E', // teal-700
  sugar: '#B45309', // amber-700
  sodium: '#5D5852', // ink-muted
} as const;

export const MacroBar: React.FC<{ macros: MacroBreakdown; compact?: boolean }> = ({
  macros,
  compact = false,
}) => {
  const heightClass = compact ? 'h-2' : 'h-2.5';
  return (
    <div className="space-y-1.5">
      <div
        className={`w-full ${heightClass} rounded-full overflow-hidden bg-surface-muted flex`}
        role="img"
        aria-label={`Macro split: ${macros.proteinPct}% protein, ${macros.carbsPct}% carbs, ${macros.fatPct}% fat`}
      >
        <div
          style={{ width: `${macros.proteinPct}%`, backgroundColor: MACRO_COLORS.protein }}
          className="h-full transition-all duration-300"
          title={`Protein: ${macros.proteinG}g (${macros.proteinPct}%)`}
        />
        <div
          style={{ width: `${macros.carbsPct}%`, backgroundColor: MACRO_COLORS.carbs }}
          className="h-full transition-all duration-300"
          title={`Carbs: ${macros.carbsG}g (${macros.carbsPct}%)`}
        />
        <div
          style={{ width: `${macros.fatPct}%`, backgroundColor: MACRO_COLORS.fat }}
          className="h-full transition-all duration-300"
          title={`Fat: ${macros.fatG}g (${macros.fatPct}%)`}
        />
      </div>
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <span
            className="w-2 h-2 rounded-full inline-block"
            style={{ backgroundColor: MACRO_COLORS.protein }}
          />
          {macros.proteinG}g P ({macros.proteinPct}%)
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className="w-2 h-2 rounded-full inline-block"
            style={{ backgroundColor: MACRO_COLORS.carbs }}
          />
          {macros.carbsG}g C ({macros.carbsPct}%)
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className="w-2 h-2 rounded-full inline-block"
            style={{ backgroundColor: MACRO_COLORS.fat }}
          />
          {macros.fatG}g F ({macros.fatPct}%)
        </span>
      </div>
    </div>
  );
};

export const MacroDonutChart: React.FC<{ macros: MacroBreakdown }> = ({ macros }) => {
  const [hovered, setHovered] = useState<'protein' | 'carbs' | 'fat' | null>(null);

  const size = 176;
  const stroke = 20;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const segments: Array<{
    key: 'protein' | 'carbs' | 'fat';
    label: string;
    grams: number;
    kcal: number;
    pct: number;
    color: string;
  }> = [
    {
      key: 'protein',
      label: 'Protein',
      grams: macros.proteinG,
      kcal: macros.proteinKcal,
      pct: macros.proteinPct,
      color: MACRO_COLORS.protein,
    },
    {
      key: 'carbs',
      label: 'Carbs',
      grams: macros.carbsG,
      kcal: macros.carbsKcal,
      pct: macros.carbsPct,
      color: MACRO_COLORS.carbs,
    },
    {
      key: 'fat',
      label: 'Fat',
      grams: macros.fatG,
      kcal: macros.fatKcal,
      pct: macros.fatPct,
      color: MACRO_COLORS.fat,
    },
  ];

  let cumulativeOffset = 0;
  const activeSeg = hovered ? segments.find((s) => s.key === hovered) : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-90 w-full h-full">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#EFEAE2"
            strokeWidth={stroke}
          />
          {segments.map((seg) => {
            const len = (seg.pct / 100) * circumference;
            const dashOffset = -cumulativeOffset;
            cumulativeOffset += len;
            const isDimmed = hovered !== null && hovered !== seg.key;
            return (
              <circle
                key={seg.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={hovered === seg.key ? stroke + 3 : stroke}
                strokeDasharray={`${Math.max(0, len - 2)} ${circumference}`}
                strokeDashoffset={dashOffset}
                strokeLinecap="butt"
                opacity={isDimmed ? 0.35 : 1}
                className="transition-all duration-200 cursor-pointer"
                onMouseEnter={() => setHovered(seg.key)}
                onMouseLeave={() => setHovered(null)}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          {activeSeg ? (
            <>
              <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                {activeSeg.label}
              </span>
              <span className="font-mono text-[26px] font-semibold text-ink tabular-nums leading-tight">
                {activeSeg.grams}g
              </span>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {activeSeg.pct}% · {activeSeg.kcal} kcal
              </span>
            </>
          ) : (
            <>
              <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Energy
              </span>
              <span className="font-mono text-[26px] font-semibold text-ink tabular-nums leading-tight">
                {macros.calories}
              </span>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                kcal · {Math.round((macros.calories / DAILY_TARGETS.calories) * 100)}% DV
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg) => (
          <div
            key={seg.key}
            onMouseEnter={() => setHovered(seg.key)}
            onMouseLeave={() => setHovered(null)}
            className={`flex items-center justify-between px-3 py-2 rounded-lg border transition-colors cursor-default ${
              hovered === seg.key ? 'border-ink/25 bg-surface-muted/60' : 'border-line bg-canvas'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: seg.color }}
              />
              <div>
                <p className="text-[13px] font-medium text-ink leading-none">{seg.label}</p>
                <p className="font-mono text-[11px] text-ink-muted tabular-nums mt-0.5">
                  {seg.kcal} kcal
                </p>
              </div>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-[14px] font-semibold text-ink leading-none">{seg.grams}g</p>
              <p className="text-[11px] text-ink-muted mt-0.5">{seg.pct}% cal</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const DailyValueMeters: React.FC<{ macros: MacroBreakdown }> = ({ macros }) => {
  const rows = buildDailyValueRows(macros);
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h3 className="text-[14px] font-semibold text-ink">Daily Value breakdown</h3>
        <span className="font-mono text-[11px] text-ink-muted">Ref: 2,000 kcal diet</span>
      </div>
      <div className="space-y-2.5">
        {rows.map((row) => {
          const widthPct = Math.min(100, row.dvPct);
          const overHigh = (row.key === 'sodium' || row.key === 'satfat' || row.key === 'sugar') && row.dvPct >= 45;
          return (
            <div key={row.key} className="space-y-1">
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="text-ink">{row.label}</span>
                <span className="font-mono text-[12px] tabular-nums text-ink-muted">
                  <span className="text-ink font-medium">
                    {row.amount}
                    {row.unit}
                  </span>{' '}
                  / {row.dailyTarget}
                  {row.unit} ·{' '}
                  <span className={overHigh ? 'text-amber-700 font-semibold' : 'text-ink-muted'}>
                    {row.dvPct}% DV
                  </span>
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: overHigh ? '#B45309' : MACRO_COLORS[row.tone],
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="pt-2 border-t border-line flex items-center justify-between text-[12px] font-mono tabular-nums text-ink-muted">
        <span>Cholesterol (est.)</span>
        <span className="text-ink font-medium">{macros.cholesterolMg} mg</span>
      </div>
    </div>
  );
};

export interface CartContributionMetric {
  key: 'calories' | 'proteinG' | 'carbsG' | 'fatG';
  label: string;
  unit: string;
  color: string;
}

const CONTRIBUTION_METRICS: CartContributionMetric[] = [
  { key: 'calories', label: 'Calories', unit: 'kcal', color: '#171614' },
  { key: 'proteinG', label: 'Protein', unit: 'g', color: MACRO_COLORS.protein },
  { key: 'carbsG', label: 'Carbs', unit: 'g', color: MACRO_COLORS.carbs },
  { key: 'fatG', label: 'Fat', unit: 'g', color: MACRO_COLORS.fat },
];

export const CartContributionChart: React.FC<{
  aggregate: CartNutritionAggregate;
  onSelectDish?: (dishId: string) => void;
}> = ({ aggregate, onSelectDish }) => {
  const [metric, setMetric] = useState<CartContributionMetric['key']>('calories');
  const activeMetric = CONTRIBUTION_METRICS.find((m) => m.key === metric)!;
  const totalVal = Math.max(1, aggregate.totals[metric]);
  const sorted = [...aggregate.items].sort(
    (a, b) => b.lineTotal[metric] - a.lineTotal[metric]
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-ink">Per-item contribution</h3>
        <div className="inline-flex items-center border border-line rounded-lg bg-canvas p-0.5">
          {CONTRIBUTION_METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setMetric(m.key)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                metric === m.key
                  ? 'bg-surface text-ink border border-line/80 shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        {sorted.map((item) => {
          const val = item.lineTotal[metric];
          const pct = Math.round((val / totalVal) * 100);
          return (
            <button
              key={item.dishId}
              type="button"
              onClick={() => onSelectDish?.(item.dishId)}
              className="w-full text-left group cursor-pointer"
            >
              <div className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className="text-ink group-hover:text-brand transition-colors truncate">
                  {item.quantity}× {item.dishName}
                </span>
                <span className="font-mono text-[12px] tabular-nums text-ink-muted shrink-0">
                  <span className="text-ink font-medium">
                    {val} {activeMetric.unit}
                  </span>{' '}
                  · {pct}%
                </span>
              </div>
              <div className="mt-1 h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(4, pct)}%`, backgroundColor: activeMetric.color }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface NutritionModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  singleMacros?: MacroBreakdown;
  cartAggregate?: CartNutritionAggregate;
  onAddToCart?: () => void;
  addingToCart?: boolean;
  disableAdd?: boolean;
}

export const NutritionModal: React.FC<NutritionModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  singleMacros,
  cartAggregate,
  onAddToCart,
  addingToCart,
  disableAdd,
}) => {
  const [selectedDishId, setSelectedDishId] = useState<string>('__ALL__');

  if (!open) return null;

  const isCartMode = Boolean(cartAggregate && cartAggregate.items.length > 0);
  const selectedCartItem =
    isCartMode && selectedDishId !== '__ALL__'
      ? cartAggregate!.items.find((i) => i.dishId === selectedDishId)
      : undefined;

  const activeMacros = selectedCartItem
    ? selectedCartItem.lineTotal
    : isCartMode
      ? cartAggregate!.totals
      : singleMacros;

  if (!activeMacros) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-surface border border-line rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-wider text-brand flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              Nutrition & macro breakdown · {activeMacros.categoryTag}
            </p>
            <h2 className="text-[22px] font-semibold tracking-tight text-ink mt-1 truncate">
              {selectedCartItem ? `${selectedCartItem.quantity}× ${selectedCartItem.dishName}` : title}
            </h2>
            <p className="text-[13px] text-ink-muted mt-0.5">
              {subtitle ? `${subtitle} · ` : ''}
              {activeMacros.servingLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted cursor-pointer shrink-0"
            aria-label="Close nutrition breakdown"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cart item switcher tabs */}
        {isCartMode && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedDishId('__ALL__')}
              className={`px-3 py-1.5 rounded-lg border text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedDishId === '__ALL__'
                  ? 'bg-ink text-white border-ink'
                  : 'bg-canvas text-ink-muted border-line hover:text-ink'
              }`}
            >
              All cart items ({cartAggregate!.totals.calories} kcal)
            </button>
            {cartAggregate!.items.map((item) => (
              <button
                key={item.dishId}
                type="button"
                onClick={() => setSelectedDishId(item.dishId)}
                className={`px-3 py-1.5 rounded-lg border text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectedDishId === item.dishId
                    ? 'bg-ink text-white border-ink'
                    : 'bg-canvas text-ink-muted border-line hover:text-ink'
                }`}
              >
                {item.quantity}× {item.dishName}
              </button>
            ))}
          </div>
        )}

        {/* Headline KPI strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="border border-line rounded-lg bg-canvas p-3">
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">Calories</p>
            <p className="font-mono text-[22px] font-semibold text-ink tabular-nums mt-0.5">
              {activeMacros.calories}
            </p>
            <p className="font-mono text-[11px] text-ink-muted tabular-nums">kcal</p>
          </div>
          <div className="border border-line rounded-lg bg-canvas p-3">
            <p className="text-[11px] uppercase tracking-wider text-emerald-700">Protein</p>
            <p className="font-mono text-[22px] font-semibold text-ink tabular-nums mt-0.5">
              {activeMacros.proteinG}g
            </p>
            <p className="font-mono text-[11px] text-ink-muted tabular-nums">
              {activeMacros.proteinPct}% of kcal
            </p>
          </div>
          <div className="border border-line rounded-lg bg-canvas p-3">
            <p className="text-[11px] uppercase tracking-wider text-brand">Carbs</p>
            <p className="font-mono text-[22px] font-semibold text-ink tabular-nums mt-0.5">
              {activeMacros.carbsG}g
            </p>
            <p className="font-mono text-[11px] text-ink-muted tabular-nums">
              {activeMacros.carbsPct}% of kcal
            </p>
          </div>
          <div className="border border-line rounded-lg bg-canvas p-3">
            <p className="text-[11px] uppercase tracking-wider text-amber-700">Total Fat</p>
            <p className="font-mono text-[22px] font-semibold text-ink tabular-nums mt-0.5">
              {activeMacros.fatG}g
            </p>
            <p className="font-mono text-[11px] text-ink-muted tabular-nums">
              {activeMacros.fatPct}% of kcal
            </p>
          </div>
        </div>

        {/* Interactive Donut Chart */}
        <div className="pt-1">
          <h3 className="text-[14px] font-semibold text-ink mb-3">Caloric macro split</h3>
          <MacroDonutChart macros={activeMacros} />
        </div>

        {/* Per-item chart (Cart overview mode only) */}
        {isCartMode && selectedDishId === '__ALL__' && cartAggregate!.items.length > 0 && (
          <div className="pt-4 border-t border-line">
            <CartContributionChart
              aggregate={cartAggregate!}
              onSelectDish={(id) => setSelectedDishId(id)}
            />
          </div>
        )}

        {/* Daily Value horizontal meters */}
        <div className="pt-4 border-t border-line">
          <DailyValueMeters macros={activeMacros} />
        </div>

        {/* Footer actions & honest note */}
        <div className="pt-4 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[11px] text-ink-muted max-w-md leading-snug">
            {NUTRITION_ESTIMATE_NOTE}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            {onAddToCart && (
              <button
                type="button"
                disabled={disableAdd || addingToCart}
                onClick={onAddToCart}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-[13px] font-medium cursor-pointer disabled:opacity-45"
              >
                <Plus className="w-3.5 h-3.5" />
                {addingToCart ? 'Adding...' : 'Add to cart'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-muted text-[13px] font-medium text-ink cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
