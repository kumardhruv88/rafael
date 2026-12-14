import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import type { Era } from '../content/types';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ───────────── Chip ─────────────
type ChipTone = 'neutral' | 'active' | 'saffron' | 'danger' | 'caution';
const chipTone: Record<ChipTone, string> = {
  neutral: 'border-line-strong text-fg-2',
  active: 'border-active-dim text-active bg-active/10',
  saffron: 'border-saffron/60 text-saffron bg-saffron/10',
  danger: 'border-danger/60 text-danger bg-danger/10',
  caution: 'border-caution/60 text-caution bg-caution/10',
};
export function Chip({ children, tone = 'neutral', className }: { children: ReactNode; tone?: ChipTone; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-[1px] font-mono text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap',
        chipTone[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export const ERA_CLASS: Record<Era, string> = {
  ww2: 'text-era-ww2 border-era-ww2/60',
  early: 'text-era-early border-era-early/60',
  coldwar: 'text-era-coldwar border-era-coldwar/60',
  gen4: 'text-era-gen4 border-era-gen4/60',
  gen45: 'text-era-gen45 border-era-gen45/60',
  gen5: 'text-era-gen5 border-era-gen5/60',
};

export function EraChip({ era, label }: { era: Era; label: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-[2px] border px-1.5 py-[1px] font-mono text-[10px] font-semibold uppercase tracking-wider',
        ERA_CLASS[era],
      )}
    >
      {label}
    </span>
  );
}

// ───────────── Buttons ─────────────
type Variant = 'primary' | 'secondary' | 'ghost';
const btnBase =
  'inline-flex items-center justify-between gap-3 rounded-[4px] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.1em] transition-colors duration-150 disabled:opacity-40 disabled:pointer-events-none';
const btnVariant: Record<Variant, string> = {
  primary: 'bg-active text-void hover:bg-[#6bffa6] shadow-[0_0_0_1px_var(--color-active),0_0_14px_rgba(61,255,138,.25)]',
  secondary: 'border border-line-strong text-fg hover:border-active hover:text-active bg-panel/60',
  ghost: 'text-fg-2 hover:text-fg hover:bg-raised',
};

export function Kbd({ children }: { children: ReactNode }) {
  return <span className="rounded-[2px] border border-current/40 px-1 text-[9px] opacity-70">{children}</span>;
}

export function Button({
  variant = 'secondary',
  kbd,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; kbd?: string }) {
  return (
    <button className={cx(btnBase, btnVariant[variant], className)} {...rest}>
      <span>{children}</span>
      {kbd && <Kbd>{kbd}</Kbd>}
    </button>
  );
}

export function ButtonLink({
  variant = 'secondary',
  kbd,
  className,
  children,
  ...rest
}: LinkProps & { variant?: Variant; kbd?: string }) {
  return (
    <Link className={cx(btnBase, btnVariant[variant], className)} {...rest}>
      <span>{children}</span>
      {kbd && <Kbd>{kbd}</Kbd>}
    </Link>
  );
}

// ───────────── Panel ─────────────
export function Panel({
  title,
  status,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  status?: 'live' | 'idle';
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx('glass flex min-h-0 flex-col', className)}>
      {title && (
        <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-fg">{title}</h2>
          {status && (
            <span
              className={cx('size-1.5 rounded-full', status === 'live' ? 'bg-active' : 'bg-fg-3')}
              style={status === 'live' ? { animation: 'pulse-dot 2s infinite' } : undefined}
            />
          )}
          <div className="ml-auto flex items-center gap-2">{actions}</div>
        </header>
      )}
      <div className={cx('min-h-0 flex-1', bodyClassName)}>{children}</div>
    </section>
  );
}

// ───────────── StatBar ─────────────
export function StatBar({ label, value, display }: { label: string; value: number; display?: string }) {
  const pct = Math.round(value * 100);
  const color = value > 0.75 ? 'bg-active' : value > 0.45 ? 'bg-info' : 'bg-caution';
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between">
        <span className="label">{label}</span>
        <span className="font-mono text-xs text-fg">{display ?? pct}</span>
      </div>
      <div className="h-1 w-full bg-line" role="meter" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={cx('h-full transition-[width] duration-500', color)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ───────────── Segmented control ─────────────
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex flex-wrap border border-line bg-panel">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors',
            o.value === value ? 'bg-active text-void' : 'text-fg-2 hover:text-fg hover:bg-raised',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export { cx };
