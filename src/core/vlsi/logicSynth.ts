import type { KMapImplicant, LogicSynthResult } from '../types';

export interface LogicPreset {
  id: string;
  name: string;
  nameZh: string;
  truthTable: Array<0 | 1 | 'X'>;
}

export const LOGIC_PRESETS: LogicPreset[] = [
  {
    id: 'prime4',
    name: 'Prime detector',
    nameZh: '质数检测器',
    truthTable: [0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0],
  },
  {
    id: 'bcd7segA',
    name: 'BCD 7-segment A',
    nameZh: 'BCD 七段数码管 A 段',
    truthTable: [1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 'X', 'X', 'X', 'X', 'X', 'X'],
  },
  {
    id: 'majority4',
    name: '4-input majority',
    nameZh: '四输入多数表决',
    truthTable: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1],
  },
  {
    id: 'parity4',
    name: '4-input odd parity',
    nameZh: '四输入奇校验',
    truthTable: [0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0],
  },
];

interface Cube {
  bits: string;
  minterms: number[];
  combined: boolean;
}

function literalCount(bits: string): number {
  return [...bits].filter((bit) => bit !== '-').length;
}

function termFor(bits: string, variables: [string, string, string, string]): string {
  return [...bits]
    .map((bit, index) => (bit === '-' ? '' : `${variables[index]}${bit === '0' ? "'" : ''}`))
    .join('');
}

function canonicalTerm(minterm: number, variables: [string, string, string, string]): string {
  return variables
    .map((variable, index) => {
      const bit = (minterm >> (3 - index)) & 1;
      return `${variable}${bit === 0 ? "'" : ''}`;
    })
    .join('');
}

function mergeCubes(left: string, right: string): string | null {
  let differingIndex = -1;
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] === right[index]) continue;
    if (left[index] === '-' || right[index] === '-' || differingIndex !== -1) return null;
    differingIndex = index;
  }
  if (differingIndex === -1) return null;
  return `${left.slice(0, differingIndex)}-${left.slice(differingIndex + 1)}`;
}

export function minimizeKMap4(
  truthTable: Array<0 | 1 | 'X'>,
  variables: [string, string, string, string] = ['A', 'B', 'C', 'D'],
): LogicSynthResult {
  if (truthTable.length !== 16) {
    throw new RangeError('A 4-variable truth table must contain exactly 16 entries.');
  }

  const ones = truthTable.flatMap((value, index) => (value === 1 ? [index] : []));
  const allowed = truthTable.flatMap((value, index) => (value === 0 ? [] : [index]));
  const canonicalSop =
    ones.length === 0 ? '0' : ones.map((minterm) => canonicalTerm(minterm, variables)).join(' + ');
  const canonicalLiterals = ones.length * 4;

  let current = allowed.map((minterm): Cube => ({
    bits: minterm.toString(2).padStart(4, '0'),
    minterms: [minterm],
    combined: false,
  }));
  const primeMap = new Map<string, number[]>();

  while (current.length > 0) {
    const nextMap = new Map<string, Set<number>>();
    for (let leftIndex = 0; leftIndex < current.length; leftIndex += 1) {
      const left = current[leftIndex];
      for (let rightIndex = leftIndex + 1; rightIndex < current.length; rightIndex += 1) {
        const right = current[rightIndex];
        const mergedBits = mergeCubes(left.bits, right.bits);
        if (mergedBits === null) continue;
        left.combined = true;
        right.combined = true;
        const covered = nextMap.get(mergedBits) ?? new Set<number>();
        left.minterms.forEach((minterm) => covered.add(minterm));
        right.minterms.forEach((minterm) => covered.add(minterm));
        nextMap.set(mergedBits, covered);
      }
    }

    for (const cube of current) {
      if (!cube.combined && cube.minterms.some((minterm) => truthTable[minterm] === 1)) {
        primeMap.set(cube.bits, cube.minterms);
      }
    }

    current = [...nextMap.entries()].map(([bits, minterms]) => ({
      bits,
      minterms: [...minterms].sort((a, b) => a - b),
      combined: false,
    }));
  }

  const primes = [...primeMap.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([bits, minterms]) => ({
      bits,
      term: termFor(bits, variables),
      minterms: [...minterms].sort((a, b) => a - b),
      essential: false,
    }));

  for (const minterm of ones) {
    const covering = primes.filter((prime) => prime.minterms.includes(minterm));
    if (covering.length === 1) covering[0].essential = true;
  }

  const essentialIndices = primes.flatMap((prime, index) => (prime.essential ? [index] : []));
  const coveredByEssentials = new Set<number>();
  essentialIndices.forEach((index) =>
    primes[index].minterms.forEach((minterm) => coveredByEssentials.add(minterm)),
  );
  const remaining = ones.filter((minterm) => !coveredByEssentials.has(minterm));
  const candidates = primes
    .map((prime, index) => ({ index, prime }))
    .filter(({ index }) => !essentialIndices.includes(index));

  let bestIndices: number[] | null = null;
  let bestLiteralCost = Number.POSITIVE_INFINITY;

  const search = (uncovered: number[], chosen: number[], literalCost: number): void => {
    if (uncovered.length === 0) {
      if (
        bestIndices === null ||
        chosen.length < bestIndices.length ||
        (chosen.length === bestIndices.length && literalCost < bestLiteralCost)
      ) {
        bestIndices = [...chosen];
        bestLiteralCost = literalCost;
      }
      return;
    }
    if (bestIndices !== null && chosen.length >= bestIndices.length) return;

    let target = uncovered[0];
    let options = candidates.filter(({ index }) => primes[index].minterms.includes(target));
    for (const minterm of uncovered) {
      const matching = candidates.filter(({ index }) => primes[index].minterms.includes(minterm));
      if (matching.length < options.length) {
        target = minterm;
        options = matching;
      }
    }

    for (const candidate of options) {
      if (chosen.includes(candidate.index)) continue;
      const covered = new Set(primes[candidate.index].minterms);
      search(
        uncovered.filter((minterm) => !covered.has(minterm)),
        [...chosen, candidate.index],
        literalCost + literalCount(primes[candidate.index].bits),
      );
    }
  };

  search(remaining, [], 0);
  const selectedIndices = [...essentialIndices, ...(bestIndices ?? [])];
  const selectedImplicants: KMapImplicant[] = selectedIndices
    .sort((left, right) => left - right)
    .map((index) => primes[index]);
  const noZeros = truthTable.every((value) => value !== 0);
  const minimizedSop = noZeros
    ? '1'
    : selectedImplicants.length === 0
      ? '0'
      : selectedImplicants.map((prime) => prime.term).join(' + ');
  const minimizedLiterals = noZeros
    ? 0
    : selectedImplicants.reduce((total, prime) => total + literalCount(prime.bits), 0);
  const estimateNand2 = (terms: KMapImplicant[]): number => {
    if (terms.length === 0 || noZeros) return 0;
    const productGates = terms.reduce(
      (total, prime) => total + Math.max(0, literalCount(prime.bits) - 1),
      0,
    );
    return productGates + Math.max(0, terms.length - 1);
  };
  const canonicalNand2 = estimateNand2(
    ones.map((minterm) => ({
      bits: minterm.toString(2).padStart(4, '0'),
      term: canonicalTerm(minterm, variables),
      minterms: [minterm],
      essential: false,
    })),
  );
  const minimizedNand2 = estimateNand2(selectedImplicants);

  return {
    truthTable: [...truthTable],
    variables: [...variables],
    primeImplicants: primes,
    selectedImplicants,
    canonicalSop,
    minimizedSop,
    canonicalLiterals,
    minimizedLiterals,
    canonicalNand2,
    minimizedNand2,
    savingsPct:
      canonicalLiterals === 0
        ? 0
        : Math.max(
            0,
            Math.min(100, ((canonicalLiterals - minimizedLiterals) / canonicalLiterals) * 100),
          ),
  };
}
