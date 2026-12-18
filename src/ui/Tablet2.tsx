import { Bar, Btn, Card, ItemChip, Stat, useGame } from './common';
import { SettingsPanel, ControlsList } from './Settings';
import { CAT_NAMES } from '../game/Economy';
import { RESEARCH, ROLES, BELT_UPGRADES, WAREHOUSE_UPGRADES, ITEMS } from '../game/data';
import { fmtMoney } from '../game/utils';

export function FinanceTab() {
  const g = useGame(); const e = g.economy;
  const data = [...e.history, { day: g.day, income: e.todayIncome, expense: e.todayExpense }];
  const mx = Math.max(100, ...data.map((d) => Math.max(d.income, d.expense)));
  const W = 700, H = 190, bw = W / Math.max(8, data.length);
  const net = data.map((d, i) => [i * bw + bw / 2, H - 22 - ((d.income - d.expense + mx) / (2 * mx)) * (H - 40)] as const);
  const inc = Object.entries(e.income).sort((a, b) => b[1] - a[1]); const exp = Object.entries(e.expense).sort((a, b) => b[1] - a[1]);
  const mi = Math.max(1, ...inc.map((x) => x[1])), me = Math.max(1, ...exp.map((x) => x[1]));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        <Stat icon="💵" label="Баланс" value={fmtMoney(e.money)} color="#2fa866" />
        <Stat icon="📈" label="Всего доходов" value={fmtMoney(e.totalIncome)} color="#2f86c9" />
        <Stat icon="📉" label="Всего расходов" value={fmtMoney(e.totalExpense)} color="#e0782d" />
        <Stat icon="🧾" label="Чистая прибыль" value={fmtMoney(e.totalIncome - e.totalExpense)} color={e.totalIncome >= e.totalExpense ? '#2fa866' : '#e04f4f'} />
      </div>
      <Card title="Доходы и расходы по дням" right={<span className="text-[11px] font-bold text-slate-500"><span className="text-[#2fa866]">■</span> доход <span className="text-[#ff9a4d]">■</span> расход <span className="text-[#4fd1c5]">●</span> прибыль</span>}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
          {[0, 0.5, 1].map((t) => <line key={t} x1="0" x2={W} y1={H - 22 - t * (H - 40)} y2={H - 22 - t * (H - 40)} stroke="#e2e8f0" strokeDasharray="4 4" />)}
          {data.map((d, i) => (
            <g key={i}>
              <rect x={i * bw + bw * 0.12} width={bw * 0.36} y={H - 22 - (d.income / mx) * (H - 40)} height={(d.income / mx) * (H - 40)} rx="4" fill="#59c98a" />
              <rect x={i * bw + bw * 0.5} width={bw * 0.36} y={H - 22 - (d.expense / mx) * (H - 40)} height={(d.expense / mx) * (H - 40)} rx="4" fill="#ffab66" />
              <text x={i * bw + bw / 2} y={H - 6} textAnchor="middle" fontSize="11" fontWeight="700" fill="#94a3b8">{d.day}</text>
            </g>
          ))}
          <polyline fill="none" stroke="#4fd1c5" strokeWidth="3" strokeLinejoin="round" points={net.map((p) => p.join(',')).join(' ')} />
          {net.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="4" fill="#fff" stroke="#4fd1c5" strokeWidth="2.5" />)}
        </svg>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Источники дохода">{inc.length ? inc.map(([k, v]) => <Row key={k} l={CAT_NAMES[k] ?? k} v={v} m={mi} c="#59c98a" />) : <Empty />}</Card>
        <Card title="Статьи расходов">{exp.length ? exp.map(([k, v]) => <Row key={k} l={CAT_NAMES[k] ?? k} v={v} m={me} c="#ffab66" />) : <Empty />}</Card>
        <Card title="Последние операции">
          <div className="max-h-[240px] space-y-1 overflow-auto pr-1">
            {e.log.length ? e.log.slice(0, 20).map((t, i) => (
              <div key={i} className="flex items-center justify-between rounded-lg bg-white/60 px-2 py-1 text-xs font-bold"><span className="truncate text-slate-600">{t.note || CAT_NAMES[t.cat]}</span><span className={t.amount >= 0 ? 'text-[#2fa866]' : 'text-[#e04f4f]'}>{t.amount >= 0 ? '+' : ''}{fmtMoney(t.amount)}</span></div>
            )) : <Empty />}
          </div>
        </Card>
      </div>
    </div>
  );
}
const Empty = () => <div className="text-xs font-semibold text-slate-400">Пока нет данных</div>;
function Row({ l, v, m, c }: { l: string; v: number; m: number; c: string }) {
  return <div className="mb-2"><div className="mb-0.5 flex justify-between text-xs font-bold text-slate-600"><span>{l}</span><span>{fmtMoney(v)}</span></div><Bar value={v} max={m} color={c} h={6} /></div>;
}

export function WorkersTab() {
  const g = useGame(); const em = g.employees;
  const machines = g.factory.machines().filter((m) => !m.def.sorter);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <Stat icon="👷" label="Работники" value={`${em.workers.length} / ${em.maxWorkers()}`} sub="Лимит растёт с новыми зонами" />
        <Stat icon="💼" label="Зарплаты в день" value={fmtMoney(em.dailySalaries())} color="#e0782d" />
        <Stat icon="⚡" label="Бонусы команды" value={`−${(em.faultReduction() * 100).toFixed(0)}% аварий`} sub={`Цены +${(em.managerBonus() * 100).toFixed(0)}% · Энергия −${(em.energyBonus() * 100).toFixed(0)}% · Наука +${(em.researchBonus() * 100).toFixed(0)}%`} />
      </div>
      <Card title="Ваша команда">
        {em.workers.length === 0 && <div className="text-sm font-semibold text-slate-400">Никого нет. Наймите работников ниже.</div>}
        <div className="grid gap-2 lg:grid-cols-2">
          {em.workers.map((w) => (
            <div key={w.id} className="flex items-center gap-3 rounded-xl bg-white/75 px-3 py-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl text-2xl" style={{ background: '#' + ROLES[w.role].color.toString(16).padStart(6, '0') + '55' }}>{ROLES[w.role].icon}</div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-slate-700">{w.name} <span className="text-xs font-bold text-slate-400">· {ROLES[w.role].name}</span></div>
                <div className="text-[11px] font-semibold text-slate-500">Эффективность {(em.eff(w)).toFixed(2)} · {fmtMoney(w.salary)}/день · {w.job ? 'работает' : w.path.length ? 'в пути' : 'свободен'}</div>
                {w.role === 'operator' && (
                  <select className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-700" value={w.machineId ?? ''} onChange={(e) => { em.assign(w.id, e.target.value ? parseInt(e.target.value, 10) : null); g.bump(); }}>
                    <option value="">— без станка —</option>
                    {machines.map((m) => <option key={m.id} value={m.id}>{m.def.name} #{m.id}</option>)}
                  </select>
                )}
              </div>
              <Btn small variant="danger" onClick={() => { em.fire(w.id); g.bump(); }}>Уволить</Btn>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Кандидаты (обновляются каждый день)">
        <div className="grid gap-2 lg:grid-cols-2">
          {em.candidates.map((c) => (
            <div key={c.id} className="flex items-center gap-3 rounded-xl bg-white/75 px-3 py-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-2xl">{ROLES[c.role].icon}</div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-slate-700">{c.name} <span className="text-xs font-bold text-slate-400">· {ROLES[c.role].name}</span></div>
                <div className="text-[11px] font-semibold text-slate-500">{ROLES[c.role].desc}</div>
                <div className="text-[11px] font-bold text-slate-600">Эфф. {c.eff.toFixed(2)} · {fmtMoney(c.salary)}/день</div>
              </div>
              <Btn small variant="teal" disabled={g.economy.money < c.cost} onClick={() => { const e = em.hire(c); if (e) g.toast(e, 'warn'); else g.audio.coin(); g.bump(); }}>Нанять {fmtMoney(c.cost)}</Btn>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function ResearchTab() {
  const g = useGame(); const r = g.research;
  const tiers = [0, 1, 2, 3, 4];
  return (
    <div className="space-y-4">
      {r.current && (
        <Card title={`🔬 Идёт исследование: ${r.def(r.current.id).name}`}><Bar value={r.current.progress} max={r.def(r.current.id).time} color="#6cc9e8" h={10} /><div className="mt-1 text-xs font-semibold text-slate-500">Осталось {Math.max(0, (r.def(r.current.id).time - r.current.progress) / (1 + g.employees.researchBonus())).toFixed(0)} с (инженеры ускоряют)</div></Card>
      )}
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${tiers.length}, minmax(190px, 1fr))` }}>
        {tiers.map((t) => (
          <div key={t} className="space-y-2">
            <div className="text-[11px] font-black uppercase tracking-widest text-slate-400">Уровень {t + 1}</div>
            {RESEARCH.filter((x) => x.tier === t).map((x) => {
              const done = r.has(x.id); const av = r.available(x); const act = r.current?.id === x.id;
              return (
                <div key={x.id} className={`rounded-2xl border p-3 transition ${done ? 'border-[#8fd9a8] bg-[#e5f8ec]' : act ? 'border-[#6cc9e8] bg-[#e1f4fb]' : av ? 'border-[#ffb36b] bg-[#fff6ec]' : 'border-slate-200 bg-white/50 opacity-65'}`}>
                  <div className="text-sm font-black text-slate-700">{done ? '✅ ' : av ? '🔓 ' : '🔒 '}{x.name}</div>
                  <div className="my-1 text-[11px] font-semibold leading-snug text-slate-500">{x.desc}</div>
                  {x.deps.length > 0 && !done && <div className="mb-1 text-[10px] font-bold text-slate-400">Нужно: {x.deps.map((d) => r.def(d).name).join(', ')}</div>}
                  {!done && <Btn small variant="primary" disabled={!av || !!r.current || g.economy.money < x.cost} onClick={() => { const e = g.startResearch(x.id); if (e) g.toast(e, 'warn'); }}>{act ? 'Идёт…' : `${fmtMoney(x.cost)} · ${x.time}с`}</Btn>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <Card title="🏗 Улучшения завода">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl bg-white/70 p-3">
            <div className="text-sm font-black text-slate-700">🛤️ Скорость конвейеров — ур. {g.beltLevel}/3</div>
            <div className="mb-2 text-[11px] font-semibold text-slate-500">+25% к скорости ленты за уровень. Сейчас {g.beltSpeed().toFixed(2)} кл/с.</div>
            <Btn small variant="teal" disabled={g.beltLevel >= 3 || g.economy.money < BELT_UPGRADES[g.beltLevel + 1]} onClick={() => { const e = g.upgradeBelt(); if (e) g.toast(e, 'warn'); }}>{g.beltLevel >= 3 ? 'MAX' : `Улучшить ${fmtMoney(BELT_UPGRADES[g.beltLevel + 1])}`}</Btn>
          </div>
          <div className="rounded-xl bg-white/70 p-3">
            <div className="text-sm font-black text-slate-700">🏬 Склад — ур. {g.inventory.capLevel}/3</div>
            <div className="mb-2 text-[11px] font-semibold text-slate-500">Вместимость каждого товара: {g.inventory.capacity()} шт. (+80% за уровень).</div>
            <Btn small variant="teal" disabled={g.inventory.capLevel >= 3 || g.economy.money < WAREHOUSE_UPGRADES[g.inventory.capLevel + 1]} onClick={() => { const e = g.upgradeWarehouse(); if (e) g.toast(e, 'warn'); }}>{g.inventory.capLevel >= 3 ? 'MAX' : `Расширить ${fmtMoney(WAREHOUSE_UPGRADES[g.inventory.capLevel + 1])}`}</Btn>
          </div>
        </div>
        <div className="mt-2 text-[11px] font-semibold text-slate-500">Улучшения отдельных станков (скорость, энергоэффективность, качество) — на вкладке «Станки».</div>
      </Card>
    </div>
  );
}

export function OrdersTab() {
  const g = useGame(); const o = g.orders;
  const has = g.research.has('r_contracts');
  const list = (kind: 'order' | 'contract') => o.list.filter((x) => x.kind === kind);
  const card = (x: (typeof o.list)[number]) => {
    const left = x.deadline - g.day; const have = g.inventory.get(x.item);
    return (
      <div key={x.id} className={`rounded-2xl border p-3 ${x.kind === 'contract' ? 'border-[#6cc9e8] bg-[#eaf7fc]' : 'border-slate-200 bg-white/75'}`}>
        <div className="flex items-center justify-between"><div className="text-sm font-black text-slate-700">{x.kind === 'contract' ? '📑' : '📜'} {x.client}</div><div className="text-sm font-black text-[#2fa866]">{fmtMoney(x.reward)}</div></div>
        <div className="my-2 flex items-center gap-2"><ItemChip id={x.item} n={x.qty} /><span className="text-[11px] font-bold text-slate-500">цена за шт. {fmtMoney(ITEMS[x.item].price)}</span></div>
        <Bar value={x.delivered} max={x.qty} color="#59c98a" h={7} />
        <div className="mt-1 flex items-center justify-between text-[11px] font-bold text-slate-500"><span>Доставлено {x.delivered}/{x.qty} · на складе {have}</span><span className={left <= 1 ? 'text-[#e04f4f]' : ''}>{left >= 0 ? `Осталось дней: ${left}` : 'Просрочен'}</span></div>
        <div className="mt-2"><Btn small variant="primary" disabled={have < 1} onClick={() => { const e = o.deliver(g, x.id); if (e) g.toast(e, 'warn'); g.bump(); }}>Доставить со склада</Btn></div>
      </div>
    );
  };
  return (
    <div className="space-y-4">
      <Card title="📜 Заказы клиентов" right={<span className="text-[11px] font-bold text-slate-500">Награда ×1.25 от рыночной цены</span>}><div className="grid gap-3 lg:grid-cols-3">{list('order').map(card)}{list('order').length === 0 && <div className="text-sm font-semibold text-slate-400">Новые заказы скоро появятся…</div>}</div></Card>
      <Card title="📑 Контракты" right={<span className="text-[11px] font-bold text-slate-500">Награда ×1.6, штраф за срыв 15%</span>}>
        {has ? <div className="grid gap-3 lg:grid-cols-3">{list('contract').map(card)}{list('contract').length === 0 && <div className="text-sm font-semibold text-slate-400">Контракты скоро появятся…</div>}</div>
          : <div className="text-sm font-semibold text-slate-500">🔒 Изучите технологию «Контракты» во вкладке «Исследования».</div>}
      </Card>
    </div>
  );
}

export function SettingsTab() {
  const g = useGame();
  return (
    <div className="space-y-4">
      <Card title="💾 Сохранения">
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" onClick={() => g.saveGame(true)}>Сохранить игру (F5)</Btn>
          <Btn disabled={!g.hasSave()} onClick={() => { g.closeTablet(); g.loadGame(); }}>Загрузить сохранение</Btn>
          <Btn variant="danger" onClick={() => { g.deleteSave(); g.toast('Сохранение удалено', 'info'); }}>Удалить сохранение</Btn>
          <Btn onClick={() => { g.closeTablet(); g.toMenu(); }}>В главное меню</Btn>
        </div>
        <div className="mt-2 text-xs font-semibold text-slate-500">Автосохранение выполняется каждую минуту и в конце каждого дня. Сохраняются деньги, постройки, конвейеры, улучшения, работники и прогресс.</div>
      </Card>
      <Card title="Настройки"><SettingsPanel /></Card>
      <Card title="Управление"><ControlsList /></Card>
    </div>
  );
}
