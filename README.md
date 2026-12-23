# SiliconForge

![CI](https://github.com/minwu322-ux/silicon-forge/actions/workflows/ci.yml/badge.svg)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)

Interactive browser-based digital logic & VLSI microarchitecture workbench featuring **11 lazy-loaded studios**, bit-exact hardware algorithms, waveform inspection, and structural Verilog import/export.

## Studios (11 / 11 Interactive)

- **Schematic & Waveform** — Interactive gate-level schematic editor, event-driven simulation, and VCD export dock.
- **Prefix Adders** — Brent–Kung, Kogge–Stone, Sklansky, Ladner–Fischer, Han–Carlson, and Knowles topologies verified up to 32-bit width.
- **Multipliers** — Booth-4 partial product generation and Wallace/Dadda reduction trees.
- **Systolic Array** — Cycle-accurate matrix-multiply PE grid animation with dataflow telemetry.
- **Verilog Studio** — Bidirectional structural Verilog netlist generation and parser import.
- **RISC-V 5-Stage Pipeline** — Editable RV32 assembly, EX/MEM & MEM/WB forwarding arcs, stall/flush bubbles, CPI/IPC metrics, and register file view.
- **Cache Hierarchy & 3C Misses** — Configurable size/block/associativity/policy/write-policy, 32-bit address bit breakdown, hit-rate sparkline, and active set/way highlights.
- **Logic Synthesis & IEEE-754** — Interactive 4×4 Gray-code Quine–McCluskey K-map minimizer (implicant highlighting + NAND2 savings) and clickable FP32/FP16 bit-field flipper.
- **4×4 Wormhole NoC Mesh** — Clickable router endpoints, XY/YX dimension-order routing, congestion heatmap, and 40-cycle traffic trend.
- **Tomasulo OoO Execution** — Hazard presets (RAW, WAW/WAR renaming, Load–Mul–Add), Issue Queue / Reservation Stations / ROB / animated Common Data Bus (CDB) SVG datapath.
- **DSP Hardware** — FIR/MAC datapath exploration and fixed-point verification.

## Quickstart

```bash
npm install
npm run dev       # Start local Vite dev server
npm test          # Vitest suite (81 tests)
npm run build     # TypeScript check + lazy-chunked production build
```

## Architecture & Scope

- Pure TypeScript + React 19 + Zustand + Tailwind CSS + Vite (every studio code-split via `React.lazy`, main bundle ~238 kB gzipped ~76 kB).
- Designed as an interactive educational & microarchitecture exploration workbench — not a sign-off commercial EDA toolchain.
