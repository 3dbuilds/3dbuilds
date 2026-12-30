// A helper beside the page (a worker with a graphics device of its own): makes one of the chip's programs and throws it away. What stays is the system's own store of finished programs:
// asked for the same one, the page then has it in a few milliseconds. See helpers.js
let device = null;
onmessage = async ({ data: { id, up, job, bye } }) => {
  if (bye) { device?.destroy(); close(); return; }
  try {
    if (up) {
      const a = await navigator.gpu.requestAdapter(up.adapter); device = await a.requestDevice({ requiredFeatures: up.features.filter((f) => a.features.has(f)) });
      device.lost.then(() => { postMessage({ lost: true }); });
    } else {
      const layout = device.createPipelineLayout({ bindGroupLayouts: job.layout.map((entries) => device.createBindGroupLayout({ entries })) });
      const stage = ({ code, ...rest }) => ({ ...rest, module: device.createShaderModule({ code }) });
      await device.createRenderPipelineAsync({ ...job.rest, layout, vertex: stage(job.vertex), fragment: job.fragment && stage(job.fragment) });
    }
    postMessage({ id, ok: true });
  } catch (err) { postMessage({ id, ok: false, why: String(err?.message || err) }); }
};
