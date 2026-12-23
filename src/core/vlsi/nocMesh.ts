export type RoutingOrder = 'XY' | 'YX';
export interface Flit {
  id: number;
  source: number;
  destination: number;
  payload: number;
}
export interface NocSnapshot {
  cycle: number;
  delivered: Flit[];
  pending: Flit[];
  linksUsed: number;
  utilization: number;
}
export interface NocConfig {
  order: RoutingOrder;
  injectionRate: number;
  seed: number;
}
const side = 4;
export function routeMesh(source: number, destination: number, order: RoutingOrder): number[] {
  if (![source, destination].every((v) => Number.isInteger(v) && v >= 0 && v < 16))
    throw new RangeError('Router IDs must be in [0, 15].');
  if (order !== 'XY' && order !== 'YX') throw new RangeError('Routing order must be XY or YX.');
  let x = source % side;
  let y = Math.floor(source / side);
  const dx = destination % side;
  const dy = Math.floor(destination / side);
  const path = [source];
  const moveX = (): void => {
    while (x !== dx) {
      x += Math.sign(dx - x);
      path.push(y * side + x);
    }
  };
  const moveY = (): void => {
    while (y !== dy) {
      y += Math.sign(dy - y);
      path.push(y * side + x);
    }
  };
  if (order === 'XY') {
    moveX();
    moveY();
  } else {
    moveY();
    moveX();
  }
  return path;
}
export function simulateNoc(config: NocConfig, cycles = 20): NocSnapshot[] {
  if (config.order !== 'XY' && config.order !== 'YX')
    throw new RangeError('Routing order must be XY or YX.');
  if (
    !Number.isFinite(config.injectionRate) ||
    config.injectionRate < 0 ||
    config.injectionRate > 1
  )
    throw new RangeError('injectionRate must be in [0,1].');
  if (!Number.isSafeInteger(config.seed)) throw new RangeError('seed must be a safe integer.');
  if (!Number.isInteger(cycles) || cycles < 0 || cycles > 10000)
    throw new RangeError('cycles must be an integer in [0,10000].');
  let random = config.seed >>> 0;
  const nextRandom: () => number = () => {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    return random / 0x100000000;
  };
  const pending: Array<{ flit: Flit; path: number[]; progress: number }> = [];
  const delivered: Flit[] = [];
  const snapshots: NocSnapshot[] = [];
  for (let cycle = 1; cycle <= cycles; cycle++) {
    if (nextRandom() < config.injectionRate) {
      const source = Math.floor(nextRandom() * 16);
      const destination = Math.floor(nextRandom() * 16);
      pending.push({
        flit: { id: cycle, source, destination, payload: cycle },
        path: routeMesh(source, destination, config.order),
        progress: 0,
      });
    }
    let linksUsed = 0;
    for (let i = pending.length - 1; i >= 0; i--) {
      const item = pending[i]!;
      if (item.progress < item.path.length - 1) {
        item.progress++;
        linksUsed++;
      }
      if (item.progress === item.path.length - 1) {
        delivered.push(item.flit);
        pending.splice(i, 1);
      }
    }
    snapshots.push({
      cycle,
      delivered: delivered.map((f) => ({ ...f })),
      pending: pending.map((p) => ({ ...p.flit })),
      linksUsed,
      utilization: Math.min(100, (linksUsed / 48) * 100),
    });
  }
  return snapshots;
}
