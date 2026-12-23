# Third-party notices

DraftKit3D's own code is MIT licensed (see `LICENSE`). It depends on these projects, which keep their own licenses:

| Project | Version | License | How it is used |
|---|---|---|---|
| [Replicad](https://github.com/sgenoud/replicad) | 1.2.2 | MIT | CAD modelling API |
| [replicad-opencascadejs](https://www.npmjs.com/package/replicad-opencascadejs) (OpenCascade Technology compiled to WebAssembly) | 1.2.1 | LGPL-2.1 with the OCCT exception | Geometry kernel. Loaded unmodified at runtime as a separate module; not bundled into or linked statically with DraftKit3D code |
| [gridfinity-rebuilt-openscad](https://github.com/kennetek/gridfinity-rebuilt-openscad) | n/a | MIT | Gridfinity dimensions (foot profile, stacking lip, label shelf) used as the reference for the bin and baseplate generators; no code is copied |
| [three.js](https://github.com/mrdoob/three.js) | 0.187.0 | MIT | 3D viewport |

The OpenCascade WebAssembly build is used as published on npm, with no changes. Its source and license are available from the package and from https://dev.opencascade.org/. You may replace it with your own build of the same library.
