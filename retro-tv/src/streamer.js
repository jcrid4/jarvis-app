// Phase 3: play a channel's schedule as one continuous live HLS stream.
// FFmpeg converts one episode at a time (starting part-way in if needed);
// this file stitches the pieces into a single rolling live playlist.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const SEGMENT_SECONDS = 4;
const WINDOW = 6;        // segments listed in the live playlist (~24s)
const KEEP_FILES = 20;   // older segment files are deleted

class ChannelStreamer {
  constructor(channel, schedule, cfg, outDir) {
    this.channel = channel;
    this.schedule = schedule;
    this.cfg = cfg;
    this.dir = outDir;
    this.segments = [];      // { seq, uri, duration, disc }
    this.nextSeq = 0;
    this.discCount = 0;      // discontinuities that have scrolled out of the window
    this.part = 0;
    this.proc = null;
    this.stopped = false;
    this.waiters = [];
    this.failures = 0;
  }

  start() {
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
    this.playNext(null);
  }

  stop() {
    this.stopped = true;
    if (this.proc) this.proc.kill('SIGKILL');
  }

  // Decide what to play: whatever the clock says is on now. If the current
  // episode is about to end (or just failed), move on to the following one.
  pick(skipIndex) {
    const now = Date.now();
    let cur = this.schedule.at(now);
    const remaining = cur.item.duration - cur.offset;
    if (remaining < 3 || cur.index === skipIndex) {
      cur = this.schedule.at(cur.startsAt + cur.item.duration * 1000 + 1);
      cur.offset = Math.max(0, cur.offset);
      if (cur.offset < 1) cur.offset = 0;
    }
    return cur;
  }

  playNext(skipIndex) {
    if (this.stopped) return;
    const cur = this.pick(skipIndex);
    const { item } = cur;
    const offset = Math.max(0, cur.offset);
    const part = ++this.part;
    const prefix = `p${part}`;
    const partList = path.join(this.dir, `${prefix}.m3u8`);
    const h = this.cfg.video.height;
    const w = Math.round((h * 16) / 9 / 2) * 2;

    const label = `${item.show}${item.season != null ? ` S${item.season}E${item.episode}` : ''}`;
    console.log(`[${this.channel.name}] Now playing: ${label} (from ${Math.round(offset)}s)`);

    const args = [
      '-hide_banner', '-loglevel', 'error', '-nostdin',
      '-re',
      ...(offset > 0 ? ['-ss', offset.toFixed(2)] : []),
      '-i', item.file,
      '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn',
      // Same picture size for every show (4:3 shows get black bars), so the TV never has to re-adjust.
      '-vf', `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'high', '-level', '4.0',
      '-crf', String(this.cfg.video.quality), '-maxrate', '5M', '-bufsize', '10M',
      '-force_key_frames', `expr:gte(t,n_forced*${SEGMENT_SECONDS})`, '-sc_threshold', '0',
      '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-ar', '48000',
      '-f', 'hls', '-hls_time', String(SEGMENT_SECONDS), '-hls_list_size', '0',
      '-hls_segment_type', 'mpegts',
      '-hls_segment_filename', path.join(this.dir, `${prefix}_%05d.ts`),
      partList,
    ];

    const started = Date.now();
    let firstOfPart = true;
    const seen = new Set();
    const collect = () => {
      let text;
      try { text = fs.readFileSync(partList, 'utf8'); } catch (_) { return; }
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const m = lines[i].match(/^#EXTINF:([\d.]+)/);
        if (!m) continue;
        const uri = (lines[i + 1] || '').trim();
        if (!uri || seen.has(uri)) continue;
        seen.add(uri);
        this.addSegment({ uri, duration: parseFloat(m[1]), disc: firstOfPart && this.nextSeq > 0 });
        firstOfPart = false;
      }
    };
    const poll = setInterval(collect, 500);

    const proc = spawn(this.cfg.ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    this.proc = proc;
    let errText = '';
    proc.stderr.on('data', (d) => { errText += d; if (errText.length > 4000) errText = errText.slice(-4000); });
    proc.on('error', (err) => console.error(`[${this.channel.name}] Could not start FFmpeg: ${err.message}`));
    proc.on('close', (code) => {
      clearInterval(poll);
      collect();
      fs.rm(partList, { force: true }, () => {});
      this.proc = null;
      if (this.stopped) return;
      const ranFor = (Date.now() - started) / 1000;
      if (code !== 0 && ranFor < 10) {
        this.failures++;
        console.error(`[${this.channel.name}] Couldn't play ${item.file}: ${errText.trim() || `exit code ${code}`}`);
        // Skip a broken file; back off if everything is failing.
        const wait = this.failures > 5 ? 10000 : 250;
        setTimeout(() => this.playNext(cur.index), wait);
        return;
      }
      this.failures = 0;
      this.playNext(null);
    });
  }

  addSegment(seg) {
    seg.seq = this.nextSeq++;
    this.segments.push(seg);
    while (this.segments.length > WINDOW) {
      const old = this.segments.shift();
      if (old.disc) this.discCount++;
      this.retired = this.retired || [];
      this.retired.push(old.uri);
    }
    while (this.retired && this.retired.length > KEEP_FILES) {
      fs.rm(path.join(this.dir, this.retired.shift()), { force: true }, () => {});
    }
    if (this.segments.length >= 3) {
      const waiters = this.waiters;
      this.waiters = [];
      waiters.forEach((fn) => fn());
    }
  }

  ready() { return this.segments.length >= 3; }

  // Wait (up to `ms`) until there's enough video to start watching.
  whenReady(ms) {
    if (this.ready()) return Promise.resolve(true);
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(false), ms);
      this.waiters.push(() => { clearTimeout(t); resolve(true); });
    });
  }

  playlist() {
    const segs = this.segments;
    const target = Math.ceil(Math.max(SEGMENT_SECONDS, ...segs.map((s) => s.duration)));
    const out = [
      '#EXTM3U',
      '#EXT-X-VERSION:3',
      `#EXT-X-TARGETDURATION:${target}`,
      `#EXT-X-MEDIA-SEQUENCE:${segs.length ? segs[0].seq : 0}`,
      `#EXT-X-DISCONTINUITY-SEQUENCE:${this.discCount}`,
    ];
    for (const s of segs) {
      if (s.disc) out.push('#EXT-X-DISCONTINUITY');
      out.push(`#EXTINF:${s.duration.toFixed(3)},`, s.uri);
    }
    return out.join('\n') + '\n';
  }
}

module.exports = { ChannelStreamer };
