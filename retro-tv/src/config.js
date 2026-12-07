// Loads config.json and works out where FFmpeg / FFprobe live.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');

function findBinary(packageName, pick, fallback) {
  try {
    const p = pick(require(packageName));
    if (p && fs.existsSync(p)) return p;
  } catch (_) { /* package not installed: use the system one */ }
  return fallback;
}

function loadConfig() {
  const file = process.env.RETRO_TV_CONFIG || path.join(ROOT, 'config.json');
  const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));

  cfg.port = cfg.port || 8080;
  cfg.video = Object.assign({ height: 720, quality: 23 }, cfg.video);
  cfg.ffmpegPath = cfg.ffmpegPath ||
    findBinary('ffmpeg-static', (m) => m, 'ffmpeg');
  cfg.ffprobePath = cfg.ffprobePath ||
    findBinary('ffprobe-static', (m) => m.path, 'ffprobe');

  if (!Array.isArray(cfg.channels) || cfg.channels.length === 0) {
    throw new Error('config.json needs at least one channel');
  }
  for (const ch of cfg.channels) {
    if (!ch.id || !ch.folder) throw new Error('Each channel needs an "id" and a "folder"');
    ch.name = ch.name || ch.id;
    ch.order = ch.order === 'in-order' ? 'in-order' : 'shuffle';
  }
  return cfg;
}

module.exports = { loadConfig, ROOT, DATA_DIR };
