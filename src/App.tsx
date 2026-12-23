import { Suspense, lazy, useEffect, useState } from 'react';
import { TopBar } from './components/layout/TopBar';
import { useIdeStore } from './store/useIdeStore';

const SchematicCanvas = lazy(() => import('./components/schematic/SchematicCanvas'));
const WaveformDock = lazy(() =>
  import('./components/waveform/WaveformDock').then((m) => ({ default: m.WaveformDock })),
);
const PrefixAdderStudio = lazy(() => import('./components/vlsi/PrefixAdderStudio'));
const MultiplierStudio = lazy(() => import('./components/vlsi/MultiplierStudio'));
const SystolicStudio = lazy(() => import('./components/vlsi/SystolicStudio'));
const VerilogPanel = lazy(() =>
  import('./components/verilog/VerilogPanel').then((m) => ({ default: m.VerilogPanel })),
);
const RiscvStudio = lazy(() => import('./components/vlsi/RiscvStudio'));
const CacheStudio = lazy(() => import('./components/vlsi/CacheStudio'));
const LogicFpStudio = lazy(() => import('./components/vlsi/LogicFpStudio'));
const NocStudio = lazy(() => import('./components/vlsi/NocStudio'));
const TomasuloStudio = lazy(() => import('./components/vlsi/TomasuloStudio'));
const DspStudio = lazy(() => import('./components/vlsi/DspStudio'));

const StudioFallback = () => (
  <div className="flex h-full items-center justify-center p-8 text-xs text-[var(--sf-muted)]">
    Loading studio…
  </div>
);

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

export default function App() {
  const theme = useIdeStore((state) => state.theme);
  const mode = useIdeStore((state) => state.mode);
  const running = useIdeStore((state) => state.isRunning);
  const setRunning = useIdeStore((state) => state.setRunning);
  const step = useIdeStore((state) => state.step);
  const reset = useIdeStore((state) => state.reset);
  const [waveformOpen, setWaveformOpen] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        isTypingTarget(event.target) ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (event.code === 'Space') {
        event.preventDefault();
        setRunning(!running);
      } else if (event.key.toLowerCase() === 's') {
        step();
      } else if (event.key.toLowerCase() === 'r') {
        reset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [running, reset, setRunning, step]);

  useEffect(() => {
    if (mode !== 'schematic' || !running) return undefined;
    const timer = window.setInterval(() => step(), 1000 / useIdeStore.getState().clockHz);
    return () => window.clearInterval(timer);
  }, [mode, running, step]);

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-[var(--sf-bg)] text-[var(--sf-text)]">
      <TopBar />
      {mode === 'schematic' ? (
        <main className="flex min-h-0 flex-1 flex-col">
          <section className="min-h-0 flex-1">
            <Suspense fallback={<StudioFallback />}>
              <SchematicCanvas />
            </Suspense>
          </section>
          <div
            className={`shrink-0 border-t border-[var(--sf-border)] transition-[height] ${waveformOpen ? 'h-[210px]' : 'h-9'}`}
          >
            <button
              type="button"
              onClick={() => setWaveformOpen((open) => !open)}
              className="h-9 w-full px-4 text-left text-xs text-[var(--sf-muted)]"
            >
              {waveformOpen ? '⌄ Waveform' : '⌃ Waveform'}
            </button>
            {waveformOpen && (
              <div className="h-[174px]">
                <Suspense fallback={null}>
                  <WaveformDock />
                </Suspense>
              </div>
            )}
          </div>
        </main>
      ) : (
        <main className="min-h-0 flex-1 overflow-auto">
          <Suspense fallback={<StudioFallback />}>
            {mode === 'prefix-adder' && <PrefixAdderStudio />}
            {mode === 'multiplier' && <MultiplierStudio />}
            {mode === 'systolic' && <SystolicStudio />}
            {mode === 'verilog' && <VerilogPanel />}
            {mode === 'riscv' && <RiscvStudio />}
            {mode === 'cache' && <CacheStudio />}
            {mode === 'logic-fp' && <LogicFpStudio />}
            {mode === 'noc' && <NocStudio />}
            {mode === 'tomasulo' && <TomasuloStudio />}
            {mode === 'dsp' && <DspStudio />}
          </Suspense>
        </main>
      )}
    </div>
  );
}
