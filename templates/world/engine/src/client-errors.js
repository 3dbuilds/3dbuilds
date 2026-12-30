// Reports script errors to <api>/errors, where the game has a server of its own (brand.js); without one nothing is sent.
import { BRAND } from "./brand.js";
// Never send URL queries or fragments.
const extension = /(?:chrome|moz|safari(?:-web)?|ms-browser)-extension:\/\//i;
// Browsers reject the page-change animation when a tab is hidden or closed mid-way. Nothing is broken.
const harmless = /^(?:\w+: )?Transition was (?:aborted|skipped)\b/;
// A machine without a graphics card (servers, crawlers): the game tells its visitor so, there is nothing to repair.
const softwareGraphics = /^Could not create a WebGL context\b.*\b(?:llvmpipe|softpipe|SwiftShader)\b/i;
const encoder = new TextEncoder();
function cleanText(value, max) {
  return typeof value === "string" ? value.slice(0, max * 2)
    .replace(/(https?:\/\/)[^\s/@]+@/gi, "$1")
    .replace(/((?:https?:\/\/|\/)[^\s?#]*)[?#][^\s)]*/gi, "$1")
    .replace(/(bearer\s+|(?:token|secret|password|api[_-]?key)\s*[=:]\s*)[^\s,;]+/gi, "$1[redacted]")
    .slice(0, max) : "";
}

function pathOnly(value, origin, withOrigin) {
  try {
    const url = new URL(value, origin);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    return (withOrigin ? url.origin + url.pathname : url.pathname).slice(0, 512);
  } catch { return ""; }
}

export function cleanReport(input, origin) {
  if (typeof input.message !== "string" || (typeof input.source === "string" && extension.test(input.source)) ||
      (typeof input.stack === "string" && extension.test(input.stack))) return null;
  const message = cleanText(input.message, 500).trim();
  if (!message || harmless.test(message) || softwareGraphics.test(message)) return null;
  const bytes = encoder.encode(cleanText(input.stack, 2048));
  let end = 2048;
  while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
  return { message, source: input.source ? pathOnly(input.source, origin, true) : "",
    line: Number.isSafeInteger(input.line) && input.line > 0 ? input.line : null,
    stack: new TextDecoder().decode(bytes.subarray(0, end)), path: pathOnly(input.path || "/", origin, false),
    userAgent: cleanText(input.userAgent, 300) };
}

let sent = 0;
export function reportClientError(error, source, line) {
  if (sent >= 5 || !BRAND.api) return;
  // Rejections lack ErrorEvent.filename. Read the first browser stack frame when available.
  const frame = typeof error?.stack === "string" && error.stack.match(/(https?:\/\/[^\s)]+?):(\d+):\d+(?:\)|\s|$)/);
  const report = cleanReport({ message: typeof error === "string" ? error : error?.message || "Unexpected browser error",
    stack: error?.stack, source: source || frame?.[1], line: line || Number(frame?.[2]),
    path: location.pathname, userAgent: navigator.userAgent }, location.origin);
  if (!report) return;
  sent++;
  fetch(`${BRAND.api}/errors`, { method: "POST", credentials: "omit", keepalive: true,
    headers: { "content-type": "application/json" }, body: JSON.stringify(report) }).catch(() => {});
}

if (typeof window !== "undefined") {
  window.addEventListener("error", event => reportClientError(event.error || event.message, event.filename, event.lineno));
  window.addEventListener("unhandledrejection", event => reportClientError(event.reason || "Unhandled promise rejection"));
}
