import { useState } from 'react';
import { Btn, useGame } from './common';
import { ControlsList, SettingsPanel } from './Settings';
import { fmtMoney } from '../game/utils';
import { SaveSystem } from '../game/SaveSystem';

export function MainMenu() {
  const g = useGame();
  const [view, setView] = useState<'main' | 'settings' | 'controls'>('main');
  const [confirm, setConfirm] = useState(false);
  const [bye, setBye] = useState(false);
  const info = SaveSystem.info();
  const has = g.hasSave();
  const items = [
    { label: 'Новая игра', icon: '✨', variant: 'primary' as const, act: () => { if (has && !confirm) { setConfirm(true); return; } g.newGame(); } },
    { label: 'Продолжить', icon: '▶', variant: 'teal' as const, disabled: !has, act: () => g.loadGame() },
    { label: 'Настройки', icon: '⚙', variant: 'soft' as const, act: () => setView('settings') },
    { label: 'Управление', icon: '🎮', variant: 'soft' as const, act: () => setView('controls') },
    { label: 'Выход', icon: '⏻', variant: 'soft' as const, act: () => { setBye(true); try { window.close(); } catch { /* */ } } },
  ];
  return (
    <div className="absolute inset-0 flex items-center">
      <div className="absolute inset-0 bg-gradient-to-r from-white/60 via-white/10 to-transparent" />
      <div className="relative z-10 ml-[6vw] w-[min(460px,88vw)]">
        <div className="fade-up text-xs font-black uppercase tracking-[0.5em] text-slate-500" style={{ animationDelay: '0.1s' }}>Индустриальный симулятор</div>
        <h1 className="fade-up title-shine text-[clamp(44px,7vw,84px)] font-black leading-[0.95] tracking-tight drop-shadow-sm" style={{ animationDelay: '0.2s' }}>
          MOTIVA<br />FACTORY
        </h1>
        <p className="fade-up mt-3 max-w-sm text-sm font-semibold text-slate-600" style={{ animationDelay: '0.35s' }}>
          Стройте цеха, соединяйте станки конвейерами, нанимайте команду и превратите маленькую мастерскую в промышленную империю.
        </p>
        <div className="mt-7 flex flex-col gap-3">
          {items.map((it, i) => (
            <div key={it.label} className="fade-up" style={{ animationDelay: `${0.45 + i * 0.09}s` }}>
              <Btn variant={it.variant} disabled={it.disabled} onClick={it.act} className="w-full !py-3.5 !text-base text-left">
                <span className="mr-3 inline-block w-6 text-center">{it.icon}</span>{it.label}
                {it.label === 'Продолжить' && info && <span className="float-right text-xs font-semibold opacity-90">День {info.day} · {fmtMoney(info.money)}</span>}
                {it.label === 'Новая игра' && confirm && <span className="float-right text-xs font-semibold">нажмите ещё раз — перезапишет сохранение</span>}
              </Btn>
            </div>
          ))}
        </div>
        {bye && <div className="pop mt-4 rounded-xl bg-white/80 p-3 text-sm font-semibold text-slate-600">Спасибо за игру! Можно закрыть вкладку браузера.</div>}
      </div>
      <div className="absolute bottom-4 right-6 text-xs font-bold text-slate-600/80">WebGL2 · Three.js · Soft Clay Style</div>
      {view !== 'main' && (
        <div className="fade-in absolute inset-0 z-20 flex items-center justify-center bg-slate-900/30 p-4">
          <div className="glass pop max-h-[88vh] w-[min(980px,95vw)] overflow-auto rounded-3xl p-6">
            <div className="mb-4 flex items-center justify-between"><h2 className="text-2xl font-black text-slate-700">{view === 'settings' ? 'Настройки' : 'Управление'}</h2><Btn small onClick={() => setView('main')}>Назад</Btn></div>
            {view === 'settings' ? <SettingsPanel /> : <ControlsList />}
          </div>
        </div>
      )}
    </div>
  );
}
