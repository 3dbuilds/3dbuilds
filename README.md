# DraftKit3D

Open-source core of [draftkit3d.com](https://draftkit3d.com), a browser workbench that turns a text description into an editable parametric part you can download as STEP or STL (3MF export is planned).

- **Parametric generators**: plain JavaScript modules with typed parameters, a pure `validate()` that catches unprintable or impossible sizes, and a `build()` that makes a solid with [Replicad](https://replicad.xyz).
- **CAD worker core**: a message handler you run inside a Web Worker. It builds, exports STL and STEP, and imports STEP. Where the kernel comes from (CDN, npm or self-hosted) is up to the host.
- **Local first**: geometry runs in the browser with OpenCascade compiled to WebAssembly. Files are not uploaded to build or export them.

## Status

Early. Three generators so far: `mounting-plate` (a two-hole plate), `gridfinity-bin` and `gridfinity-baseplate`. More generators and 3MF export are planned.

## Use

```js
import { createHandler, generators, defaults } from 'draftkit3d';

const handle = createHandler(async () => {
  const r = await import('replicad');
  const { default: opencascade } = await import('replicad-opencascadejs');
  r.setOC(await opencascade());
  return r;
});

const gen = generators['mounting-plate'];
const res = await handle({ id: 1, type: 'build', payload: { generator: gen.id, params: defaults(gen) } });
// res.out: { size: [80, 30, 4], volume, faces, mesh, warnings }
const stl = await handle({ id: 2, type: 'stl' });   // res.out.blob
const step = await handle({ id: 3, type: 'step' }); // res.out.blob
```

In a browser, put `createHandler` inside a module Worker and wire `self.onmessage` to it.

## Develop

```bash
npm install
npm test
```

The kernel test runs the real OpenCascade build in Node. It checks the plate's size, compares its volume with the analytic value, and round-trips it through STEP.

## Add a generator

Create `src/generators/<id>.js` exporting `id`, `params`, `validate(p)` and `build(r, p)`, then register it in `src/generators/index.js`. Keep `validate` pure, so it can run without the kernel and be unit tested. Add tests for the sizes that must be rejected.

## License

MIT for DraftKit3D's code. The dependencies keep their own licenses: OpenCascade is LGPL-2.1, used unmodified as a separate module. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
