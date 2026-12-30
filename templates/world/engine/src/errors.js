import { reportClientError } from "./client-errors.js";

// Caught WebGPU or WebGL initialization failures can use the same reporting budget.
export function reportGraphicsError(error) {
  reportClientError(error, location.origin + location.pathname);
}

window.addEventListener("webglcontextcreationerror", event => {
  reportGraphicsError(event.statusMessage || "WebGL context creation failed");
}, true);
