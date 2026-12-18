import { useState, type ReactNode } from 'react';
import { Bar, Btn, Card, ItemChip, Stat, StateBadge, useGame } from './common';
import { MachineControls } from './MachinePanel';
import { FinanceTab, WorkersTab, ResearchTab, OrdersTab, SettingsTab } from './Tablet2';
import { ACHIEVEMENTS, ITEMS, ITEM_IDS, MACHINES, MACHINE_IDS, ZONES, RAW_IDS, type ItemId } from '../game/data';
import { MISSIONS } from '../game/Missions';
import { Belt } from '../game/ConveyorSystem';
import { fmtMoney, fmtNum } from '../game/utils';

const TABS: [string, string, string][] = [
  ['overview', 'Обзор завода', '🏭'], ['production', 'Производство', '📊'], ['machines', 'Станки', '⚙️'], ['warehouse', 'Склад', '📦'], ['finance', 'Финансы', '💰'],
  ['workers', 'Работники', '👷'], ['research', 'Исследования', '🔬'], ['orders', 'Заказы', '📜'], ['settings', 'Настройки', '🎛️'],
];

export function Tablet() {
  const g = useGame();
  if (g.mode !== 'tablet') return null;
  const tab = g.tabletTab;
  return (
    <div className="fade-in absolute inset-0 z-20 flex items-center justify-center bg-slate-900/30 p-3 backdrop-blur-[2px]">
      <div className="glass pop flex h-[min(780px,92vh)] w-[min(1240px,97vw)] overflow-hidden rounded-[28px]">
        <div className="flex w-[74px] shrink-0 flex-col items-center gap-1.5 border-r border-slate-200/70 bg-white/50 py-3 md:w-[190px] md:items-stretch md:px-3">
          <div className="mb-2 hidden px-2 md:block"><div className="title-shine text-lg font-black leading-none">MOTIVA</div><div className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">Планшет</div></div>
          {TABS.map(([id, name, icon]) => (
            <button key={id} onClick={() => { g.tabletTab = id; g.audio.click(); g.bump(); }} onMouseEnter={() => g.audio.hover()}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-extrabold transition-all ${tab === id ? 'bg-gradient-to-r from-[#ffb36b] to-[#ff8a3d] text-white shadow-md' : 'text-slate-600 hover:bg-white/80'}`}>
              <span className="text-lg">{icon}</span><span className="hidden md:inline">{name}</span>
            </button>
          ))}
          <div className="mt-auto hidden px-2 text-[11px] font-bold text-slate-400 md:block">Tab / Esc — закрыть</div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-slate-200/70 px-6 py-3">
            <h2 className="text-xl font-black text-slate-700">{TABS.find((t) => t[0] === tab)?.[1]}</h2>
            <div className="flex items-center gap-4 text-sm font-black text-slate-600"><span className="text-[#2fa866]">{fmtMoney(g.economy.money)}</span><span>День {g.day} · {g.clockStr}</span><Btn small onClick={() => g.closeTablet()}>✕</Btn></div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-5">
            {tab === 'overview' && <Overview />}
            {tab === 'production' && <Production />}
            {tab === 'machines' && <MachinesTab />}
            {tab === 'warehouse' && <Warehouse />}
            {tab === 'finance' && <FinanceTab />}
            {tab === 'workers' && <WorkersTab />}
            {tab === 'research' && <ResearchTab />}
            {tab === 'orders' && <OrdersTab />}
            {tab === 'settings' && <SettingsTab />}
          </div>
        </div>
      </div>
    </div>
  );
}

function Grid({ children, cols = 4 }: { children: ReactNode; cols?: number }) {
  return <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${cols === 4 ? 200 : 260}px, 1fr))` }}>{children}</div>;
}

function Overview() {
  const g = useGame();
  const ms = g.factory.machines();
  const maxKW = ms.reduce((s, m) => s + m.def.power, 0);
  const net = g.economy.todayIncome - g.economy.todayExpense;
  const cur = g.missions.current();
  return (
    <div className="space-y-4">
      <Grid>
        <Stat icon="💵" label="Баланс" value={fmtMoney(g.economy.money)} color="#2fa866" sub={`Заработано за всё время: ${fmtMoney(g.economy.totalIncome)}`} />
        <Stat icon="📈" label="Доход сегодня" value={fmtMoney(g.economy.todayIncome)} color="#2f86c9" />
        <Stat icon="📉" label="Расход сегодня" value={fmtMoney(g.economy.todayExpense)} color="#e0782d" />
        <Stat icon="🧾" label="Чистая прибыль" value={(net >= 0 ? '+' : '') + fmtMoney(net)} color={net >= 0 ? '#2fa866' : '#e04f4f'} />
      </Grid>
      <Grid>
        <Stat icon="⚡" label="Электроэнергия" value={`${g.powerKW.toFixed(0)} кВт`} sub={<Bar value={g.powerKW} max={Math.max(1, maxKW)} color="#ffd25e" h={6} />} />
        <Stat icon="🏭" label="Выпуск в минуту" value={`${g.ratePerMin().toFixed(0)} шт.`} sub={`Всего: ${fmtNum(g.stats.totalProduced)}`} />
        <Stat icon="⚙️" label="Станки" value={`${g.machinesWorking} / ${ms.length}`} sub="работают / всего" />
        <Stat icon="👷" label="Команда" value={`${g.employees.workers.length} / ${g.employees.maxWorkers()}`} sub={`Зарплаты: ${fmtMoney(g.employees.dailySalaries())}/день`} />
      </Grid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="🗝️ Расширение завода">
          <div className="space-y-2">
            {ZONES.map((z) => (
              <div key={z.id} className="flex items-center justify-between rounded-xl bg-white/70 px-3 py-2">
                <div><div className="text-sm font-extrabold text-slate-700">{z.name}</div><div className="text-[11px] font-semibold text-slate-500">{z.x1 - z.x0}×{z.z1 - z.z0} м · {(z.x1 - z.x0) * (z.z1 - z.z0)} клеток</div></div>
                {g.unlockedZones.has(z.id) ? <span className="rounded-full bg-[#d3f5e0] px-3 py-1 text-xs font-black text-[#1d8a50]">Открыта</span> : <Btn small variant="primary" disabled={g.economy.money < z.cost} onClick={() => g.buyZone(z.id)}>Открыть {fmtMoney(z.cost)}</Btn>}
              </div>
            ))}
          </div>
        </Card>
        <Card title="🎯 Цели" right={<span className="text-xs font-bold text-slate-500">{g.missions.done.size}/{MISSIONS.length}</span>}>
          <div className="max-h-[230px] space-y-1.5 overflow-auto pr-1">
            {MISSIONS.map((m) => {
              const done = g.missions.done.has(m.id); const isCur = cur?.id === m.id;
              return (
                <div key={m.id} className={`rounded-xl px-3 py-1.5 ${isCur ? 'bg-[#fff1e3] ring-1 ring-[#ffb36b]' : 'bg-white/60'}`}>
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-700"><span>{done ? '✅' : isCur ? '🎯' : '⬜'} {m.title}</span><span className="text-slate-400">+${m.reward}</span></div>
                  {isCur && <><div className="my-1 text-[11px] font-semibold text-slate-500">{m.hint}</div><Bar value={m.progress(g)} color="#ff9a4d" h={5} /></>}
                </div>
              );
            })}
          </div>
        </Card>
      </div>
      <Card title="🏆 Достижения" right={<span className="text-xs font-bold text-slate-500">{g.missions.achieved.size}/{ACHIEVEMENTS.length}</span>}>
        <Grid cols={3}>
          {ACHIEVEMENTS.map((a) => { const ok = g.missions.achieved.has(a.id); return (
            <div key={a.id} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${ok ? 'bg-[#fff6d6]' : 'bg-white/60 opacity-70'}`}>
              <div className={`text-2xl ${ok ? '' : 'grayscale'}`}>{a.icon}</div>
              <div><div className="text-xs font-extrabold text-slate-700">{a.name}</div><div className="text-[11px] font-semibold text-slate-500">{a.desc}</div><div className="text-[10px] font-black text-[#e0782d]">+${a.reward}</div></div>
            </div>); })}
        </Grid>
      </Card>
    </div>
  );
}

function Production() {
  const g = useGame();
  const ms = g.factory.machines();
  const states = ['working', 'idle', 'overload', 'fault', 'off'] as const;
  let onBelts = 0; for (const t of g.factory.things) if (t instanceof Belt) onBelts += t.items.length;
  return (
    <div className="space-y-4">
      <Grid>
        {states.map((s) => <div key={s} className="rounded-2xl border border-slate-200/80 bg-white/70 p-3"><StateBadge state={s} /><div className="mt-1 text-2xl font-black text-slate-700">{ms.filter((m) => m.state === s).length}</div></div>)}
        <Stat icon="🛤️" label="Конвейеры" value={g.factory.beltCount()} sub={`Предметов в пути: ${onBelts} · скорость ${g.beltSpeed().toFixed(1)} кл/с`} />
      </Grid>
      <Card title="📦 Выпуск продукции">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-[11px] font-black uppercase tracking-wider text-slate-400"><th className="py-1">Предмет</th><th>Выпущено</th><th>В минуту</th><th>На складе</th><th>Цена</th></tr></thead>
          <tbody>
            {ITEM_IDS.filter((i) => ITEMS[i].kind !== 'raw').map((i) => (
              <tr key={i} className="border-t border-slate-200/60 font-bold text-slate-700"><td className="py-1.5"><ItemChip id={i} /></td><td>{fmtNum(g.stats.produced[i] ?? 0)}</td><td>{g.ratePerMin(i).toFixed(1)}</td><td>{g.inventory.get(i)}</td><td className="text-[#2fa866]">{fmtMoney(g.sellValue(i))}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card title="🧪 Рецепты производства">
        <div className="grid gap-2 lg:grid-cols-2">
          {MACHINE_IDS.filter((id) => MACHINES[id].recipes.length).flatMap((id) => MACHINES[id].recipes.map((r) => {
            const locked = !!MACHINES[id].unlock && !g.research.has(MACHINES[id].unlock);
            const inV = (Object.keys(r.inputs) as ItemId[]).reduce((s, k) => s + (r.inputs[k] ?? 0) * (ITEMS[k].buy ?? ITEMS[k].price), 0);
            const outV = (Object.keys(r.outputs) as ItemId[]).reduce((s, k) => s + (r.outputs[k] ?? 0) * ITEMS[k].price, 0);
            return (
              <div key={id + r.id} className={`flex flex-wrap items-center gap-1.5 rounded-xl bg-white/70 px-3 py-2 ${locked ? 'opacity-50' : ''}`}>
                <span className="w-32 text-[11px] font-black text-slate-500">{MACHINES[id].icon} {MACHINES[id].name}{locked ? ' 🔒' : ''}</span>
                {(Object.keys(r.inputs) as ItemId[]).map((k) => <ItemChip key={k} id={k} n={r.inputs[k]} size="sm" />)}<span className="font-black text-slate-400">→</span>
                {(Object.keys(r.outputs) as ItemId[]).map((k) => <ItemChip key={k} id={k} n={r.outputs[k]} size="sm" />)}
                <span className="ml-auto text-[11px] font-bold text-slate-500">{r.time}с · <span className={outV >= inV ? 'text-[#2fa866]' : 'text-[#e04f4f]'}>{outV >= inV ? '+' : ''}{fmtMoney(outV - inV)}</span></span>
              </div>
            );
          }))}
        </div>
      </Card>
    </div>
  );
}

function MachinesTab() {
  const g = useGame();
  const [open, setOpen] = useState<number | null>(null);
  const ms = g.factory.machines();
  if (!ms.length) return <div className="rounded-2xl bg-white/60 p-8 text-center text-sm font-bold text-slate-500">Станков пока нет. Нажмите B в игре, чтобы купить и поставить станок.</div>;
  return (
    <div className="space-y-2">
      {ms.map((m) => (
        <div key={m.id} className="rounded-2xl border border-slate-200/80 bg-white/70">
          <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <span className="text-2xl">{m.def.icon}</span>
            <div className="min-w-[160px]"><div className="text-sm font-black text-slate-700">{m.def.name} <span className="text-slate-400">#{m.id}</span></div><div className="text-[11px] font-semibold text-slate-500">{m.recipe?.name ?? (m.filter ? `Фильтр: ${ITEMS[m.filter].name}` : 'Сортировка')} · {m.cx},{m.cz}</div></div>
            <StateBadge state={m.shown} />
            <div className="text-xs font-bold text-slate-500">{m.def.sorter ? '' : `${m.perMinute(g).toFixed(1)}/мин`} · {m.powerKW.toFixed(0)} кВт</div>
            <div className="ml-auto flex gap-2">
              <Btn small variant={m.enabled ? 'danger' : 'primary'} onClick={() => { if (!m.enabled && !m.def.sorter && !m.hasInLink(g)) m.loadFromStock(g); m.setPower(!m.enabled, g); g.bump(); }}>{m.enabled ? '■' : '▶'}</Btn>
              <Btn small onClick={() => setOpen(open === m.id ? null : m.id)}>{open === m.id ? 'Свернуть' : 'Управление'}</Btn>
            </div>
          </div>
          {open === m.id && <div className="border-t border-slate-200/70 p-4"><MachineControls m={m} /></div>}
        </div>
      ))}
    </div>
  );
}

function Warehouse() {
  const g = useGame(); const inv = g.inventory; const cap = inv.capacity();
  return (
    <div className="space-y-4">
      <Card title="📦 Вместимость склада (на каждый вид)" right={<span className="text-xs font-bold text-slate-500">до {cap} шт.</span>}>
        <Bar value={inv.total()} max={cap * ITEM_IDS.length} color="#6cc9e8" h={10} />
        <div className="mt-1 text-xs font-semibold text-slate-500">Всего предметов: {inv.total()}. Расширение склада — вкладка «Исследования».</div>
      </Card>
      <Card title="Запасы и рынок">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-[11px] font-black uppercase tracking-wider text-slate-400"><th className="py-1">Предмет</th><th>Запас</th><th>Продажа</th><th>Закупка</th><th className="text-right">Действия</th></tr></thead>
          <tbody>
            {ITEM_IDS.map((i) => {
              const raw = RAW_IDS.includes(i); const have = inv.get(i); const tr = g.economy.trend[i];
              return (
                <tr key={i} className="border-t border-slate-200/60 font-bold text-slate-700">
                  <td className="py-1.5"><ItemChip id={i} /></td>
                  <td><div className="w-24"><span>{have}</span><Bar value={have} max={cap} color={ITEMS[i].color} h={4} /></div></td>
                  <td className="text-[#2fa866]">{fmtMoney(g.sellValue(i))} <span className={tr >= 0 ? 'text-[#2fa866]' : 'text-[#e04f4f]'}>{tr >= 0.002 ? '▲' : tr <= -0.002 ? '▼' : '–'}</span></td>
                  <td>{raw ? fmtMoney(g.economy.buyPrice(i)) : '—'}</td>
                  <td><div className="flex justify-end gap-1.5">
                    {raw && <><Btn small variant="teal" disabled={g.economy.money < g.economy.buyPrice(i) * 10} onClick={() => { const e = g.buyRaw(i, 10); if (e) g.toast(e, 'warn'); }}>+10</Btn><Btn small variant="teal" disabled={g.economy.money < g.economy.buyPrice(i) * 50} onClick={() => { const e = g.buyRaw(i, 50); if (e) g.toast(e, 'warn'); }}>+50</Btn></>}
                    <Btn small variant="primary" disabled={have < 1} onClick={() => { g.sellStock(i, 10); }}>Продать 10</Btn>
                    <Btn small variant="primary" disabled={have < 1} onClick={() => { g.sellStock(i, have); }}>Всё</Btn>
                  </div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
