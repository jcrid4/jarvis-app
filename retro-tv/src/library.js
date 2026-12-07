// Phase 1: find every episode in a channel's folder and measure its length.
// Results are cached in data/library-cache.json so the drive is only
// re-measured when files are added or changed.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { DATA_DIR } = require('./config');

const VIDEO_EXTS = new Set(['.mp4', '.mkv', '.avi', '.m4v', '.mov', '.wmv', '.ts', '.mpg', '.mpeg', '.webm', '.flv']);
const CACHE_FILE = path.join(DATA_DIR, 'library-cache.json');

function walk(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    console.warn(`  ! Can't read folder ${dir}: ${err.message}`);
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (VIDEO_EXTS.has(path.extname(e.name).toLowerCase())) out.push(full);
  }
  return out;
}

function probeDuration(ffprobePath, file) {
  return new Promise((resolve) => {
    execFile(ffprobePath,
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file],
      { timeout: 60000 },
      (err, stdout) => {
        const d = parseFloat(String(stdout).trim());
        resolve(err || !isFinite(d) ? null : d);
      });
  });
}

// "Show Name/Season 1/S01E02 - Title.mkv" -> { show, season, episode, title }
function describe(channelFolder, file) {
  const rel = path.relative(channelFolder, file);
  const parts = rel.split(path.sep);
  const show = parts.length > 1 ? parts[0] : 'Unknown show';
  const base = path.basename(file, path.extname(file));
  let season = null;
  let episode = null;
  let m = base.match(/s(\d{1,2})\s*e(\d{1,3})/i) || base.match(/(\d{1,2})x(\d{1,3})/i);
  if (m) {
    season = parseInt(m[1], 10);
    episode = parseInt(m[2], 10);
  } else {
    const sm = rel.match(/season\s*(\d+)/i);
    const em = base.match(/(?:ep(?:isode)?\s*)?(\d{1,3})/i);
    if (sm) season = parseInt(sm[1], 10);
    if (em) episode = parseInt(em[1], 10);
  }
  // Tidy title: drop show name, SxxEyy tag and separators.
  let title = base
    .replace(/[._]/g, ' ')
    .replace(/s\d{1,2}\s*e\d{1,3}/i, '')
    .replace(/\b\d{1,2}x\d{1,3}\b/i, '')
    .replace(new RegExp(show.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '')
    .replace(/^[\s\-–]+|[\s\-–]+$/g, '')
    .replace(/\s{2,}/g, ' ');
  return { show, season, episode, title };
}

function loadCache() {
  try { return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch (_) { return {}; }
}

function saveCache(cache) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
}

async function scanChannel(channel, ffprobePath) {
  if (!fs.existsSync(channel.folder)) {
    throw new Error(`Folder for "${channel.name}" not found: ${channel.folder} (is the hard drive plugged in?)`);
  }
  const files = walk(channel.folder).sort();
  const cache = loadCache();
  const episodes = [];
  let measured = 0;
  let failed = 0;

  // Measure a few files at once to speed up the first scan.
  const queue = files.slice();
  async function worker() {
    while (queue.length) {
      const file = queue.shift();
      const st = fs.statSync(file);
      const key = file;
      let entry = cache[key];
      if (!entry || entry.size !== st.size || entry.mtime !== st.mtimeMs) {
        const duration = await probeDuration(ffprobePath, file);
        entry = { size: st.size, mtime: st.mtimeMs, duration };
        cache[key] = entry;
        measured++;
        if (measured % 25 === 0) console.log(`  ...measured ${measured} new files`);
      }
      if (!entry.duration || entry.duration < 5) { failed++; continue; }
      episodes.push(Object.assign({ file, duration: entry.duration }, describe(channel.folder, file)));
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  saveCache(cache);

  episodes.sort((a, b) =>
    a.show.localeCompare(b.show) ||
    (a.season ?? 0) - (b.season ?? 0) ||
    (a.episode ?? 0) - (b.episode ?? 0) ||
    a.file.localeCompare(b.file));

  const shows = [...new Set(episodes.map((e) => e.show))];
  console.log(`  ${channel.name}: ${episodes.length} episodes from ${shows.length} shows` +
    (measured ? ` (${measured} newly measured)` : '') +
    (failed ? `, ${failed} files skipped (unreadable)` : ''));
  for (const s of shows) {
    console.log(`    - ${s}: ${episodes.filter((e) => e.show === s).length}`);
  }
  return episodes;
}

module.exports = { scanChannel, describe };
