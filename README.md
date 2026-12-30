# 3dbuilds

Open-source core of [3dbuilds.io](https://3dbuilds.io): describe a part in plain words, get a 3D model you can resize, and download it as STL, 3MF or STEP. This repository holds the parametric generators and the CAD worker behind it.

Try it in the browser, free and without an account: [text to CAD](https://3dbuilds.io/text-to-cad) · [Gridfinity generator](https://3dbuilds.io/gridfinity-generator) · [STL viewer](https://3dbuilds.io/stl-viewer) · [STL editor](https://3dbuilds.io/stl-editor) · [3MF to STL](https://3dbuilds.io/3mf-to-stl)

- **Parametric generators**: plain JavaScript modules with typed parameters, a pure `validate()` that catches unprintable or impossible sizes, and a `build()` that makes a solid with [Replicad](https://replicad.xyz).
- **CAD worker core**: a message handler you run inside a Web Worker. It builds, exports STL and STEP, and imports STEP. Where the kernel comes from (CDN, npm or self-hosted) is up to the host.
- **Local first**: geometry runs in the browser with OpenCascade compiled to WebAssembly. Files are not uploaded to build or export them.

## Free 3D models

[models/](models/) holds free 3D models made at 3dbuilds: GLB files made with AI (full and light) and parts as STEP and STL, each with its credit line. A list of models from Scenario's 3D Collection comes with them, as links. The code in this repository is MIT; the models are [CC BY 4.0](models/LICENSE).

## Status

Early. Three generators so far: `mounting-plate` (a two-hole plate), `gridfinity-bin` and `gridfinity-baseplate`. This package exports STL and STEP; the website also saves 3MF, and that writer will move here. The package is not on npm yet. The project was called DraftKit3D until December 2026.

## Use

```js
import { createHandler, generators, defaults } from '3dbuilds';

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

MIT for the code in this repository. The models and pictures in [models/](models/) and in the models releases are CC BY 4.0, see [models/LICENSE](models/LICENSE). The dependencies keep their own licenses: OpenCascade is LGPL-2.1, used unmodified as a separate module. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
