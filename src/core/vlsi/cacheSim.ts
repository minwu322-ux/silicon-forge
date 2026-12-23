import type {
  CacheAccessRecord,
  CacheConfig,
  CacheLineState,
  CachePolicy,
  CacheSimSnapshot,
} from '../types';

export interface CacheTracePreset {
  id: string;
  name: string;
  nameZh: string;
  description: string;
  descriptionZh: string;
  accesses: Array<{ address: number; op: 'R' | 'W' }>;
}

type CacheAccess = CacheTracePreset['accesses'][number];

const MATRIX_SIZE = 4;
const INT_BYTES = 4;
const RANDOM_SEED = 0x53f04a21;

/**
 * Generate accesses to a 4×4 matrix of 32-bit integers stored in
 * contiguous row-major order.
 */
function createMatrixTrace(columnMajor: boolean): CacheAccess[] {
  const accesses: CacheAccess[] = [];

  for (let outer = 0; outer < MATRIX_SIZE; outer++) {
    for (let inner = 0; inner < MATRIX_SIZE; inner++) {
      const row = columnMajor ? inner : outer;
      const col = columnMajor ? outer : inner;

      accesses.push({
        address: (row * MATRIX_SIZE + col) * INT_BYTES,
        op: 'R',
      });
    }
  }

  return accesses;
}

/**
 * Two frequently accessed fields separated by 4 KiB alias the same set
 * in typical small power-of-two caches. Two ways can retain both lines.
 */
function createStrideThrashTrace(): CacheAccess[] {
  const accesses: CacheAccess[] = [];
  const baseA = 0x1000;
  const baseB = 0x2000;

  for (let iteration = 0; iteration < 16; iteration++) {
    accesses.push(
      { address: baseA, op: 'R' },
      { address: baseB, op: 'R' },
    );
  }

  return accesses;
}

/**
 * Three passes over 24 contiguous 16-byte records (384 bytes total).
 * Each iteration reads one field and updates another field in the same
 * record, exercising spatial locality, capacity misses and dirty eviction.
 */
function createWorkingSetTrace(): CacheAccess[] {
  const accesses: CacheAccess[] = [];
  const baseAddress = 0x4000;
  const recordCount = 24;
  const recordBytes = 16;
  const passes = 3;

  for (let pass = 0; pass < passes; pass++) {
    for (let record = 0; record < recordCount; record++) {
      const address = baseAddress + record * recordBytes;

      accesses.push(
        { address, op: 'R' },
        { address: address + INT_BYTES, op: 'W' },
      );
    }
  }

  return accesses;
}

export const CACHE_TRACES: CacheTracePreset[] = [
  {
    id: 'row-major',
    name: 'Row-major Matrix Scan',
    nameZh: '矩阵按行扫描',
    description:
      'Read a 4×4 matrix of 32-bit integers in row-major order. Consecutive 4-byte accesses exploit spatial locality and reuse each fetched cache line.',
    descriptionZh:
      '按行读取一个 4×4 的 32 位整数矩阵。连续的 4 字节访问具有良好的空间局部性，可充分利用每次载入的缓存行。',
    accesses: createMatrixTrace(false),
  },
  {
    id: 'col-major',
    name: 'Column-major Matrix Scan',
    nameZh: '矩阵按列扫描',
    description:
      'Read the same row-major 4×4 matrix one column at a time. The 16-byte stride reduces immediate spatial locality and can increase misses in small caches.',
    descriptionZh:
      '对同一个按行存储的 4×4 矩阵逐列读取。16 字节的访问步长降低了相邻访问的空间局部性，在小容量缓存中可能产生更多未命中。',
    accesses: createMatrixTrace(true),
  },
  {
    id: 'stride-thrash',
    name: 'Stride Conflict Thrashing',
    nameZh: '跨步访问冲突抖动',
    description:
      'Alternate between two hot addresses separated by 4 KiB. They repeatedly evict each other in a small direct-mapped cache, while 2-way or 4-way associativity can retain both lines.',
    descriptionZh:
      '交替访问两个相距 4 KiB 的热点地址。在小型直接映射缓存中，两者会反复相互驱逐；采用 2 路或 4 路组相联缓存则可同时保留两个缓存行。',
    accesses: createStrideThrashTrace(),
  },
  {
    id: 'working-set',
    name: 'Read/Write Working Set',
    nameZh: '读写混合工作集',
    description:
      'Make three passes over 24 records totaling 384 bytes. Each record is read and updated, exposing capacity misses and dirty-line writebacks when the working set exceeds cache capacity.',
    descriptionZh:
      '循环扫描 24 条记录共三次，工作集大小为 384 字节。每条记录均进行读取和更新，当工作集超过缓存容量时，可观察容量未命中和脏缓存行写回。',
    accesses: createWorkingSetTrace(),
  },
];

function validateConfig(config: CacheConfig): void {
  if (
    !Number.isSafeInteger(config.cacheBytes) ||
    config.cacheBytes <= 0
  ) {
    throw new RangeError('cacheBytes must be a positive safe integer.');
  }

  if (
    !Number.isSafeInteger(config.blockBytes) ||
    config.blockBytes <= 0
  ) {
    throw new RangeError('blockBytes must be a positive safe integer.');
  }

  if (
    !Number.isSafeInteger(config.associativity) ||
    config.associativity <= 0
  ) {
    throw new RangeError('associativity must be a positive safe integer.');
  }

  if (config.cacheBytes % config.blockBytes !== 0) {
    throw new RangeError(
      'cacheBytes must be an integer multiple of blockBytes.',
    );
  }

  const totalLines = config.cacheBytes / config.blockBytes;

  if (totalLines % config.associativity !== 0) {
    throw new RangeError(
      'The total number of cache lines must be divisible by associativity.',
    );
  }

  if (!Number.isFinite(config.hitCycles) || config.hitCycles < 0) {
    throw new RangeError('hitCycles must be a non-negative finite number.');
  }

  if (
    !Number.isFinite(config.missPenaltyCycles) ||
    config.missPenaltyCycles < 0
  ) {
    throw new RangeError(
      'missPenaltyCycles must be a non-negative finite number.',
    );
  }

  if (
    config.policy !== 'LRU' &&
    config.policy !== 'FIFO' &&
    config.policy !== 'RANDOM'
  ) {
    throw new RangeError('Unsupported cache replacement policy.');
  }

  if (
    config.writePolicy !== 'write-back' &&
    config.writePolicy !== 'write-through'
  ) {
    throw new RangeError('Unsupported cache write policy.');
  }
}

function createEmptyLine(): CacheLineState {
  return {
    valid: false,
    dirty: false,
    tag: 0,
    lruRank: 0,
    insertedAt: 0,
    lastAccessCycle: 0,
  };
}

/**
 * Seeded 32-bit linear congruential generator.
 * A fresh generator is created for every simulation so that identical
 * configurations and traces always produce identical replacement choices.
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;

  return (): number => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/**
 * Select an invalid way before considering any valid victim.
 *
 * LRU:    largest recency rank, where rank 0 is most recently used.
 * FIFO:   earliest insertion, unaffected by subsequent hits.
 * RANDOM: deterministic pseudo-random way within the selected set.
 */
function selectReplacementWay(
  set: CacheLineState[],
  policy: CachePolicy,
  random: () => number,
): number {
  const emptyWay = set.findIndex((line) => !line.valid);

  if (emptyWay !== -1) {
    return emptyWay;
  }

  if (policy === 'RANDOM') {
    return Math.floor(random() * set.length);
  }

  let victimWay = 0;

  for (let way = 1; way < set.length; way++) {
    const candidate = set[way]!;
    const victim = set[victimWay]!;

    if (policy === 'LRU') {
      if (candidate.lruRank > victim.lruRank) {
        victimWay = way;
      }
    } else if (candidate.insertedAt < victim.insertedAt) {
      victimWay = way;
    }
  }

  return victimWay;
}

/**
 * Move the accessed way to MRU while preserving the relative recency of
 * all other valid ways. Maintain ranks for every replacement policy so
 * that the visualization exposes actual recency even under FIFO/RANDOM.
 *
 * Called before overwriting a victim, allowing its previous rank to be
 * removed correctly even when it was not the least recently used line.
 */
function promoteToMru(set: CacheLineState[], accessedWay: number): void {
  const accessedLine = set[accessedWay]!;
  const previousRank = accessedLine.valid
    ? accessedLine.lruRank
    : Number.POSITIVE_INFINITY;

  for (let way = 0; way < set.length; way++) {
    if (way === accessedWay) {
      continue;
    }

    const line = set[way]!;

    if (line.valid && line.lruRank < previousRank) {
      line.lruRank++;
    }
  }

  accessedLine.lruRank = 0;
}

/**
 * Fully associative LRU reference cache for exact 3C classification.
 *
 * Set insertion order represents recency from LRU to MRU. Every access,
 * including a hit in the simulated cache, must update this shadow cache.
 */
class FullyAssociativeLru {
  private readonly capacity: number;
  private readonly blocks = new Set<number>();

  constructor(capacity: number) {
    this.capacity = capacity;
  }

  /**
   * Return the hit status before updating the reference cache.
   */
  access(blockAddress: number): boolean {
    const hit = this.blocks.delete(blockAddress);

    if (!hit && this.blocks.size === this.capacity) {
      const oldest = this.blocks.values().next();

      if (!oldest.done) {
        this.blocks.delete(oldest.value);
      }
    }

    this.blocks.add(blockAddress);

    return hit;
  }
}

/**
 * Simulate a set-associative cache and return an independent snapshot
 * for the initial empty state and after every memory reference.
 *
 * Address decomposition uses arithmetic rather than JavaScript bitwise
 * operations to avoid signed 32-bit address truncation:
 *
 *   blockAddress = floor(address / blockBytes)
 *   setIndex     = blockAddress mod setCount
 *   tag          = floor(blockAddress / setCount)
 *
 * Both write policies use write allocation. Write-back marks modified
 * lines dirty and writes them to memory only upon eviction. Write-through
 * immediately propagates stores and never creates dirty cache lines.
 *
 * Access record indices are zero-based. Snapshot steps, insertion times
 * and last-access timestamps use one-based logical access cycles.
 * Hit rate is expressed as a percentage in the range [0, 100].
 */
export function simulateCache(
  config: CacheConfig,
  accesses: Array<{ address: number; op: 'R' | 'W' }>,
): CacheSimSnapshot[] {
  validateConfig(config);

  const totalLines = config.cacheBytes / config.blockBytes;
  const setCount = totalLines / config.associativity;
  const totalSteps = accesses.length;

  const sets: CacheLineState[][] = Array.from(
    { length: setCount },
    () => Array.from({ length: config.associativity }, createEmptyLine),
  );

  const random = createSeededRandom(RANDOM_SEED);
  const seenBlocks = new Set<number>();
  const shadowCache = new FullyAssociativeLru(totalLines);

  const snapshots: CacheSimSnapshot[] = [];
  const history: CacheAccessRecord[] = [];

  let hits = 0;
  let misses = 0;
  let compulsoryMisses = 0;
  let capacityMisses = 0;
  let conflictMisses = 0;
  let writebacks = 0;

  /**
   * Copy all mutable state so later simulation steps cannot modify
   * previously captured snapshots or their access histories.
   */
  function captureSnapshot(): void {
    const step = history.length;
    const hitRate = step === 0 ? 0 : (hits / step) * 100;
    const amatCycles =
      config.hitCycles +
      (1 - hitRate / 100) * config.missPenaltyCycles;

    const snapshotHistory = history.map((record) => ({ ...record }));

    snapshots.push({
      step,
      totalSteps,
      sets: sets.map((set) => set.map((line) => ({ ...line }))),
      lastAccess:
        step === 0 ? null : snapshotHistory[step - 1]!,
      history: snapshotHistory,
      hits,
      misses,
      compulsoryMisses,
      capacityMisses,
      conflictMisses,
      writebacks,
      hitRate,
      amatCycles,
    });
  }

  // Step 0: all cache lines are invalid and no references have occurred.
  captureSnapshot();

  for (let index = 0; index < totalSteps; index++) {
    const access = accesses[index]!;

    if (
      !Number.isSafeInteger(access.address) ||
      access.address < 0
    ) {
      throw new RangeError(
        `Access ${index}: address must be a non-negative safe integer.`,
      );
    }

    if (access.op !== 'R' && access.op !== 'W') {
      throw new RangeError(
        `Access ${index}: operation must be 'R' or 'W'.`,
      );
    }

    const { address, op } = access;
    const cycle = index + 1;

    const blockAddress = Math.floor(address / config.blockBytes);
    const setIndex = blockAddress % setCount;
    const tag = Math.floor(blockAddress / setCount);
    const set = sets[setIndex]!;

    // Classify using the state immediately before the current access.
    const firstReference = !seenBlocks.has(blockAddress);
    const shadowHit = shadowCache.access(blockAddress);

    seenBlocks.add(blockAddress);

    let way = set.findIndex(
      (line) => line.valid && line.tag === tag,
    );

    const hit = way !== -1;
    let missKind: CacheAccessRecord['missKind'] = 'none';
    let evicted = false;
    let writeback = false;

    if (hit) {
      hits++;
    } else {
      misses++;

      // Compulsory misses take precedence over the reference-cache
      // result because every first reference also misses in the shadow.
      if (firstReference) {
        missKind = 'compulsory';
        compulsoryMisses++;
      } else if (!shadowHit) {
        missKind = 'capacity';
        capacityMisses++;
      } else {
        missKind = 'conflict';
        conflictMisses++;
      }

      way = selectReplacementWay(set, config.policy, random);

      const victim = set[way]!;

      evicted = victim.valid;
      writeback =
        evicted &&
        victim.dirty &&
        config.writePolicy === 'write-back';

      if (writeback) {
        writebacks++;
      }
    }

    // Update recency before filling the selected way so that its old
    // validity and rank remain available during rank maintenance.
    promoteToMru(set, way);

    const line = set[way]!;

    if (!hit) {
      // Read-allocate and write-allocate both start with a clean line.
      line.valid = true;
      line.tag = tag;
      line.dirty = false;
      line.insertedAt = cycle;
    }

    line.lastAccessCycle = cycle;

    if (op === 'W') {
      line.dirty = config.writePolicy === 'write-back';
    }

    // Read hits intentionally preserve an existing dirty bit.
    const record: CacheAccessRecord = {
      index,
      address,
      op,
      setIndex,
      tag,
      way,
      hit,
      missKind,
      evicted,
      writeback,
    };

    history.push(record);
    captureSnapshot();
  }

  return snapshots;
}
