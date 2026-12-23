import {
  BoothGroup,
  DotStage,
  MultiplierAnalysis,
  MultiplierArch,
  PpaMetrics,
} from '../types';

type SupportedWidth = 4 | 8 | 16;

interface ReductionResult {
  stages: DotStage[];
  totalFA: number;
  totalHA: number;
}

const parseHex = (value: string, width: number): bigint => {
  const clean = value.trim().replace(/^0x/i, '');
  if (!/^[0-9a-f]+$/i.test(clean)) {
    throw new Error(`Invalid hexadecimal operand: ${value}`);
  }
  return BigInt(`0x${clean}`) & ((1n << BigInt(width)) - 1n);
};

const signedValue = (value: bigint, width: number): bigint => {
  const sign = 1n << BigInt(width - 1);
  return (value & sign) !== 0n
    ? value - (1n << BigInt(width))
    : value;
};

const hexWidth = (value: bigint, width: number): string => {
  const digits = Math.ceil(width / 4);
  return (value & ((1n << BigInt(width)) - 1n))
    .toString(16)
    .toUpperCase()
    .padStart(digits, '0');
};

const initialHeights = (groups: BoothGroup[], outputWidth: number): number[] => {
  const heights = Array<number>(outputWidth + 2).fill(0);
  groups.forEach((group) => {
    const absoluteFactor = Math.abs(group.factor);
    for (let bit = 0; bit < outputWidth; bit += 1) {
      const position = group.shift + bit;
      if (position < heights.length && absoluteFactor !== 0) {
        heights[position] += 1;
      }
    }
  });
  return heights;
};

const stageFromHeights = (
  stage: number,
  label: string,
  heights: number[],
  faCount: number,
  haCount: number,
): DotStage => ({
  stage,
  label,
  heights: [...heights],
  maxHeight: heights.reduce((maximum, height) => Math.max(maximum, height), 0),
  faCount,
  haCount,
  totalDots: heights.reduce((sum, height) => sum + height, 0),
});

const reduceToTarget = (
  initial: number[],
  targets: number[],
  label: string,
): ReductionResult => {
  let heights = [...initial];
  const stages: DotStage[] = [
    stageFromHeights(0, 'partial products', heights, 0, 0),
  ];
  let totalFA = 0;
  let totalHA = 0;

  targets.forEach((target, targetIndex) => {
    const next = Array<number>(heights.length + 1).fill(0);
    let faCount = 0;
    let haCount = 0;
    for (let column = 0; column < heights.length; column += 1) {
      const incoming = heights[column];
      let remaining = incoming + next[column];
      const priorCarry = next[column];
      let colFA = 0;
      let colHA = 0;
      while (remaining > target) {
        if (remaining - target >= 2) {
          remaining -= 2;
          colFA += 1;
        } else {
          remaining -= 1;
          colHA += 1;
        }
      }
      faCount += colFA;
      haCount += colHA;
      next[column] = remaining;
      next[column + 1] += colFA + colHA;
      void priorCarry;
    }
    heights = next;
    totalFA += faCount;
    totalHA += haCount;
    stages.push(
      stageFromHeights(
        targetIndex + 1,
        `${label} compression ${target}`,
        heights,
        faCount,
        haCount,
      ),
    );
  });

  return { stages, totalFA, totalHA };
};

const wallaceReduction = (initial: number[]): ReductionResult => {
  let heights = [...initial];
  const stages: DotStage[] = [
    stageFromHeights(0, 'partial products', heights, 0, 0),
  ];
  let totalFA = 0;
  let totalHA = 0;
  let stage = 1;

  while (heights.reduce((maximum, height) => Math.max(maximum, height), 0) > 2) {
    const next = Array<number>(heights.length + 1).fill(0);
    let faCount = 0;
    let haCount = 0;
    for (let column = 0; column < heights.length; column += 1) {
      const fullAdders = Math.floor(Math.max(0, heights[column] - 2) / 2);
      const remainder = heights[column] - fullAdders * 3;
      faCount += fullAdders;
      next[column] += remainder;
      next[column + 1] += fullAdders;
      if (next[column] > 2) {
        next[column + 1] += 1;
        next[column] -= 1;
        haCount += 1;
      }
    }
    heights = next;
    totalFA += faCount;
    totalHA += haCount;
    stages.push(stageFromHeights(stage, 'Wallace 3:2 compression', heights, faCount, haCount));
    stage += 1;
  }

  return { stages, totalFA, totalHA };
};

const daddaTargets = (maximum: number): number[] => {
  const ascending: number[] = [2, 3];
  while (ascending[ascending.length - 1] < maximum) {
    const last = ascending[ascending.length - 1];
    ascending.push(Math.floor(last * 3 / 2));
  }
  ascending.pop();
  return ascending.reverse();
};

const makeArrayStages = (
  groups: BoothGroup[],
  width: number,
): ReductionResult => {
  const heights = initialHeights(groups, width * 2);
  const stages: DotStage[] = [stageFromHeights(0, 'partial products', heights, 0, 0)];
  let totalFA = 0;
  let totalHA = 0;
  let stage = 1;
  while (heights.reduce((m, h) => Math.max(m, h), 0) > 2) {
    const next = Array<number>(heights.length + 1).fill(0);
    let faCount = 0;
    let haCount = 0;
    for (let col = 0; col < heights.length; col += 1) {
      if (heights[col] >= 3) {
        next[col] += heights[col] - 2;
        next[col + 1] += 1;
        faCount += 1;
      } else {
        next[col] += heights[col];
      }
    }
    heights.splice(0, heights.length, ...next.slice(0, heights.length));
    totalFA += faCount;
    totalHA += haCount;
    stages.push(stageFromHeights(stage, `array CSA row ${stage}`, heights, faCount, haCount));
    stage += 1;
  }
  return { stages, totalFA, totalHA };
};

const makeBoothGroups = (
  a: bigint,
  b: bigint,
  width: number,
  signed: boolean,
): BoothGroup[] => {
  const groups: BoothGroup[] = [];
  const groupCount = Math.ceil(width / 2);
  const aValue = signed ? signedValue(a, width) : a;
  for (let index = 0; index < groupCount; index += 1) {
    const bitAt = (position: number): number => {
      if (position < 0) {
        return 0;
      }
      if (position >= width) {
        return signed ? Number((b >> BigInt(width - 1)) & 1n) : 0;
      }
      return Number((b >> BigInt(position)) & 1n);
    };
    const low = bitAt(index * 2 - 1);
    const middle = bitAt(index * 2);
    const high = bitAt(index * 2 + 1);
    const code = (high << 2) | (middle << 1) | low;
    const factor: -2 | -1 | 0 | 1 | 2 =
      code === 0 || code === 7
        ? 0
        : code === 1 || code === 2
          ? 1
          : code === 3
            ? 2
            : code === 4
              ? -2
              : -1;
    const partial = aValue * BigInt(factor) * (1n << BigInt(index * 2));
    groups.push({
      index,
      bits: `${high}${middle}${low}`,
      factor,
      shift: index * 2,
      partialHex: hexWidth(partial, width * 2),
    });
  }
  return groups;
};

const makeArrayGroups = (
  a: bigint,
  b: bigint,
  width: number,
): BoothGroup[] => {
  const groups: BoothGroup[] = [];
  for (let index = 0; index < width; index += 1) {
    const factor = Number((b >> BigInt(index)) & 1n) as 0 | 1;
    const partial = factor === 0 ? 0n : a << BigInt(index);
    groups.push({
      index,
      bits: `00${factor}`,
      factor,
      shift: index,
      partialHex: hexWidth(partial, width * 2),
    });
  }
  return groups;
};

const makeMetrics = (
  arch: MultiplierArch,
  width: number,
  stages: DotStage[],
  totalFA: number,
  totalHA: number,
): PpaMetrics => {
  const logicLevels =
    arch === 'array'
      ? width + 1
      : Math.max(2, stages.length + Math.ceil(Math.log2(width)));
  const cellCount = width * width + totalFA + totalHA;
  const maxFanout = arch === 'array' ? 3 : 4;
  const totalWireLength = stages.reduce(
    (sum, stage) => sum + stage.heights.reduce((inner, height) => inner + height, 0),
    0,
  );
  const estDelayPs = logicLevels * 24 + maxFanout * 3;
  const estAreaNand2 = cellCount * 5.2 + width * 8;
  const estEnergyPj =
    (cellCount * 0.055 + totalWireLength * 0.003) *
    (1 + logicLevels * 0.06);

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

export const buildMultiplier = (
  arch: MultiplierArch,
  width: SupportedWidth,
  aHex: string,
  bHex: string,
  signed: boolean,
): MultiplierAnalysis => {
  const a = parseHex(aHex, width);
  const b = parseHex(bHex, width);
  const aArithmetic = signed ? signedValue(a, width) : a;
  const bArithmetic = signed ? signedValue(b, width) : b;
  const product = aArithmetic * bArithmetic;
  const productHex = hexWidth(product, width * 2);

  const boothGroups =
    arch === 'array'
      ? makeArrayGroups(a, b, width)
      : makeBoothGroups(a, b, width, signed);
  const initial = initialHeights(boothGroups, width * 2);
  let reduction: ReductionResult;

  if (arch === 'array') {
    reduction = makeArrayStages(boothGroups, width);
  } else if (arch === 'booth4-wallace') {
    reduction = wallaceReduction(initial);
  } else {
    const maximum = initial.reduce(
      (result, height) => Math.max(result, height),
      0,
    );
    reduction = reduceToTarget(
      initial,
      daddaTargets(maximum),
      'Dadda',
    );
  }

  const expected = hexWidth(product, width * 2);
  if (expected !== productHex) {
    throw new Error('Multiplier bit-exact verification failed');
  }

  const metrics = makeMetrics(
    arch,
    width,
    reduction.stages,
    reduction.totalFA,
    reduction.totalHA,
  );

  return {
    arch,
    width,
    signed,
    aHex: hexWidth(a, width),
    bHex: hexWidth(b, width),
    productHex,
    boothGroups,
    stages: reduction.stages,
    totalFA: reduction.totalFA,
    totalHA: reduction.totalHA,
    metrics,
  };
};

export const compareAllMultipliers = (
  width: SupportedWidth,
  signed = false,
): PpaMetrics[] => {
  const architectures: MultiplierArch[] = [
    'array',
    'booth4-wallace',
    'booth4-dadda',
  ];
  return architectures.map(
    (arch) => buildMultiplier(arch, width, '0', '0', signed).metrics,
  );
};
