export type TomasuloOp = 'ADD' | 'MUL' | 'LOAD';
export interface TomasuloInstruction {
  op: TomasuloOp;
  destination: string;
  left?: number | string;
  right?: number | string;
}
export interface TomasuloSnapshot {
  cycle: number;
  issued: number;
  retired: number;
  rob: ReadonlyArray<{ destination: string; ready: boolean; value: number }>;
  stations: ReadonlyArray<{
    tag: string;
    busy: boolean;
    op: TomasuloOp;
    qj: string | null;
    qk: string | null;
  }>;
  cdb: { tag: string; value: number } | null;
  registers: Readonly<Record<string, number>>;
}
export function simulateTomasulo(
  program: readonly TomasuloInstruction[],
  maxCycles = 100,
): TomasuloSnapshot[] {
  if (!Number.isInteger(maxCycles) || maxCycles < 0 || maxCycles > 10000)
    throw new RangeError('maxCycles must be in [0,10000].');
  for (const inst of program)
    if (!['ADD', 'MUL', 'LOAD'].includes(inst.op) || !/^[A-Za-z][\w]*$/.test(inst.destination))
      throw new TypeError('Malformed Tomasulo instruction.');
  const registers: Record<string, number> = {};
  const rename = new Map<string, string>();
  const rob: Array<{ tag: string; destination: string; ready: boolean; value: number }> = [];
  const stations: Array<{
    tag: string;
    busy: boolean;
    op: TomasuloOp;
    vj: number | null;
    vk: number | null;
    qj: string | null;
    qk: string | null;
  }> = [];
  let issued = 0;
  let retired = 0;
  const snapshots: TomasuloSnapshot[] = [];
  for (let cycle = 1; cycle <= maxCycles && (issued < program.length || rob.length > 0); cycle++) {
    let cdb: { tag: string; value: number } | null = null;
    const ready = stations.find(
      (s) => s.busy && s.qj === null && (s.op === 'LOAD' || s.qk === null),
    );
    if (ready) {
      const value =
        ready.op === 'LOAD'
          ? (ready.vj ?? 0)
          : ready.op === 'ADD'
            ? (ready.vj ?? 0) + (ready.vk ?? 0)
            : (ready.vj ?? 0) * (ready.vk ?? 0);
      cdb = { tag: ready.tag, value };
      const entry = rob.find((r) => r.tag === ready.tag);
      if (entry) {
        entry.ready = true;
        entry.value = value;
      }
      for (const station of stations) {
        if (station.qj === ready.tag) {
          station.qj = null;
          station.vj = value;
        }
        if (station.qk === ready.tag) {
          station.qk = null;
          station.vk = value;
        }
      }
      stationRemove(stations, ready.tag);
    }
    const head = rob[0];
    if (head?.ready) {
      registers[head.destination] = head.value;
      if (rename.get(head.destination) === head.tag) rename.delete(head.destination);
      rob.shift();
      retired++;
    }
    if (issued < program.length && stations.filter((s) => s.busy).length < 6 && rob.length < 8) {
      const inst = program[issued]!;
      const tag = `R${issued}`;
      const operand = (
        value: number | string | undefined,
      ): { v: number | null; q: string | null } =>
        typeof value === 'number'
          ? { v: value, q: null }
          : value === undefined
            ? { v: 0, q: null }
            : rename.has(value)
              ? { v: null, q: rename.get(value)! }
              : { v: registers[value] ?? 0, q: null };
      const left = operand(inst.left);
      const right = operand(inst.right);
      stations.push({
        tag,
        busy: true,
        op: inst.op,
        vj: left.v,
        vk: right.v,
        qj: left.q,
        qk: inst.op === 'LOAD' ? null : right.q,
      });
      rob.push({ tag, destination: inst.destination, ready: false, value: 0 });
      rename.set(inst.destination, tag);
      issued++;
    }
    snapshots.push({
      cycle,
      issued,
      retired,
      rob: rob.map(({ destination, ready: isReady, value }) => ({
        destination,
        ready: isReady,
        value,
      })),
      stations: stations.map(({ tag, busy, op, qj, qk }) => ({ tag, busy, op, qj, qk })),
      cdb,
      registers: { ...registers },
    });
  }
  return snapshots;
}
function stationRemove(
  stations: Array<{
    tag: string;
    busy: boolean;
    op: TomasuloOp;
    vj: number | null;
    vk: number | null;
    qj: string | null;
    qk: string | null;
  }>,
  tag: string,
): void {
  const index = stations.findIndex((station) => station.tag === tag);
  if (index >= 0) stations.splice(index, 1);
}
