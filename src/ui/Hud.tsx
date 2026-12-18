import { useGame, Bar, Key } from './common';
import { BUILD_ORDER, buildDef, ITEMS } from '../game/data';
import { fmtMoney } from '../game/utils';

export function Hud() {
  const g = useGame();
  const m = g.missions.current();
  const prog = m ? m.progress(g) : 1;
  const net = g.economy.todayIncome - g.economy.todayExpense;
  const t = g.interaction.target;
  const now = performance.now();
  const toasts = g.toasts.filter((x) => now - x.t < 5000);
  const playing = g.mode === 'playing';
  const cur = g.research.current;
  const bt = g.build.type; const bd = buildDef(bt);
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {/* Верх слева */}
      <div className="absolute left-4 top-4 flex flex-col gap-2">
        <div className="glass-dark fade-in flex items-center gap-4 rounded-2xl px-4 py-2.5">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Баланс</div>
            <div className="text-2xl font-black leading-none text-[#8fd9a8]">{fmtMoney(g.economy.money)}</div>
          </div>
          <div className="h-8 w-px bg-white/15" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Сегодня</div>
            <div className={`text-sm font-extrabold leading-none ${net >= 0 ? 'text-[#ffd25e]' : 'text-[#ff9a9a]'}`}>{net >= 0 ? '+' : ''}{fmtMoney(net)}</div>
          </div>
          <div className="h-8 w-px bg-white/15" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">День {g.day}</div>
            <div className="text-lg font-black leading-none">{g.clockStr}</div>
          </div>
        </div>
        {m && (
          <div className="glass fade-in w-[300px] rounded-2xl px-4 py-3">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#e0782d]"><span>Текущая цель</span><span>+${m.reward}</span></div>
            <div className="text-sm font-extrabold text-slate-700">{m.title}</div>
            <div className="mb-2 text-[11px] font-semibold leading-snug text-slate-500">{m.hint}</div>
            <Bar value={prog} color="linear-gradient(90deg,#ffb36b,#ff8a3d)" h={6} />
          </div>
        )}
        {cur && (
          <div className="glass-dark w-[300px] rounded-2xl px-4 py-2.5">
            <div className="flex justify-between text-[11px] font-bold"><span>🔬 {g.research.def(cur.id).name}</span><span>{Math.round((cur.progress / g.research.def(cur.id).time) * 100)}%</span></div>
            <div className="mt-1.5"><Bar value={cur.progress} max={g.research.def(cur.id).time} color="#6cc9e8" h={5} bg="rgba(255,255,255,0.15)" /></div>
          </div>
        )}
      </div>
      {/* Верх справа */}
      <div className="absolute right-4 top-4 flex gap-2">
        {[
          ['⚡', 'Энергия', `${g.powerKW.toFixed(0)} кВт`],
          ['📈', 'Выпуск', `${g.ratePerMin().toFixed(0)}/мин`],
          ['⚙️', 'Станки', `${g.machinesWorking}/${g.factory.machines().length}`],
          ['👷', 'Команда', `${g.employees.workers.length}`],
        ].map(([i, l, v]) => (
          <div key={l} className="glass-dark fade-in rounded-2xl px-3 py-2 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">{i} {l}</div>
            <div className="text-sm font-black">{v}</div>
          </div>
        ))}
      </div>

      {/* Прицел */}
      {playing && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className={`rounded-full transition-all duration-150 ${t ? 'h-3.5 w-3.5 border-2 border-[#ffd25e] bg-[#ffd25e]/30' : 'h-1.5 w-1.5 bg-white/90'}`} style={{ boxShadow: '0 0 6px rgba(0,0,0,.45)' }} />
        </div>
      )}
      {/* Подсказка взаимодействия */}
      {playing && t && (
        <div className="absolute left-1/2 top-[56%] w-[min(520px,90vw)] -translate-x-1/2">
          <div className="glass-dark pop rounded-2xl px-4 py-2.5 text-center">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#ffd25e]">{t.name}</div>
            <div className="text-sm font-extrabold">{t.prompt.startsWith('Нажмите E') ? (<><Key k="E" /> {t.prompt.replace('Нажмите E, чтобы ', '').replace('Нажмите E: ', '')}</>) : t.prompt}</div>
            {t.prompt2 && <div className="mt-0.5 text-xs font-semibold text-slate-300">{t.prompt2.startsWith('F') ? <><Key k="F" /> {t.prompt2.slice(2)}</> : t.prompt2}</div>}
            {t.info && <div className="mt-0.5 text-[11px] font-semibold text-slate-400">{t.info}</div>}
          </div>
        </div>
      )}
      {playing && g.interaction.held && !t && null}

      {/* Подсказка клавиш */}
      {playing && !g.build.active && (
        <div className="absolute bottom-4 left-4 flex gap-3 rounded-xl bg-black/25 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-sm">
          <span><Key k="Tab" /> планшет</span><span><Key k="B" /> стройка</span><span><Key k="E" /> действие</span><span><Key k="F" /> панель</span><span><Key k="Esc" /> пауза</span>
        </div>
      )}

      {/* Строительство */}
      {playing && g.build.active && (
        <div className="absolute bottom-4 left-1/2 w-[min(1100px,96vw)] -translate-x-1/2">
          <div className="glass-dark pop rounded-2xl p-3">
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <span className="text-sm font-black text-[#ffd25e]">{bd.icon} {bd.name}</span>
                <span className="ml-2 text-xs font-semibold text-slate-300">{bd.desc}</span>
              </div>
              <div className={`text-xs font-black ${g.build.valid ? 'text-[#8fd9a8]' : 'text-[#ff9a9a]'}`}>{g.build.reason || (g.build.cell ? `Поставить — ${fmtMoney(bd.cost)}` : 'Наведите на пол')}</div>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {BUILD_ORDER.map((b, i) => {
                const d = buildDef(b); const locked = !!d.unlock && !g.research.has(d.unlock); const sel = i === g.build.index;
                return (
                  <div key={b} className={`relative flex w-[78px] shrink-0 flex-col items-center rounded-xl px-1 py-1.5 text-center transition-all ${sel ? 'scale-105 bg-gradient-to-b from-[#ffb36b] to-[#ff8a3d] text-white shadow-lg' : 'bg-white/10'} ${locked ? 'opacity-45' : ''}`}>
                    {i < 10 && <span className="absolute left-1 top-0.5 text-[9px] font-black opacity-70">{(i + 1) % 10}</span>}
                    <span className="text-xl leading-none">{locked ? '🔒' : d.icon}</span>
                    <span className="mt-0.5 line-clamp-2 text-[9px] font-bold leading-tight">{d.name}</span>
                    <span className="text-[10px] font-black opacity-90">{fmtMoney(d.cost)}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] font-bold text-slate-300"><span><Key k="ЛКМ" /> поставить</span><span><Key k="ПКМ" /> снести</span><span><Key k="R" /> повернуть ({g.build.rot * 90}°)</span><span><Key k="Колесо" /> выбор</span><span><Key k="B" /> выход</span></div>
          </div>
        </div>
      )}

      {/* Ящик в руках */}
      {playing && g.interaction.held && (
        <div className="absolute bottom-24 right-6 rounded-2xl bg-[#d9a066] px-4 py-2 text-sm font-black text-white shadow-lg">
          📦 {ITEMS[g.interaction.held.item].name} ×{g.interaction.held.qty} <span className="text-xs opacity-80">· G бросить</span>
        </div>
      )}

      {/* Уведомления */}
      <div className="absolute left-1/2 top-4 flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.slice(-4).map((x) => (
          <div key={x.id} className={`toast-in rounded-xl px-4 py-2 text-sm font-extrabold shadow-lg ${x.kind === 'ok' ? 'bg-[#2fbf71] text-white' : x.kind === 'warn' ? 'bg-[#ff8a3d] text-white' : 'bg-slate-700/90 text-white'}`}>{x.text}</div>
        ))}
      </div>
      {performance.now() - g.saveFlash < 2500 && <div className="absolute bottom-4 right-4 rounded-lg bg-black/30 px-3 py-1 text-xs font-bold text-white">💾 Сохранено</div>}
    </div>
  );
}
