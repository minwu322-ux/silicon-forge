import { WaveformSample } from '../types';

function identifier(index: number): string {
  const first = 33 + (index % 94);
  const suffix = Math.floor(index / 94);
  return String.fromCharCode(first) + (suffix > 0 ? String.fromCharCode(33 + (suffix % 94)) : '');
}

function bits(raw: string, width: number): string {
  let value = raw.trim().toLowerCase();
  if (value.startsWith('0x')) {
    value = value.slice(2);
  }
  let parsed = 0n;
  try {
    parsed = value.length === 0 ? 0n : BigInt(`0x${value}`);
  } catch {
    parsed = 0n;
  }
  return (parsed & ((1n << BigInt(Math.max(1, width))) - 1n))
    .toString(2)
    .padStart(Math.max(1, width), '0');
}

export function exportVcd(
  samples: WaveformSample[],
  signalMeta: Array<{ id: string; name: string; width: number }>,
): string {
  const lines: string[] = [
    '$date',
    `  ${new Date().toISOString()}`,
    '$end',
    '$version SiliconForge $end',
    '$timescale 1ns $end',
    '$scope module top $end',
  ];
  const ids = new Map<string, string>();
  signalMeta.forEach((signal, index) => {
    const shortId = identifier(index);
    ids.set(signal.id, shortId);
    lines.push(`$var wire ${Math.max(1, signal.width)} ${shortId} ${signal.name} $end`);
  });
  lines.push('$upscope $end', '$enddefinitions $end', '$dumpvars');
  for (const signal of signalMeta) {
    const shortId = ids.get(signal.id) ?? '';
    const sample = samples[0]?.values[signal.id];
    const raw = sample?.raw ?? '0';
    if (signal.width === 1) {
      lines.push(`${bits(raw, 1)}${shortId}`);
    } else {
      lines.push(`b${bits(raw, signal.width)} ${shortId}`);
    }
  }
  lines.push('$end');
  for (const sample of samples) {
    lines.push(`#${sample.cycle}`);
    for (const signal of signalMeta) {
      const shortId = ids.get(signal.id) ?? '';
      const value = sample.values[signal.id];
      const raw = value?.raw ?? '0';
      if (signal.width === 1) {
        lines.push(`${bits(raw, 1)}${shortId}`);
      } else {
        lines.push(`b${bits(raw, signal.width)} ${shortId}`);
      }
    }
  }
  return `${lines.join('\n')}\n`;
}
