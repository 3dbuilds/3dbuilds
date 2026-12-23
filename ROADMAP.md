# DraftKit3D open source: what is here and what is coming

DraftKit3D (https://draftkit3d.com) runs its CAD in the browser. The parts that
do the geometry are open source here under MIT, so you can use them in your own
code, from an AI assistant over MCP, or from the command line.

## In this repo now
- `src/generators/`: parametric part generators. Each one has `params`, `validate()` and `build()`.
  First one: a two-hole mounting plate.
- `src/worker-core.js`: the message handler the website runs in a Web Worker
  (build, export STL / STEP, import STEP).
- Tests that run the real OpenCascade kernel in Node.

## Planned, in order
1. **More generators**, the same ones the website ships. Gridfinity bin and baseplate are in;
   next: enclosure, spur gear, box with lid. They are published here gradually, in weekly batches.
2. **Mesh tools** behind the STL viewer and STL editor: read STL / 3MF / OBJ,
   measure size, volume and triangles, lay flat, scale, mirror, plane cut, merge, light repair.
3. **MCP server** (`npx draftkit3d-mcp`), local and free. Your AI assistant
   (Claude, Cursor, ChatGPT desktop) calls tools such as:
   - `list_generators` / `build_part`: make a part from a generator with your numbers, save STL, STEP or 3MF;
   - `run_replicad`: run Replicad code that the assistant wrote and export the result;
   - `inspect_mesh`: size, volume and print checks for an STL.
   Everything runs on your machine, and the AI is your own subscription, so there is no cost.
4. **CLI**: the same tools from the shell, for scripts and batch jobs.
5. **HTTP API** (later): text-to-CAD generation on DraftKit3D's servers, with an API key.
   This one uses our AI, so it will have free and paid limits like the website.

## Licence
MIT for this code. OpenCascade (via replicad-opencascadejs) is LGPL-2.1 and is
used unmodified as a separate module; see THIRD_PARTY_NOTICES.md.
