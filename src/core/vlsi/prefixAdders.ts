import {
  PpaMetrics,
  PrefixArch,
  PrefixCell,
  PrefixGraph,
} from '../types';

type SupportedWidth = 4 | 8 | 16 | 32;

interface PrefixPlan {
  distances: number[];
  combine: (stage: number, bit: number, distance: number) => boolean;
}

const isSupportedWidth = (width: number): width is SupportedWidth =>
  width === 4 || width === 8 || width === 16 || width === 32;

const parseHex = (value: string, width: number): bigint => {
  const clean = value.trim().replace(/^0x/i, '');
  if (!/^[0-9a-f]+$/i.test(clean)) {
    throw new Error(`Invalid hexadecimal operand: ${value}`);
  }
  const parsed = BigInt(`0x${clean}`);
  return parsed & ((1n << BigInt(width)) - 1n);
};

const hexWidth = (value: bigint, width: number): string => {
  const digits = Math.ceil(width / 4);
  return (value & ((1n << BigInt(width)) - 1n))
    .toString(16)
    .toUpperCase()
    .padStart(digits, '0');
};

const log2Ceil = (value: number): number => {
  let result = 0;
  let current = 1;
  while (current < value) {
    current <<= 1;
    result += 1;
  }
  return result;
};

const makePlan = (arch: PrefixArch, width: number): PrefixPlan => {
  if (arch === 'ripple') {
    return {
      distances: Array.from({ length: width - 1 }, () => 1),
      combine: (stage, bit): boolean => bit === stage,
    };
  }
  const logStages = log2Ceil(width);
  const distances = Array.from({ length: logStages }, (_, index) => 1 << index);
  if (arch === 'sklansky') {
    return {
      distances,
      combine: (_stage, bit, distance): boolean => bit % (distance << 1) >= distance,
    };
  }
  if (arch === 'han-carlson') {
    const mid = Array.from({ length: Math.max(0, logStages - 1) }, (_, i) => 1 << (i + 1));
    return {
      distances: [1, ...mid, 1],
      combine: (stage, bit, _distance): boolean => {
        if (stage === 1) return bit % 2 === 1;
        if (stage === mid.length + 2) return bit > 0 && bit % 2 === 0;
        const d = mid[stage - 2];
        return bit % 2 === 1 && bit >= d;
      },
    };
  }
  if (arch === 'brent-kung') {
    const up = Array.from({ length: logStages }, (_, i) => 1 << i);
    const down = Array.from({ length: Math.max(0, logStages - 1) }, (_, i) => 1 << (logStages - 2 - i));
    return {
      distances: [...up, ...down],
      combine: (stage, bit, distance): boolean => {
        if (stage <= logStages) {
          const step = distance << 1;
          return (bit + 1) % step === 0 && bit >= distance;
        }
        const step = distance << 1;
        return bit >= step && (bit + 1 - distance) % step === 0;
      },
    };
  }
  return {
    distances,
    combine: (_stage, bit, distance): boolean => bit >= distance,
  };
};

const makeMetrics = (
  arch: PrefixArch,
  width: number,
  cells: PrefixCell[],
): PpaMetrics => {
  const logicLevels =
    arch === 'ripple' ? width + 1 : log2Ceil(width) + 1;
  const maxFanout =
    arch === 'ripple' ? 3 : arch === 'brent-kung' ? 3 : 4;
  const totalWireLength = cells.reduce((sum, cell) => {
    const inputLength = cell.inputs.reduce(
      (length, input) => length + Math.abs(cell.bit - input.bit) + 1,
      0,
    );
    return sum + inputLength;
  }, 0);
  const cellCount = cells.length;
  const estDelayPs = 18 * logicLevels + 2 * maxFanout;
  const estAreaNand2 = cellCount * 4.5 + width * 2.5;
  const estEnergyPj =
    (cellCount * 0.035 + totalWireLength * 0.004) *
    (1 + logicLevels * 0.08);

  return {
    label: `${arch}-${width}`,
    arch,
    logicLevels,
    cellCount,
    maxFanout,
    totalWireLength,
    estDelayPs,
    estAreaNand2,
    estEnergyPj,
  };
};

export const buildPrefixAdder = (
  arch: PrefixArch,
  width: SupportedWidth,
  aHex: string,
  bHex: string,
  cin: number,
): PrefixGraph => {
  if (!isSupportedWidth(width)) {
    throw new Error(`Unsupported prefix-adder width: ${width}`);
  }
  if (cin !== 0 && cin !== 1) {
    throw new Error(`Carry input must be zero or one: ${cin}`);
  }

  const a = parseHex(aHex, width);
  const b = parseHex(bHex, width);
  const plan = makePlan(arch, width);
  const cells: PrefixCell[] = [];
  const cellMap = new Map<string, PrefixCell>();

  const addCell = (cell: PrefixCell): void => {
    cells.push(cell);
    cellMap.set(`${cell.stage}:${cell.bit}`, cell);
  };

  for (let bit = 0; bit < width; bit += 1) {
    const ai = Number((a >> BigInt(bit)) & 1n);
    const bi = Number((b >> BigInt(bit)) & 1n);
    const cell: PrefixCell = {
      id: `pre_${bit}`,
      stage: 0,
      bit,
      kind: 'pre',
      inputs: [],
      p: ai ^ bi,
      g: ai & bi,
      onCriticalPath: false,
    };
    addCell(cell);
  }

  plan.distances.forEach((distance, index) => {
    const stage = index + 1;
    for (let bit = 0; bit < width; bit += 1) {
      const previous = cellMap.get(`${stage - 1}:${bit}`);
      if (previous === undefined) {
        throw new Error('Internal prefix graph reference error');
      }
      if (plan.combine(stage, bit, distance) && bit >= distance) {
        const lowerBit =
          arch === 'sklansky'
            ? Math.floor(bit / distance) * distance - 1
            : bit - distance;
        const lower = cellMap.get(`${stage - 1}:${lowerBit}`);
        if (lower === undefined) {
          throw new Error('Internal prefix graph lower reference error');
        }
        addCell({
          id: `s${stage}_b${bit}`,
          stage,
          bit,
          kind: lowerBit === 0 || (previous.p & lower.p) === 0 ? (bit === stage && arch === 'ripple' ? 'gray' : 'black') : 'black',
          inputs: [
            { stage: stage - 1, bit },
            { stage: stage - 1, bit: lowerBit },
          ],
          p: previous.p & lower.p,
          g: previous.g | (previous.p & lower.g),
          onCriticalPath: false,
        });
      } else {
        addCell({
          id: `s${stage}_b${bit}`,
          stage,
          bit,
          kind: 'buffer',
          inputs: [{ stage: stage - 1, bit }],
          p: previous.p,
          g: previous.g,
          onCriticalPath: false,
        });
      }
    }
  });

  const finalStage = plan.distances.length;
  const sumCells: PrefixCell[] = [];
  for (let bit = 0; bit < width; bit += 1) {
    const pre = cellMap.get(`0:${bit}`);
    const prevPrefix = bit > 0 ? cellMap.get(`${finalStage}:${bit - 1}`) : undefined;
    if (pre === undefined || (bit > 0 && prevPrefix === undefined)) {
      throw new Error('Internal final prefix reference error');
    }
    const carry =
      bit === 0 || prevPrefix === undefined
        ? cin
        : prevPrefix.g | (prevPrefix.p & cin);
    sumCells.push({
      id: `sum_${bit}`,
      stage: finalStage + 1,
      bit,
      kind: 'sum',
      inputs: [
        { stage: 0, bit },
        ...(bit === 0
          ? []
          : [{ stage: finalStage, bit: bit - 1 }]),
      ],
      p: pre.p,
      g: carry,
      onCriticalPath: false,
    });
  }
  cells.push(...sumCells);

  const mark = (stage: number, bit: number): void => {
    const cell = cellMap.get(`${stage}:${bit}`);
    if (cell === undefined || cell.onCriticalPath) {
      return;
    }
    cell.onCriticalPath = true;
    cell.inputs.forEach((input) => mark(input.stage, input.bit));
  };

  mark(finalStage + 1, width - 1);
  mark(finalStage, width - 1);

  const sumValue = (a + b + BigInt(cin)) & ((1n << BigInt(width)) - 1n);
  const cout = Number((a + b + BigInt(cin)) >> BigInt(width));
  const sumHex = hexWidth(sumValue, width);
  const computedSum = sumCells.reduce(
    (value, cell, bit) => value | (BigInt(cell.p ^ cell.g) << BigInt(bit)),
    0n,
  );
  if (computedSum !== sumValue || (cout !== 0 && cout !== 1)) {
    throw new Error('Prefix-adder bit-exact verification failed');
  }

  const metrics = makeMetrics(arch, width, cells);

  return {
    arch,
    width,
    stages: finalStage + 2,
    aHex: hexWidth(a, width),
    bHex: hexWidth(b, width),
    cin,
    sumHex,
    cout,
    cells,
    metrics,
  };
};

export const compareAllPrefixAdders = (
  width: SupportedWidth,
  aHex?: string,
  bHex?: string,
  cin?: number,
): PpaMetrics[] => {
  const a = aHex ?? '0';
  const b = bHex ?? '0';
  const carry = cin ?? 0;
  const architectures: PrefixArch[] = [
    'ripple',
    'kogge-stone',
    'brent-kung',
    'sklansky',
    'han-carlson',
  ];
  return architectures.map(
    (arch) => buildPrefixAdder(arch, width, a, b, carry).metrics,
  );
};
