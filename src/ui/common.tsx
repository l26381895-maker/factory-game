import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { Game } from '../game/Game';
import { ITEMS, type ItemId } from '../game/data';

export const GameCtx = createContext<Game>(null as unknown as Game);
export function useGame(): Game {
  const g = useContext(GameCtx);
  useSyncExternalStore(g.subscribe, g.getVersion);
  return g;
}

type Variant = 'primary' | 'soft' | 'ghost' | 'danger' | 'teal';
const VAR: Record<Variant, string> = {
  primary: 'bg-gradient-to-b from-[#ffb36b] to-[#ff8a3d] text-white shadow-[0_4px_0_#d96d22] hover:brightness-105 active:translate-y-[2px] active:shadow-[0_2px_0_#d96d22]',
  teal: 'bg-gradient-to-b from-[#6fe3d8] to-[#35bfb2] text-white shadow-[0_4px_0_#269a8f] hover:brightness-105 active:translate-y-[2px] active:shadow-[0_2px_0_#269a8f]',
  soft: 'bg-white/80 text-slate-700 shadow-[0_3px_0_#cfd8df] hover:bg-white active:translate-y-[2px] active:shadow-[0_1px_0_#cfd8df] border border-slate-200',
  ghost: 'bg-transparent text-slate-600 hover:bg-slate-900/5',
  danger: 'bg-gradient-to-b from-[#ff8f8f] to-[#f25c5c] text-white shadow-[0_4px_0_#c43f3f] hover:brightness-105 active:translate-y-[2px] active:shadow-[0_2px_0_#c43f3f]',
};
export function Btn({ children, onClick, variant = 'soft', disabled, small, className = '', title }: { children: ReactNode; onClick?: () => void; variant?: Variant; disabled?: boolean; small?: boolean; className?: string; title?: string }) {
  const g = useContext(GameCtx);
  return (
    <button
      title={title}
      disabled={disabled}
      onMouseEnter={() => !disabled && g?.audio.hover()}
      onClick={() => { if (disabled) return; g?.audio.init(); g?.audio.click(); onClick?.(); }}
      className={`rounded-xl font-bold transition-all duration-100 select-none whitespace-nowrap ${small ? 'px-3 py-1.5 text-xs' : 'px-5 py-2.5 text-sm'} ${disabled ? 'opacity-45 cursor-not-allowed bg-slate-200 text-slate-500 shadow-none' : 'cursor-pointer ' + VAR[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Bar({ value, max = 1, color = '#4fd1c5', h = 8, bg = 'rgba(100,116,139,0.18)' }: { value: number; max?: number; color?: string; h?: number; bg?: string }) {
  const p = Math.max(0, Math.min(1, max > 0 ? value / max : 0)) * 100;
  return (
    <div className="w-full overflow-hidden rounded-full" style={{ height: h, background: bg }}>
      <div className="h-full rounded-full transition-all duration-300" style={{ width: `${p}%`, background: color }} />
    </div>
  );
}

export function ItemChip({ id, n, size = 'md' }: { id: ItemId; n?: number; size?: 'sm' | 'md' }) {
  const it = ITEMS[id];
  return (
    <span className={`inline-flex items-center gap-1 rounded-lg font-bold ${size === 'sm' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-xs'}`} style={{ background: it.color + '33', color: '#334155', border: `1px solid ${it.color}66` }}>
      <span>{it.icon}</span>
      {n !== undefined && <span>×{n}</span>}
      {size === 'md' && <span className="font-semibold opacity-80">{it.name}</span>}
    </span>
  );
}

export function Card({ children, className = '', title, right }: { children: ReactNode; className?: string; title?: ReactNode; right?: ReactNode }) {
  return (
    <div className={`rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-extrabold tracking-wide text-slate-700">{title}</div>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

export function Stat({ label, value, sub, color = '#334155', icon }: { label: string; value: ReactNode; sub?: ReactNode; color?: string; icon?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/75 px-4 py-3 shadow-sm">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{icon && <span>{icon}</span>}{label}</div>
      <div className="mt-0.5 text-2xl font-black" style={{ color }}>{value}</div>
      {sub && <div className="text-xs font-semibold text-slate-500">{sub}</div>}
    </div>
  );
}

export function Key({ k }: { k: string }) {
  return <kbd className="inline-flex min-w-[1.6rem] items-center justify-center rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-black text-slate-700 shadow-[0_2px_0_#cbd5e1]">{k}</kbd>;
}

export function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="block">
      <div className="mb-1 flex justify-between text-xs font-bold text-slate-600"><span>{label}</span><span className="text-slate-500">{fmt ? fmt(value) : value}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  const g = useContext(GameCtx);
  return (
    <button onClick={() => { g.audio.click(); onChange(!on); }} className="flex w-full items-center justify-between rounded-xl px-1 py-1 text-xs font-bold text-slate-600">
      <span>{label}</span>
      <span className={`relative h-6 w-11 rounded-full transition-colors ${on ? 'bg-[#4fd1c5]' : 'bg-slate-300'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} /></span>
    </button>
  );
}

export const STATE_BADGE: Record<string, { bg: string; fg: string; label: string }> = {
  off: { bg: '#e2e8f0', fg: '#64748b', label: 'Выключена' },
  idle: { bg: '#fff3c4', fg: '#a07a0a', label: 'Ожидает сырьё' },
  working: { bg: '#d3f5e0', fg: '#1d8a50', label: 'Работает' },
  producing: { bg: '#cdeefa', fg: '#1b7fa3', label: 'Производит' },
  overload: { bg: '#ffe0c7', fg: '#c25a0d', label: 'Перегружена' },
  fault: { bg: '#ffd5d5', fg: '#c93131', label: 'Неисправна' },
};
export function StateBadge({ state }: { state: string }) {
  const s = STATE_BADGE[state];
  return <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold" style={{ background: s.bg, color: s.fg }}><span className="h-2 w-2 rounded-full" style={{ background: s.fg }} />{s.label}</span>;
}
