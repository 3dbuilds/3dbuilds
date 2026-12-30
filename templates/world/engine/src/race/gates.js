// Passing the gates of a race by the metres along the way. The same for one who rides alone and for a room. No imports, tested in Node.
//   const race = { start: 0, gates: [310, 640, 980], finish: 1380 }      metres from the beginning of the way, each further on than the one before; gates may be empty
//   const g = createGates(race); g.step(run, seconds, v) on every frame → what happened: [{ gate: 0, time }, …, { finish: true, time }], time in seconds since start()
// Two clocks, whose times must never be compared or kept together (KINDS): in a room it runs from the end of the countdown, g.start(seconds); alone from the moment the rider passes race.start,
// g.wait(): then step() also answers { start: true }.
// A gate counts once, forwards only, and only the next one: whoever leaves one out has not finished, however far on he is, until he has gone back and through it.
// Crossing the finish with a gate left out is told as { over: true, missed: 1 }: he has arrived, without a time. Whether the game ends there is the game's affair, nothing here holds it up.
// beside: true while the racer is outside the posts, if the game knows it: a gate passed so does not count (the finish does, or one would never arrive).
// v, metres a second, may be left out. Being put back on the way after a fall takes nothing away. A way that is cut short has to give its metres in proportion between where it leaves and where it joins again.
/** what a time was measured from; a best time or a ghost is kept with it and set only against the same */
export const KINDS = { room: 'countdown', alone: 'gate' };
export function raceFaults({ start = 0, gates = [], finish } = {}) {
  const out = []; const all = [start, ...(Array.isArray(gates) ? gates : [NaN]), finish]; if (!all.every(Number.isFinite)) return ['race: start, gates and finish have to be metres along the way']; all.forEach((m, i) => { if (i && m < all[i - 1] + 5) out.push(`race: ${i === all.length - 1 ? 'finish' : `gates.${i - 1}`} at ${m} metres has to be at least 5 further on than ${all[i - 1]}`); }); return out;
}
export function createGates(race) {
  const faults = raceFaults(race); if (faults.length) throw new Error(faults[0]); const { start = 0, gates = [], finish } = race; const line = [...gates, finish]; let next = 0; let was = null; let began = null; let at = null; let times = []; let waits = false;
  return {
    /** the clock runs from here: seconds of any clock, the same that step() gets */
    start(seconds) { waits = false; began = seconds; next = 0; was = null; at = null; times = []; },
    /** the clock begins when the start is passed, forwards; again and again until it has been */
    wait() { waits = true; began = null; next = 0; was = null; at = null; times = []; },
    step(run, seconds, v = 0, beside = false) {
      const out = []; if (waits && was !== null && Number.isFinite(run) && seconds > at && run > was && was < start && run >= start && run - was <= Math.abs(v) * (seconds - at) * 3 + 6) { waits = false; began = at + ((seconds - at) * (start - was)) / (run - was); out.push({ start: true }); } if (began === null || !Number.isFinite(run) || next >= line.length) { was = run; at = seconds; return out; }
      if (was !== null && seconds > at) {
        // on the way one gets no further than one rides: a leap in the metres (a bend cut across, being put somewhere) passes nothing. A short cut may count up to three times as fast
        const most = Math.abs(v) * (seconds - at) * 3 + 6; if (run > was && run - was <= most) while (next < line.length && was < line[next] && run >= line[next] && !(beside && next < line.length - 1)) {
          const time = at + ((seconds - at) * (line[next] - was)) / (run - was) - began; times.push(time); out.push(next === line.length - 1 ? { finish: true, time } : { gate: next, time }); next += 1;
        }
        if (next < line.length - 1 && run > was && run - was <= most && was < finish && run >= finish) out.push({ over: true, missed: next });
      }
      was = run; at = seconds; return out;
    },
    /** the next gate, line.length - 1 is the finish; left out: is one behind the racer that was not passed */
    get next() { return next; }, get done() { return next >= line.length; }, get missed() { return was !== null && next < line.length && was > line[next] + 1 ? next : null; }, get times() { return [...times]; }, share: (run) => Math.min(1, Math.max(0, (run - start) / (finish - start))),
  };
}
