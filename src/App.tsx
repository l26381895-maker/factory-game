import { useEffect, useRef, useState } from 'react';
import { Game } from './game/Game';
import { GameCtx, useGame } from './ui/common';
import { MainMenu } from './ui/MainMenu';
import { Hud } from './ui/Hud';
import { Tablet } from './ui/Tablet';
import { MachinePanel } from './ui/MachinePanel';
import { PauseMenu } from './ui/PauseMenu';

let instance: Game | null = null;

function Overlay() {
  const g = useGame();
  return (
    <>
      {g.mode === 'menu' && <MainMenu />}
      {g.mode !== 'menu' && <Hud />}
      {g.mode === 'tablet' && <Tablet />}
      {g.mode === 'panel' && <MachinePanel />}
      {g.mode === 'paused' && <PauseMenu />}
    </>
  );
}

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(instance);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (instance || !ref.current) return;
    try { instance = new Game(ref.current); setGame(instance); (window as unknown as { __game: Game }).__game = instance; }
    catch (e) { setErr(String(e)); console.error(e); }
  }, []);
  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-slate-200 font-sans">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      {err && <div className="absolute inset-0 flex items-center justify-center p-8 text-center font-bold text-red-600">Не удалось запустить WebGL: {err}</div>}
      {game && <GameCtx.Provider value={game}><Overlay /></GameCtx.Provider>}
    </div>
  );
}
