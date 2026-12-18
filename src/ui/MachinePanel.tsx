import { Bar, Btn, Card, ItemChip, StateBadge, useGame } from './common';
import { Machine, UPGRADE_NAMES, type UpgradeKind } from '../game/Machines';
import { Loader, Unloader, Container, Junction } from '../game/ConveyorSystem';
import type { GridThing } from '../game/GridThing';
import { ITEMS, ITEM_IDS, MAX_UPGRADE, RAW_IDS, ROLES, buildDef, type ItemId } from '../game/data';
import { fmtMoney, fmtNum } from '../game/utils';

export function MachineControls({ m, compact = false }: { m: Machine; compact?: boolean }) {
  const g = useGame();
  const r = m.recipe;
  const ops = g.employees.workers.filter((w) => w.role === 'operator');
  const oc = [1, 1.25, 1.5];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2"><span className="text-2xl">{m.def.icon}</span><div><div className="text-base font-black text-slate-700">{m.def.name}</div><div className="text-[11px] font-semibold text-slate-500">{m.reason}</div></div></div>
        <StateBadge state={m.shown} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Выпуск', m.def.sorter ? '—' : `${fmtNum(m.perMinute(g), 1)}/мин`],
          ['Мощность', `${m.powerKW.toFixed(1)} / ${m.def.power} кВт`],
          ['Цикл', r ? `${(r.time / m.speedNow).toFixed(1)} с` : '—'],
          ['Произведено', fmtNum(m.totalProduced)],
        ].map(([l, v]) => (<div key={l} className="rounded-xl bg-white/70 px-3 py-2"><div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{l}</div><div className="text-sm font-black text-slate-700">{v}</div></div>))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><div className="mb-1 flex justify-between text-[11px] font-bold text-slate-500"><span>Износ</span><span>{m.wear.toFixed(0)}%</span></div><Bar value={m.wear} max={100} color="#ff9a4d" /></div>
        <div><div className="mb-1 flex justify-between text-[11px] font-bold text-slate-500"><span>Нагрев {m.overclock > 1 ? `(разгон ×${m.overclock})` : ''}</span><span>{m.heat.toFixed(0)}%</span></div><Bar value={m.heat} max={100} color={m.heat > 70 ? '#ff6b6b' : '#6cc9e8'} /></div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Btn small variant={m.enabled ? 'danger' : 'primary'} onClick={() => { if (!m.enabled && !m.def.sorter && !m.hasInLink(g)) m.loadFromStock(g); m.setPower(!m.enabled, g); g.bump(); }}>{m.enabled ? '■ Остановить' : '▶ Запустить'}</Btn>
        {!m.def.sorter && <Btn small onClick={() => { const n = m.loadFromStock(g); g.toast(n ? `Загружено: ${n}` : 'Нет подходящего сырья на складе', n ? 'ok' : 'warn'); g.bump(); }}>📥 Загрузить со склада</Btn>}
        {!m.def.sorter && <Btn small onClick={() => { const n = m.collectOutput(g); g.toast(n ? `На склад: ${n}` : 'Нечего забирать', n ? 'ok' : 'info'); g.bump(); }}>📤 Забрать продукцию</Btn>}
        {m.fault && <Btn small variant="primary" onClick={() => { if (g.economy.spend(m.repairCost(), 'maintenance', `Ремонт: ${m.def.name}`, g.time)) { m.repair(); g.audio.repair(); } else g.toast('Недостаточно средств', 'warn'); g.bump(); }}>🔧 Ремонт {fmtMoney(m.repairCost())}</Btn>}
        {!m.def.sorter && <Btn small onClick={() => { const i = oc.indexOf(m.overclock); m.overclock = oc[(i + 1) % oc.length]; g.bump(); }}>🚀 Разгон ×{m.overclock}</Btn>}
        {g.mode === 'tablet' && <Btn small onClick={() => g.teleportTo(m)}>📍 Подойти</Btn>}
      </div>

      {m.def.sorter && (
        <Card title="Фильтр сортировки (вперёд идёт выбранный предмет)">
          <FilterGrid cur={m.filter} onPick={(f) => { m.filter = f; g.bump(); }} />
        </Card>
      )}

      {!m.def.sorter && (
        <Card title="Рецепт">
          <div className="grid gap-2">
            {m.def.recipes.map((rc, i) => (
              <button key={rc.id} onClick={() => { m.setRecipe(i, g); g.audio.click(); g.bump(); }} className={`flex flex-wrap items-center gap-1.5 rounded-xl border px-3 py-2 text-left transition ${i === m.recipeIdx ? 'border-[#ff9a4d] bg-[#fff1e3]' : 'border-slate-200 bg-white/70 hover:bg-white'}`}>
                <span className="mr-1 text-xs font-black text-slate-700">{rc.name}</span>
                {(Object.keys(rc.inputs) as ItemId[]).map((k) => <ItemChip key={k} id={k} n={rc.inputs[k]} size="sm" />)}
                <span className="text-xs font-black text-slate-400">→</span>
                {(Object.keys(rc.outputs) as ItemId[]).map((k) => <ItemChip key={k} id={k} n={rc.outputs[k]} size="sm" />)}
                <span className="ml-auto text-[11px] font-bold text-slate-500">{rc.time} с</span>
              </button>
            ))}
          </div>
          {r && (
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div><div className="mb-1 font-bold text-slate-500">Сырьё в станке</div><div className="flex flex-wrap gap-1">{(Object.keys(r.inputs) as ItemId[]).map((k) => <ItemChip key={k} id={k} n={m.inputs[k] ?? 0} size="sm" />)}</div></div>
              <div><div className="mb-1 font-bold text-slate-500">Выход ({m.outTotal}/{m.outCap})</div><div className="flex flex-wrap gap-1">{(Object.keys(r.outputs) as ItemId[]).map((k) => <ItemChip key={k} id={k} n={m.outputs[k] ?? 0} size="sm" />)}</div></div>
            </div>
          )}
        </Card>
      )}

      {!compact && (
        <Card title="Улучшения">
          <div className="space-y-2">
            {(['speed', 'energy', 'quality'] as UpgradeKind[]).map((k) => (
              <div key={k} className="flex items-center gap-3">
                <div className="w-40 text-xs font-bold text-slate-600">{UPGRADE_NAMES[k]}<div className="text-[10px] font-semibold text-slate-400">{k === 'speed' ? '+12% за уровень' : k === 'energy' ? '−8% энергии за уровень' : '+5% к цене продукции'}</div></div>
                <div className="flex flex-1 gap-1">{Array.from({ length: MAX_UPGRADE }).map((_, i) => <div key={i} className={`h-2.5 flex-1 rounded-full ${i < m.lv[k] ? 'bg-[#ff9a4d]' : 'bg-slate-200'}`} />)}</div>
                <Btn small variant="teal" disabled={m.lv[k] >= MAX_UPGRADE || g.economy.money < m.upgradeCost(k)} onClick={() => { const e = m.upgrade(k, g); if (e) g.toast(e, 'warn'); else g.audio.build(); g.bump(); }}>{m.lv[k] >= MAX_UPGRADE ? 'MAX' : fmtMoney(m.upgradeCost(k))}</Btn>
              </div>
            ))}
          </div>
        </Card>
      )}

      {!m.def.sorter && (
        <div className="flex items-center gap-3">
          <div className="text-xs font-bold text-slate-600">👷 Оператор:</div>
          <select className="flex-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-bold text-slate-700" value={m.operatorId ?? ''} onChange={(e) => { const v = e.target.value; if (!v) { if (m.operatorId) g.employees.assign(m.operatorId, null); } else g.employees.assign(parseInt(v, 10), m.id); g.bump(); }}>
            <option value="">— не назначен —</option>
            {ops.map((w) => <option key={w.id} value={w.id}>{w.name} (эфф. {w.eff.toFixed(2)}){w.machineId && w.machineId !== m.id ? ' · занят' : ''}</option>)}
          </select>
        </div>
      )}
      <div className="flex justify-end">
        <Btn small variant="danger" onClick={() => { const rr = g.factory.remove(m, true); g.audio.remove(); g.toast(`Снесено, возврат ${fmtMoney(rr)}`, 'info'); if (g.mode === 'panel') g.closePanel(); else g.bump(); }}>🗑 Снести (возврат 70%)</Btn>
      </div>
    </div>
  );
}

function FilterGrid({ cur, onPick, rawOnly = false }: { cur: ItemId | null; onPick: (i: ItemId | null) => void; rawOnly?: boolean }) {
  const ids = rawOnly ? RAW_IDS : ITEM_IDS;
  return (
    <div className="flex flex-wrap gap-1.5">
      {!rawOnly && <button onClick={() => onPick(null)} className={`rounded-lg border px-2 py-1 text-xs font-bold ${cur === null ? 'border-[#ff9a4d] bg-[#fff1e3]' : 'border-slate-200 bg-white/70'}`}>Все</button>}
      {ids.map((i) => (
        <button key={i} onClick={() => onPick(i)} className={`rounded-lg border px-2 py-1 text-xs font-bold ${cur === i ? 'border-[#ff9a4d] bg-[#fff1e3]' : 'border-slate-200 bg-white/70 hover:bg-white'}`}>{ITEMS[i].icon} {ITEMS[i].name}</button>
      ))}
    </div>
  );
}

export function LogisticControls({ t }: { t: GridThing }) {
  const g = useGame();
  const def = buildDef(t.type);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2"><span className="text-2xl">{def.icon}</span><div><div className="text-base font-black text-slate-700">{def.name}</div><div className="text-[11px] font-semibold text-slate-500">{def.desc}</div></div></div>
      {t instanceof Loader && (
        <>
          <Card title="Что подавать на конвейер"><FilterGrid rawOnly cur={t.item} onPick={(i) => { if (i) t.setItem(i); g.bump(); }} /></Card>
          <div className="rounded-xl bg-white/70 p-3 text-xs font-semibold text-slate-600">
            На складе: <b>{g.inventory.get(t.item)}</b> · Цена закупки: <b>{fmtMoney(g.economy.buyPrice(t.item))}</b> · Статус: <b>{t.status === 'empty' ? 'нет сырья / денег' : 'подаёт'}</b>
            <div className="mt-2"><Btn small variant={t.autoBuy ? 'teal' : 'soft'} onClick={() => { t.autoBuy = !t.autoBuy; g.bump(); }}>Автозакупка: {t.autoBuy ? 'ВКЛ' : 'ВЫКЛ'}</Btn></div>
          </div>
        </>
      )}
      {t instanceof Unloader && (
        <div className="rounded-xl bg-white/70 p-3 text-xs font-semibold text-slate-600">
          Принято: <b>{t.received}</b> · Выручка: <b>{fmtMoney(t.earned)}</b>
          <div className="mt-2 flex gap-2"><Btn small variant={t.mode === 'sell' ? 'primary' : 'soft'} onClick={() => { if (t.mode !== 'sell') t.toggle(); g.bump(); }}>💰 Продавать</Btn><Btn small variant={t.mode === 'store' ? 'teal' : 'soft'} onClick={() => { if (t.mode !== 'store') t.toggle(); g.bump(); }}>🏬 На склад</Btn></div>
        </div>
      )}
      {t instanceof Container && (
        <Card title={`Содержимое ${t.total}/${t.cap}`}>
          <div className="mb-2 flex flex-wrap gap-1">{ITEM_IDS.filter((i) => (t.items[i] ?? 0) > 0).map((i) => <ItemChip key={i} id={i} n={t.items[i]} size="sm" />)}{t.total === 0 && <span className="text-xs text-slate-400">Пусто</span>}</div>
          <Btn small onClick={() => { for (const i of ITEM_IDS) { const c = t.items[i] ?? 0; if (c > 0) { const a = g.inventory.add(i, c); t.items[i] = c - a; t.total -= a; } } t.model.setFill?.(t.total / t.cap); g.bump(); }}>Всё на склад</Btn>
        </Card>
      )}
      {t instanceof Junction && t.type === 'sortbelt' && <Card title="Фильтр"><FilterGrid cur={t.filter} onPick={(f) => { t.filter = f; t.applyFilter(); g.bump(); }} /></Card>}
      <div className="flex justify-end"><Btn small variant="danger" onClick={() => { const rr = g.factory.remove(t, true); g.audio.remove(); g.toast(`Снесено, возврат ${fmtMoney(rr)}`, 'info'); g.closePanel(); }}>🗑 Снести</Btn></div>
    </div>
  );
}

export function MachinePanel() {
  const g = useGame(); const t = g.panelTarget;
  if (!t || g.mode !== 'panel') return null;
  const gone = !g.factory.things.includes(t);
  return (
    <div className="absolute right-4 top-4 bottom-4 z-20 flex w-[min(520px,94vw)] flex-col">
      <div className="glass slide-in flex max-h-full flex-col overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-3">
          <div className="text-xs font-black uppercase tracking-[0.3em] text-slate-500">Панель управления</div>
          <Btn small onClick={() => g.closePanel()}>✕ Закрыть (F)</Btn>
        </div>
        <div className="overflow-auto p-5">
          {gone ? <div className="text-sm font-bold text-slate-500">Объект удалён</div> : t instanceof Machine ? <MachineControls m={t} /> : <LogisticControls t={t} />}
        </div>
      </div>
    </div>
  );
}
export { ROLES };
