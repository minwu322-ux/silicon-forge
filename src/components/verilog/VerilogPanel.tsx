import { useEffect, useMemo, useState } from 'react';
import { Check, Clipboard, Download, FileCode2, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { VerilogBundle } from '../../core/types';
import {
  generateMultiplierVerilog,
  generateNetlistVerilog,
  generatePrefixAdderVerilog,
  generateSystolicVerilog,
} from '../../core/verilog/codegen';
import {
  generateCacheControllerVerilog,
  generateRiscvCoreVerilog,
} from '../../core/verilog/codegenV2';
import { SYSTOLIC_WORKLOADS } from '../../core/vlsi/systolicArray';
import { useIdeStore } from '../../store/useIdeStore';

type Source =
  'schematic' | 'prefix-adder' | 'multiplier' | 'systolic' | 'riscv-core' | 'cache-controller';
type Artifact = 'rtl' | 'testbench';

const sourceOptions: Array<{ id: Source; label: string }> = [
  { id: 'schematic', label: 'Current Schematic' },
  { id: 'prefix-adder', label: 'Prefix Adder' },
  { id: 'multiplier', label: 'Multiplier' },
  { id: 'systolic', label: 'Systolic Array' },
  { id: 'riscv-core', label: 'RISC-V Core' },
  { id: 'cache-controller', label: 'Cache Controller' },
];

const tokenPattern =
  /(\/\/.*$|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|`[A-Za-z_][A-Za-z0-9_$]*|\b(?:module|endmodule|input|output|inout|wire|reg|logic|assign|always|always_ff|always_comb|posedge|negedge|begin|end|if|else|case|endcase|for|generate|endgenerate|parameter|localparam|function|endfunction|task|endtask|integer|signed|unsigned|initial|return|default|or|and|not)\b|\b\d+(?:'[sS]?[bBoOdDhH][0-9a-fA-F_xXzZ?]+)?\b)/g;

function highlightedLine(line: string, keyPrefix: string): ReactNode[] {
  const pieces: ReactNode[] = [];
  let cursor = 0;
  tokenPattern.lastIndex = 0;

  for (const match of line.matchAll(tokenPattern)) {
    const token = match[0];
    const index = match.index ?? cursor;
    if (index > cursor) {
      pieces.push(<span key={`${keyPrefix}-plain-${cursor}`}>{line.slice(cursor, index)}</span>);
    }

    let className = 'text-sky-300';
    if (token.startsWith('//') || token.startsWith('/*')) {
      className = 'text-slate-500';
    } else if (token.startsWith('"')) {
      className = 'text-emerald-300';
    } else if (token.startsWith('`')) {
      className = 'text-violet-300';
    } else if (/^\d/.test(token)) {
      className = 'text-amber-300';
    }

    pieces.push(
      <span className={className} key={`${keyPrefix}-token-${index}`}>
        {token}
      </span>,
    );
    cursor = index + token.length;
  }

  if (cursor < line.length) {
    pieces.push(<span key={`${keyPrefix}-tail`}>{line.slice(cursor)}</span>);
  }
  return pieces;
}

function downloadText(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function VerilogPanel() {
  const netlist = useIdeStore((state) => state.netlist);
  const prefixConfig = useIdeStore((state) => state.prefixConfig);
  const multConfig = useIdeStore((state) => state.multConfig);
  const systolicConfig = useIdeStore((state) => state.systolicConfig);

  const [source, setSource] = useState<Source>('schematic');
  const [artifact, setArtifact] = useState<Artifact>('rtl');
  const [copied, setCopied] = useState(false);

  const bundle: VerilogBundle = useMemo(() => {
    switch (source) {
      case 'prefix-adder':
        return generatePrefixAdderVerilog(prefixConfig.arch, prefixConfig.width as 4 | 8 | 16 | 32);
      case 'multiplier':
        return generateMultiplierVerilog(multConfig.arch, multConfig.width as 4 | 8 | 16);
      case 'systolic': {
        const workload = SYSTOLIC_WORKLOADS.find((item) => item.id === systolicConfig.workloadId);
        return generateSystolicVerilog(workload?.size ?? 4, systolicConfig.dataflow);
      }
      case 'cache-controller':
        return generateCacheControllerVerilog();
      case 'riscv-core':
        return generateRiscvCoreVerilog();
      case 'schematic':
        return generateNetlistVerilog(netlist);
    }
  }, [source, netlist, prefixConfig, multConfig, systolicConfig]);

  const code = artifact === 'rtl' ? bundle.rtl : bundle.testbench;
  const lines = code.split('\n');
  const filename = artifact === 'rtl' ? `${bundle.topModule}.v` : `${bundle.topModule}_tb.v`;

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyCode = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-[var(--panel-border)] bg-[var(--panel-bg)] text-[var(--panel-text)]"
      style={
        {
          '--panel-bg': 'var(--surface, #111827)',
          '--panel-border': 'var(--border, #273449)',
          '--panel-text': 'var(--text-primary, #e2e8f0)',
          '--panel-muted': 'var(--text-muted, #94a3b8)',
        } as React.CSSProperties
      }
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--panel-border)] px-4 py-3">
        <div className="flex items-center gap-2">
          <FileCode2 aria-hidden="true" className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold">Verilog</h2>
          {bundle.warnings.length > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300"
              title={bundle.warnings.join('\n')}
            >
              <TriangleAlert aria-hidden="true" className="h-3 w-3" />
              {bundle.warnings.length} {bundle.warnings.length === 1 ? 'warning' : 'warnings'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--panel-border)] px-2.5 py-1.5 text-xs transition hover:bg-white/5"
            onClick={() => void copyCode()}
            type="button"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Clipboard className="h-3.5 w-3.5" />
            )}
            {copied ? 'Copied!' : 'Copy'}
          </button>
          <button
            className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-2.5 py-1.5 text-xs font-medium text-slate-950 transition hover:bg-sky-400"
            onClick={() => downloadText(filename, code)}
            type="button"
          >
            <Download aria-hidden="true" className="h-3.5 w-3.5" />
            Download {artifact === 'rtl' ? '.v' : '_tb.v'}
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--panel-border)] px-4 py-3">
        <nav
          aria-label="Verilog source"
          className="flex flex-wrap gap-1 rounded-lg bg-black/15 p-1"
        >
          {sourceOptions.map((option) => (
            <button
              aria-pressed={source === option.id}
              className={`rounded-md px-3 py-1.5 text-xs transition ${
                source === option.id
                  ? 'bg-sky-500/15 font-medium text-sky-300'
                  : 'text-[var(--panel-muted)] hover:text-[var(--panel-text)]'
              }`}
              key={option.id}
              onClick={() => setSource(option.id)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </nav>
        <div
          aria-label="Generated file"
          className="flex rounded-lg border border-[var(--panel-border)] p-0.5"
        >
          <button
            aria-pressed={artifact === 'rtl'}
            className={`rounded-md px-3 py-1.5 text-xs transition ${
              artifact === 'rtl'
                ? 'bg-white/10 text-[var(--panel-text)]'
                : 'text-[var(--panel-muted)]'
            }`}
            onClick={() => setArtifact('rtl')}
            type="button"
          >
            Synthesizable RTL (.v)
          </button>
          <button
            aria-pressed={artifact === 'testbench'}
            className={`rounded-md px-3 py-1.5 text-xs transition ${
              artifact === 'testbench'
                ? 'bg-white/10 text-[var(--panel-text)]'
                : 'text-[var(--panel-muted)]'
            }`}
            onClick={() => setArtifact('testbench')}
            type="button"
          >
            Self-Checking Testbench (_tb.v)
          </button>
        </div>
      </div>

      {bundle.warnings.length > 0 && (
        <ul className="border-b border-amber-500/20 bg-amber-500/5 px-4 py-2 text-xs text-amber-300">
          {bundle.warnings.map((warning, index) => (
            <li key={`${index}-${warning}`}>{warning}</li>
          ))}
        </ul>
      )}

      <div className="min-h-0 flex-1 overflow-auto bg-slate-950/40 font-mono text-[12px] leading-5">
        <div className="min-w-max py-3">
          {lines.map((line, index) => (
            <div className="flex min-h-5" key={`${index}-${line}`}>
              <span
                aria-hidden="true"
                className="sticky left-0 w-12 shrink-0 select-none bg-[var(--panel-bg)] pr-3 text-right text-slate-600"
              >
                {index + 1}
              </span>
              <code className="whitespace-pre pr-8 text-slate-200">
                {highlightedLine(line, `line-${index}`)}
              </code>
            </div>
          ))}
        </div>
      </div>
      <footer className="flex items-center justify-between border-t border-[var(--panel-border)] px-4 py-2 text-[11px] text-[var(--panel-muted)]">
        <span>{filename}</span>
        <span>{lines.length} lines</span>
      </footer>
    </section>
  );
}
