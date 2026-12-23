# Architecture

```text
React UI (src/components) ── Zustand workspace state (src/store)
            │                           │
            └──── deterministic engines (src/core) ──── Vitest tests
```

## Boundaries

- `src/core/types.ts` contains shared domain models.
- `src/core/vlsi` provides pure deterministic arithmetic, cache, pipeline, mesh-network and Tomasulo algorithms.
- `src/core/verilog` provides structural parsing and RTL generation without browser dependencies.
- `src/components` renders studios and interactive schematic views; browser APIs remain in UI components.
- `src/store/useIdeStore.ts` owns user preferences, workspace selection and schematic editing history.

## Invariants

- Simulations return snapshots rather than mutating UI state; seeded pseudo-random behavior is reproducible.
- RISC-V x0 remains zero. Cache snapshots preserve prior history and per-step statistics.
- Mesh router identifiers are 0 through 15 and XY/YX routing is deterministic.
- Tomasulo results are broadcast to dependent stations and committed in ROB order.
- Verilog import handles a documented structural subset and reports unsupported constructs instead of evaluating source text.
- Tests use Vitest and can exercise core algorithms without a DOM.
