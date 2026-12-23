import {
  Activity,
  Binary,
  Cpu,
  Database,
  Download,
  GitBranch,
  Microchip,
  Moon,
  Play,
  RotateCcw,
  Sun,
  Waves,
  Workflow,
  StepForward,
  Pause,
  Network,
  GitMerge,
  AudioLines,
} from 'lucide-react';
import { LOCALES } from '../../i18n/strings';
import { useIdeStore, type IdeMode } from '../../store/useIdeStore';

export function TopBar() {
  const mode = useIdeStore((state) => state.mode);
  const locale = useIdeStore((state) => state.locale);
  const theme = useIdeStore((state) => state.theme);
  const running = useIdeStore((state) => state.isRunning);
  const clockHz = useIdeStore((state) => state.clockHz);
  const showCriticalPath = useIdeStore((state) => state.showCriticalPath);
  const actions = useIdeStore();

  const items: Array<{ id: IdeMode; icon: typeof Cpu; label: string }> = [
    { id: 'schematic', icon: Workflow, label: LOCALES[locale].modes.schematic },
    { id: 'prefix-adder', icon: GitBranch, label: LOCALES[locale].modes.prefixAdder },
    { id: 'multiplier', icon: Activity, label: LOCALES[locale].modes.multiplier },
    { id: 'systolic', icon: Waves, label: LOCALES[locale].modes.systolic },
    { id: 'riscv', icon: Microchip, label: LOCALES[locale].modes.riscv },
    { id: 'cache', icon: Database, label: LOCALES[locale].modes.cache },
    { id: 'logic-fp', icon: Binary, label: LOCALES[locale].modes.logicFp },
    { id: 'verilog', icon: Cpu, label: LOCALES[locale].modes.verilog },
    { id: 'noc', icon: Network, label: LOCALES[locale].modes.noc },
    { id: 'tomasulo', icon: GitMerge, label: LOCALES[locale].modes.tomasulo },
    { id: 'dsp', icon: AudioLines, label: LOCALES[locale].modes.dsp },
  ];

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(actions.netlist, null, 2)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = `${actions.netlist.id}.json`;
    anchor.click();
    URL.revokeObjectURL(href);
  };

  return (
    <header className="h-[52px] shrink-0 overflow-x-auto border-b border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 flex items-center gap-3 text-[var(--sf-text)] [scrollbar-width:thin]">
      <div className="flex items-center gap-2 pr-3 border-r border-[var(--sf-border)]">
        <svg width="27" height="27" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M9 9h14v14H9z" stroke="var(--sf-accent)" strokeWidth="1.5" />
          <path
            d="M12 12h8v8h-8z"
            fill="var(--sf-accent)"
            fillOpacity=".22"
            stroke="var(--sf-accent)"
          />
          <path
            d="M12 3v6m8-6v6m0 14v6m-8-6v6M3 12h6m-6 8h6m14-8h6m-6 8h6"
            stroke="var(--sf-accent)"
            strokeWidth="1.5"
          />
        </svg>
        <span className="text-[13px] font-semibold tracking-tight">SiliconForge</span>
      </div>

      <nav className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.id === mode;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => actions.setMode(item.id)}
              className={`h-8 shrink-0 px-2 rounded-md flex items-center gap-1 text-[11px] transition-colors ${active ? 'bg-[var(--sf-surface-2)] text-[var(--sf-text)]' : 'text-[var(--sf-muted)] hover:text-[var(--sf-text)]'}`}
            >
              <Icon size={13} />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="ml-auto shrink-0 flex items-center gap-1.5">
        {mode === 'schematic' && (
          <>
            <button
              type="button"
              aria-label={running ? LOCALES[locale].controls.pause : LOCALES[locale].controls.play}
              onClick={() => actions.setRunning(!running)}
              className="h-8 w-8 grid place-items-center rounded-md text-[var(--sf-muted)] hover:bg-[var(--sf-surface-2)] hover:text-[var(--sf-text)]"
            >
              {running ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <button
              type="button"
              aria-label={LOCALES[locale].controls.step}
              onClick={actions.step}
              className="h-8 w-8 grid place-items-center rounded-md text-[var(--sf-muted)] hover:bg-[var(--sf-surface-2)] hover:text-[var(--sf-text)]"
            >
              <StepForward size={15} />
            </button>
            <button
              type="button"
              aria-label={LOCALES[locale].controls.reset}
              onClick={actions.reset}
              className="h-8 w-8 grid place-items-center rounded-md text-[var(--sf-muted)] hover:bg-[var(--sf-surface-2)] hover:text-[var(--sf-text)]"
            >
              <RotateCcw size={14} />
            </button>
            <label className="flex items-center gap-1 text-[10px] text-[var(--sf-muted)]">
              Hz
              <input
                aria-label="Clock frequency"
                type="number"
                min={1}
                max={10}
                value={clockHz}
                onChange={(event) => actions.setClockHz(Number(event.target.value))}
                className="w-9 bg-transparent text-center text-xs text-[var(--sf-text)] outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => actions.setShowCriticalPath(!showCriticalPath)}
              className={`h-7 px-2 rounded-full border text-[10px] ${showCriticalPath ? 'border-[var(--sf-accent)] text-[var(--sf-accent)]' : 'border-[var(--sf-border)] text-[var(--sf-muted)]'}`}
            >
              {LOCALES[locale].controls.criticalPath}
            </button>
          </>
        )}
        <button
          type="button"
          onClick={exportJson}
          title={LOCALES[locale].controls.exportJson}
          className="h-8 px-2.5 flex items-center gap-1.5 rounded-md border border-[var(--sf-border)] text-xs text-[var(--sf-muted)] hover:text-[var(--sf-text)]"
        >
          <Download size={13} /> {LOCALES[locale].controls.exportJson}
        </button>
        <button
          type="button"
          aria-label={LOCALES[locale].topBar.language}
          onClick={actions.toggleLocale}
          className="h-8 px-2 rounded-md text-[10px] font-semibold text-[var(--sf-muted)] hover:bg-[var(--sf-surface-2)]"
        >
          {locale === 'zh' ? 'ZH' : 'EN'}
        </button>
        <button
          type="button"
          aria-label={LOCALES[locale].topBar.theme}
          onClick={actions.toggleTheme}
          className="h-8 w-8 grid place-items-center rounded-md text-[var(--sf-muted)] hover:bg-[var(--sf-surface-2)]"
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>
    </header>
  );
}
