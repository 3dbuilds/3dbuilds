// Every word the race shows, in one place. {name}, {n} and the like are filled in. A game may put its own in race.words; the other languages are in words/.
export const WORDS = {
  title: 'Race with friends', open: 'Open a room', or: 'or', code: 'Room code', join: 'Join', leave: 'Leave the race', close: 'Play alone',
  room: 'Room', copy: 'Copy link', share: 'Send link', copied: 'Link copied', invite: 'Send this link or the code to your friends. Up to 8 can race.', name: 'Your name', another: 'Another name', ghost: 'Race against your best time, {time}', ghostName: 'Your best', best: 'Your best time so far!', you: 'you', host: 'host',
  loading: 'loading', ready: 'ready', away: 'away', start: 'Start', anyway: 'Start without waiting', alone: 'Start alone', waitHost: 'Waiting for {name} to start', waitLoad: 'Getting ready…',
  go: 'Go!', gate: 'Gate {n} of {all}', missed: 'You missed gate {n}. Go back through it, or finish without a time.', done: 'Finished: {time}', noTime: 'Finished without a time', others: 'The others are still racing', giveUp: 'Give up', giveUpSure: 'Really give up?',
  results: 'Results', again: 'Race again', waitAgain: 'Waiting for {name} to open the next race', out: 'did not finish', racing: 'This race has started. You will join the next one.', goesOn: 'The race goes on',
  lost: 'Connection lost. Coming back… The clock keeps running.', back: 'You are back.', hidden: 'The race went on while this page was hidden.',
  refused: { gates: 'You missed a gate, so there is no time.', fast: 'That was faster than possible, so it does not count.' },
  no: { none: 'There is no room with this code. Check it, or open a new one.', full: 'This room is full. Up to 8 can race.', wait: 'Too many tries. Wait a minute, then try again.', version: 'This page is out of date. Please reload it.', over: 'This room is closed.', closed: 'Racing with friends is closed right now. You can still ride alone.', today: 'No more rooms can be opened today. Rooms that are already open keep working. Try again tomorrow.', elsewhere: 'You opened this room in another window.', offline: 'We cannot reach the race. Check your connection.' },
};
/** What is filled in keeps its own direction, so that an Arabic sentence with a Latin name in it, or the other way round, stays in order */
export const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (all, k) => (v[k] === undefined ? all : typeof v[k] === 'number' ? v[k] : `\u2068${v[k]}\u2069`));
/** English, over it a language, over it the game's own words */
export const inWords = (...tables) => tables.reduce((W, t) => ({ ...W, ...t, refused: { ...W.refused, ...t?.refused }, no: { ...W.no, ...t?.no } }), WORDS);
/** 83.456 → 1:23.46; the room rounds to hundredths, too */
export const clock = (s) => { const h = Math.round(s * 100); const m = Math.floor(h / 6000); return `${m}:${String(Math.floor(h / 100) % 60).padStart(2, '0')}.${String(h % 100).padStart(2, '0')}`; };
/** Everybody in the order to be shown: those who have arrived by place, those on the way by how far they are, those who gave up last */
export const order = (players, runs = {}) => [...players].filter((p) => p.racing).sort((a, b) => (a.time === null) - (b.time === null) || (a.time ?? 0) - (b.time ?? 0) || a.out - b.out || (runs[b.seat] ?? 0) - (runs[a.seat] ?? 0) || a.seat - b.seat);
/** The page round the game says where friends should go. Pure, so that it can be tested: null if the message is none of ours */
export function linkFrom({ origin, data }, pages = []) { if (!pages.includes(origin) || data?.source !== 'race-page' || data.type !== 'link' || typeof data.url !== 'string' || data.url.length > 300) return null; try { const u = new URL(data.url); return u.origin === origin ? u.href : null; } catch { return null; } }
