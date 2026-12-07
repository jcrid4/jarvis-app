// Starts everything: scans the shows, builds each channel's lineup, starts
// the live streams and serves the TV player page on your home network.
const os = require('os');
const path = require('path');
const express = require('express');
const { loadConfig, ROOT } = require('./config');
const { scanChannel } = require('./library');
const { Schedule } = require('./schedule');
const { ChannelStreamer } = require('./streamer');

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

function info(item) {
  return {
    show: item.show,
    season: item.season,
    episode: item.episode,
    title: item.title,
    duration: Math.round(item.duration),
  };
}

async function main() {
  const cfg = loadConfig();
  console.log('Retro TV starting...');
  console.log(`  FFmpeg: ${cfg.ffmpegPath}`);
  console.log('Scanning your shows:');

  const channels = [];
  for (const ch of cfg.channels) {
    try {
      const episodes = await scanChannel(ch, cfg.ffprobePath);
      const schedule = new Schedule(ch, episodes);
      const streamer = new ChannelStreamer(ch, schedule, cfg, path.join(os.tmpdir(), 'retro-tv', ch.id));
      channels.push({ ch, schedule, streamer });
    } catch (err) {
      console.error(`  ! Skipping "${ch.name}": ${err.message}`);
    }
  }
  if (!channels.length) {
    console.error('\nNo channels could start. Check the "folder" paths in config.json.');
    process.exit(1);
  }
  channels.forEach((c) => c.streamer.start());
  const byId = new Map(channels.map((c) => [c.ch.id, c]));

  const app = express();
  app.use(express.static(path.join(ROOT, 'public')));
  app.get('/vendor/hls.min.js', (req, res) =>
    res.sendFile(require.resolve('hls.js/dist/hls.min.js')));

  app.get('/api/channels', (req, res) => {
    res.json(channels.map(({ ch }) => ({ id: ch.id, number: ch.number, name: ch.name })));
  });

  app.get('/api/channels/:id/guide', (req, res) => {
    const c = byId.get(req.params.id);
    if (!c) return res.status(404).json({ error: 'No such channel' });
    const list = c.schedule.upcoming(Date.now(), Math.min(parseInt(req.query.count, 10) || 8, 50));
    res.json({
      channel: { id: c.ch.id, number: c.ch.number, name: c.ch.name },
      now: Date.now(),
      lineup: list.map((x) => ({ startsAt: x.startsAt, endsAt: x.endsAt, ...info(x.item) })),
    });
  });

  app.get('/live/:id/index.m3u8', async (req, res) => {
    const c = byId.get(req.params.id);
    if (!c) return res.status(404).end();
    await c.streamer.whenReady(20000);
    res.set({ 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-cache' });
    res.send(c.streamer.playlist());
  });

  app.get('/live/:id/:file', (req, res) => {
    const c = byId.get(req.params.id);
    if (!c || !/^p\d+_\d+\.ts$/.test(req.params.file)) return res.status(404).end();
    res.set('Content-Type', 'video/mp2t');
    res.sendFile(path.join(c.streamer.dir, req.params.file), (err) => {
      if (err && !res.headersSent) res.status(404).end();
    });
  });

  app.listen(cfg.port, '0.0.0.0', () => {
    console.log('\nRetro TV is on air!');
    console.log('On your TV (or any device on your Wi-Fi), open:');
    for (const ip of lanAddresses()) console.log(`  http://${ip}:${cfg.port}`);
    console.log(`On this PC: http://localhost:${cfg.port}`);
    console.log('\nFor VLC, use the stream link, e.g.:');
    console.log(`  http://${lanAddresses()[0] || 'localhost'}:${cfg.port}/live/${channels[0].ch.id}/index.m3u8`);
    console.log('\nLeave this window open. Press Ctrl+C to stop.');
  });

  const shutdown = () => { channels.forEach((c) => c.streamer.stop()); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
