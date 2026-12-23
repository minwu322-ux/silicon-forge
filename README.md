# SiliconForge

SiliconForge is a browser-based digital design and VLSI learning workspace built with React 19, TypeScript, Vite, Tailwind CSS v4 and Zustand.

## Quick start

```sh
npm install
npm run dev
```

## Features

- Interactive schematic editor, cycle simulator, waveform view and generated Verilog.
- Prefix-adder, multiplier and systolic-array analysis studios.
- Five-stage RISC-V pipeline, cache hierarchy, Boolean synthesis and IEEE-754 tools.
- Structural Verilog import into a circuit netlist.
- 4×4 XY/YX mesh routing and Tomasulo out-of-order execution demonstrations.

## Verification

```sh
npm run typecheck
npm test
npm run build
```

Core algorithm modules are deterministic and tested in Node with Vitest. The Vite app is a client-side workspace; RTL exports are educational synthesizable examples and should be independently validated for a target implementation.

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for module boundaries and simulator invariants.
