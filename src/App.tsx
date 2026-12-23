import { useEffect, useState } from 'react';
import { TopBar } from './components/layout/TopBar';
import { useIdeStore } from './store/useIdeStore';
import SchematicCanvas from './components/schematic/SchematicCanvas';
import { WaveformDock } from './components/waveform/WaveformDock';
import PrefixAdderStudio from './components/vlsi/PrefixAdderStudio';
import MultiplierStudio from './components/vlsi/MultiplierStudio';
import SystolicStudio from './components/vlsi/SystolicStudio';
import { VerilogPanel } from './components/verilog/VerilogPanel';
import RiscvStudio from './components/vlsi/RiscvStudio';
import CacheStudio from './components/vlsi/CacheStudio';
import LogicFpStudio from './components/vlsi/LogicFpStudio';
import NocStudio from './components/vlsi/NocStudio';
import TomasuloStudio from './components/vlsi/TomasuloStudio';
import DspStudio from './components/vlsi/DspStudio';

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
            <SchematicCanvas />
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
                <WaveformDock />
              </div>
            )}
          </div>
        </main>
      ) : (
        <main className="min-h-0 flex-1 overflow-auto">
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
        </main>
      )}
    </div>
  );
}
