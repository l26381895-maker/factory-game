import { useState } from 'react';
import { Btn, Key, useGame } from './common';
import { ControlsList, SettingsPanel } from './Settings';

export function PauseMenu() {
  const g = useGame();
  const [view, setView] = useState<'main' | 'settings' | 'controls'>('main');
  if (g.intro) return <Intro />;
  return (
    <div className="fade-in absolute inset-0 z-30 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[3px]">
      <div className="glass pop w-[min(960px,95vw)] max-h-[90vh] overflow-auto rounded-3xl p-7">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-black uppercase tracking-[0.35em] text-slate-500">Пауза</div>
            <h2 className="title-shine text-3xl font-black">MOTIVA FACTORY</h2>
          </div>
          {view !== 'main' && <Btn small onClick={() => setView('main')}>← Назад</Btn>}
        </div>
        {view === 'main' && (
          <div className="mx-auto flex max-w-sm flex-col gap-3">
            <Btn variant="primary" className="!py-3" onClick={() => g.resume()}>▶ Продолжить</Btn>
            <Btn onClick={() => g.saveGame(true)}>💾 Сохранить игру</Btn>
            <Btn onClick={() => setView('settings')}>⚙ Настройки</Btn>
            <Btn onClick={() => setView('controls')}>🎮 Управление</Btn>
            <Btn variant="danger" onClick={() => g.toMenu()}>⏻ В главное меню</Btn>
            <p className="text-center text-xs font-semibold text-slate-500">Нажмите <Key k="Esc" /> чтобы вернуться в игру</p>
          </div>
        )}
        {view === 'settings' && <SettingsPanel />}
        {view === 'controls' && <ControlsList />}
      </div>
    </div>
  );
}

function Intro() {
  const g = useGame();
  const steps = [
    ['👀', 'Осмотритесь', 'Мышь — обзор, WASD — движение, Shift — бег.'],
    ['⚙️', 'Запустите станок', 'Наведитесь на токарный станок и нажмите E. Через F откроется его панель: загрузите сырьё со склада.'],
    ['💰', 'Продайте продукцию', 'Заберите болты на склад и продайте их в планшете (Tab → Склад).'],
    ['🛤️', 'Автоматизируйте', 'B — режим строительства: загрузочная станция → конвейеры → станки → выгрузочная станция.'],
  ];
  return (
    <div className="fade-in absolute inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[3px]">
      <div className="glass pop w-[min(760px,95vw)] rounded-3xl p-8">
        <div className="text-xs font-black uppercase tracking-[0.4em] text-slate-500">Добро пожаловать</div>
        <h2 className="title-shine mb-1 text-4xl font-black">MOTIVA FACTORY</h2>
        <p className="mb-5 text-sm font-semibold text-slate-600">У вас маленький цех, $6 000 и огромные амбиции. Вот как начать:</p>
        <div className="grid gap-3 md:grid-cols-2">
          {steps.map(([i, t, d], n) => (
            <div key={n} className="fade-up flex gap-3 rounded-2xl bg-white/70 p-3" style={{ animationDelay: `${n * 0.08}s` }}>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ffe2c2] to-[#ffc489] text-2xl">{i}</div>
              <div><div className="text-sm font-extrabold text-slate-700">{n + 1}. {t}</div><div className="text-xs font-semibold leading-snug text-slate-500">{d}</div></div>
            </div>
          ))}
        </div>
        <div className="mt-5 flex items-center justify-between">
          <div className="flex flex-wrap gap-2 text-xs font-bold text-slate-500"><span><Key k="E" /> действие</span><span><Key k="F" /> панель</span><span><Key k="Tab" /> планшет</span><span><Key k="B" /> стройка</span><span><Key k="Esc" /> пауза</span></div>
          <Btn variant="primary" className="!px-8 !py-3" onClick={() => g.resume()}>Начать смену ▶</Btn>
        </div>
      </div>
    </div>
  );
}
