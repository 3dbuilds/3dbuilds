// How many dots are drawn for each dot of the page. A sharp screen has four times the dots of a plain one, and a big window many more: the cost of a picture goes with
// their number, not with the kind of screen, so the number has a limit as well. Settled before the first picture: a change on the way shows as a flicker.
//   FINE: up to here a sharp screen gets more than one dot per dot of the page. PLAIN: up to here every dot of the page has its own; a window larger than that gets fewer
const MOST = { high: 2, mid: 1.5, low: 1.1 };
const FINE = { high: 1.5e6, mid: 1.5e6, low: 1.2e6 };
const PLAIN = 2.1e6;
const LEAST = 0.75;
/** As sharp as this level ever gets: for pictures the player takes */
export const finest = (tier, screen = 1) => Math.min(screen || 1, MOST[tier] ?? 2);
export function sharpness(tier, width, height, screen = 1) {
  const page = Math.max(1, width * height); const own = finest(tier, screen);
  return Math.min(own, Math.max(LEAST, Math.min(1, Math.sqrt(PLAIN / page)), Math.sqrt((FINE[tier] ?? FINE.high) / page)));
}
