// Phase 2: turn a list of episodes into a never-ending lineup, and answer
// "what's on right now, and how far in?". The lineup is worked out from the
// clock, so it stays the same if the PC restarts.
const EPOCH = Date.UTC(2026, 0, 1); // the day the lineup "started"

function seededRandom(seedText) {
  let h = 2166136261;
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return function () {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rand) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Shuffle, then nudge things so the same show rarely plays twice in a row.
function shuffleSpread(episodes, rand) {
  const a = shuffle(episodes, rand);
  for (let i = 1; i < a.length; i++) {
    if (a[i].show !== a[i - 1].show) continue;
    for (let j = i + 1; j < a.length; j++) {
      if (a[j].show !== a[i - 1].show && (j + 1 >= a.length || a[j + 1].show !== a[i].show)) {
        [a[i], a[j]] = [a[j], a[i]];
        break;
      }
    }
  }
  return a;
}

// Take turns between shows, each show in episode order.
function rotateShows(episodes) {
  const byShow = new Map();
  for (const e of episodes) {
    if (!byShow.has(e.show)) byShow.set(e.show, []);
    byShow.get(e.show).push(e);
  }
  const lists = [...byShow.values()];
  const out = [];
  const longest = Math.max(...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) {
    for (const l of lists) if (i < l.length) out.push(l[i]);
  }
  return out;
}

class Schedule {
  constructor(channel, episodes) {
    if (!episodes.length) throw new Error(`No episodes found for "${channel.name}"`);
    const rand = seededRandom(channel.id);
    this.items = channel.order === 'in-order' ? rotateShows(episodes) : shuffleSpread(episodes, rand);
    this.starts = [];
    let t = 0;
    for (const it of this.items) { this.starts.push(t); t += it.duration * 1000; }
    this.loopMs = t;
  }

  // Which item is on at time `when` (ms), and how many seconds into it.
  at(when) {
    const loop = Math.floor((when - EPOCH) / this.loopMs);
    const pos = ((when - EPOCH) % this.loopMs + this.loopMs) % this.loopMs;
    let lo = 0;
    let hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.starts[mid] <= pos) lo = mid; else hi = mid - 1;
    }
    const startsAt = EPOCH + loop * this.loopMs + this.starts[lo];
    return { index: lo, item: this.items[lo], startsAt, offset: (when - startsAt) / 1000 };
  }

  // The current item plus the next `count`, with real clock start times.
  upcoming(when, count) {
    const now = this.at(when);
    const list = [];
    let idx = now.index;
    let start = now.startsAt;
    for (let i = 0; i <= count; i++) {
      const item = this.items[idx];
      list.push({ startsAt: start, endsAt: start + item.duration * 1000, item });
      start += item.duration * 1000;
      idx = (idx + 1) % this.items.length;
    }
    return list;
  }
}

module.exports = { Schedule };
