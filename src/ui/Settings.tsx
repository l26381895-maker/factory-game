import { Btn, Key, Slider, Toggle, useGame } from './common';

export function SettingsPanel() {
  const g = useGame(); const s = g.settings;
  const q: [typeof s.quality, string][] = [['low', 'Низкое'], ['medium', 'Среднее'], ['high', 'Высокое']];
  return (
    <div className="grid gap-5 md:grid-cols-3">
      <div className="space-y-3">
        <div className="text-xs font-black uppercase tracking-wider text-slate-500">Графика</div>
        <div className="flex gap-2">
          {q.map(([k, n]) => (
            <Btn key={k} small variant={s.quality === k ? 'primary' : 'soft'} onClick={() => g.setSettings({ quality: k })}>{n}</Btn>
          ))}
        </div>
        <p className="text-[11px] leading-snug text-slate-500">Низкое — без постобработки. Среднее — свечение (bloom) и мягкие тени. Высокое — + ambient occlusion, тени 4K.</p>
        <Slider label="Дальность прорисовки" value={s.drawDistance} min={60} max={300} step={10} onChange={(v) => g.setSettings({ drawDistance: v })} fmt={(v) => `${v} м`} />
        <Slider label="Разрешение рендера" value={s.resolution} min={0.5} max={1.5} step={0.1} onChange={(v) => g.setSettings({ resolution: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Toggle label="Тени" on={s.shadows} onChange={(v) => g.setSettings({ shadows: v })} />
      </div>
      <div className="space-y-3">
        <div className="text-xs font-black uppercase tracking-wider text-slate-500">Звук</div>
        <Slider label="Общая громкость" value={s.master} min={0} max={1} step={0.05} onChange={(v) => g.setSettings({ master: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Эффекты и интерфейс" value={s.sfx} min={0} max={1} step={0.05} onChange={(v) => g.setSettings({ sfx: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Шум завода" value={s.ambient} min={0} max={1} step={0.05} onChange={(v) => g.setSettings({ ambient: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Музыка" value={s.music} min={0} max={1} step={0.05} onChange={(v) => g.setSettings({ music: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
      </div>
      <div className="space-y-3">
        <div className="text-xs font-black uppercase tracking-wider text-slate-500">Управление</div>
        <Slider label="Чувствительность мыши" value={s.sensitivity} min={0.3} max={2.5} step={0.05} onChange={(v) => g.setSettings({ sensitivity: v })} fmt={(v) => v.toFixed(2)} />
        <Slider label="Поле зрения" value={s.fov} min={55} max={100} step={1} onChange={(v) => g.setSettings({ fov: v })} fmt={(v) => `${v}°`} />
        <Slider label="Покачивание камеры" value={s.bob} min={0} max={2} step={0.1} onChange={(v) => g.setSettings({ bob: v })} fmt={(v) => v.toFixed(1)} />
        <Toggle label="Автосохранение (каждую минуту)" on={s.autosave} onChange={(v) => g.setSettings({ autosave: v })} />
        <Btn small onClick={() => g.resetSettings()}>Сбросить настройки</Btn>
      </div>
    </div>
  );
}

export function ControlsList() {
  const rows: [string[], string][] = [
    [['W', 'A', 'S', 'D'], 'Движение'], [['Мышь'], 'Осмотр'], [['Shift'], 'Бег'], [['Space'], 'Прыжок'],
    [['E'], 'Действие: запустить/остановить станок, взять ящик, открыть ворота'], [['F'], 'Панель управления объектом'], [['Tab'], 'Планшет управления заводом'], [['Esc'], 'Пауза'],
    [['B'], 'Режим строительства'], [['ЛКМ'], 'Поставить (удерживайте для конвейера)'], [['ПКМ'], 'Снести объект'], [['R'], 'Повернуть'],
    [['Колесо', 'Z', 'X'], 'Выбор постройки'], [['1', '…', '0'], 'Быстрый выбор постройки'], [['G'], 'Бросить ящик'], [['F5'], 'Быстрое сохранение'],
  ];
  return (
    <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
      {rows.map(([k, d], i) => (
        <div key={i} className="flex items-center gap-3 rounded-xl bg-white/60 px-3 py-2">
          <div className="flex min-w-[96px] gap-1">{k.map((x, j) => <Key key={j} k={x} />)}</div>
          <div className="text-xs font-semibold text-slate-600">{d}</div>
        </div>
      ))}
    </div>
  );
}
