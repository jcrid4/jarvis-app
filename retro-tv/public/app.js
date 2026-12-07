// Retro TV player. Written in plain, older-style JavaScript so it also runs
// in the web browser built into older Samsung TVs.
(function () {
  var video = document.getElementById('video');
  var startPanel = document.getElementById('start');
  var tuneBtn = document.getElementById('tune');
  var startMsg = document.getElementById('start-msg');
  var banner = document.getElementById('banner');
  var statusBox = document.getElementById('status');

  var channel = null;
  var hls = null;
  var guide = null;
  var bannerTimer = null;
  var lastNowKey = null;
  var stallTimer = null;

  function $(id) { return document.getElementById(id); }

  function getJSON(url, cb) {
    var x = new XMLHttpRequest();
    x.open('GET', url);
    x.onload = function () {
      if (x.status !== 200) return cb(new Error('HTTP ' + x.status));
      try { cb(null, JSON.parse(x.responseText)); } catch (e) { cb(e); }
    };
    x.onerror = function () { cb(new Error('network')); };
    x.send();
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function clock(ms) {
    var d = new Date(ms);
    var h = d.getHours();
    var ampm = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return h + ':' + pad(d.getMinutes()) + ampm;
  }
  function epLabel(x) {
    var s = x.show;
    if (x.season != null && x.episode != null) s += '  S' + pad(x.season) + 'E' + pad(x.episode);
    if (x.title) s += '  ·  ' + x.title;
    return s;
  }

  function showStatus(text) {
    if (!text) { statusBox.className = 'hidden'; return; }
    statusBox.textContent = text;
    statusBox.className = '';
  }

  // ---- guide / banner ----
  function refreshGuide(cb) {
    getJSON('/api/channels/' + channel.id + '/guide?count=3', function (err, g) {
      if (!err) guide = g;
      if (cb) cb();
    });
  }

  function drawBanner() {
    if (!guide || !guide.lineup.length) return;
    // Keep using the guide we have, but move along if the clock has passed an episode.
    var now = Date.now();
    var list = guide.lineup;
    var i = 0;
    while (i < list.length - 1 && list[i].endsAt <= now) i++;
    var cur = list[i];
    var next = list[i + 1];
    $('b-channel').textContent = (channel.number ? channel.number + '  ' : '') + channel.name.toUpperCase();
    $('b-clock').textContent = clock(now);
    $('b-now').textContent = epLabel(cur);
    $('b-next').textContent = next ? clock(next.startsAt) + '  ' + epLabel(next) : '';
    var pct = Math.max(0, Math.min(100, (now - cur.startsAt) / (cur.endsAt - cur.startsAt) * 100));
    $('b-bar').style.width = pct + '%';
  }

  function showBanner(seconds) {
    drawBanner();
    banner.className = '';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { banner.className = 'hidden'; }, (seconds || 7) * 1000);
  }

  // Every 15s: refresh the guide and pop the banner up when a new episode starts.
  function watchGuide() {
    setInterval(function () {
      refreshGuide(function () {
        if (!guide || !guide.lineup.length) return;
        var cur = guide.lineup[0];
        var key = cur.show + cur.season + cur.episode + cur.startsAt;
        if (lastNowKey && key !== lastNowKey) showBanner(8);
        lastNowKey = key;
        if (banner.className !== 'hidden') drawBanner();
      });
    }, 15000);
  }

  // ---- video ----
  function streamUrl() { return '/live/' + channel.id + '/index.m3u8'; }

  function play() {
    var url = streamUrl();
    if (window.Hls && Hls.isSupported()) {
      if (hls) hls.destroy();
      hls = new Hls({
        liveSyncDurationCount: 3,
        liveMaxLatencyDurationCount: 6,
        manifestLoadingMaxRetry: 10,
        levelLoadingMaxRetry: 10,
        fragLoadingMaxRetry: 10,
      });
      hls.on(Hls.Events.ERROR, function (evt, data) {
        if (!data.fatal) return;
        showStatus('Signal lost, retuning...');
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          setTimeout(play, 3000);
        }
      });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, function () { video.play(); });
    } else {
      // Many Samsung TVs play this type of stream natively.
      video.src = url;
      video.play();
    }
  }

  video.addEventListener('playing', function () { showStatus(''); clearTimeout(stallTimer); });
  video.addEventListener('waiting', function () {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(function () { showStatus('Tuning...'); }, 2000);
  });
  video.addEventListener('error', function () {
    if (hls) return;
    showStatus('Signal lost, retuning...');
    setTimeout(play, 3000);
  });

  function tuneIn() {
    if (!channel) return;
    startPanel.className = 'panel hidden';
    $('bug').textContent = channel.name.toUpperCase();
    play();
    refreshGuide(function () {
      if (guide && guide.lineup.length) {
        var c = guide.lineup[0];
        lastNowKey = c.show + c.season + c.episode + c.startsAt;
      }
      showBanner(8);
    });
    watchGuide();
  }

  // ---- remote control ----
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (startPanel.className.indexOf('hidden') === -1) {
      if (k === 13) { e.preventDefault(); tuneIn(); }
      return;
    }
    // OK / Enter, Info, up / down: show what's on.
    if (k === 13 || k === 457 || k === 38 || k === 40 || k === 73) {
      e.preventDefault();
      showBanner(7);
    }
  });
  tuneBtn.addEventListener('click', tuneIn);

  // ---- start up ----
  getJSON('/api/channels', function (err, list) {
    if (err || !list || !list.length) {
      startMsg.textContent = 'Can\'t reach the Retro TV server. Is it running on your PC?';
      return;
    }
    var wanted = (location.search.match(/[?&]channel=([^&]+)/) || [])[1];
    channel = list[0];
    for (var i = 0; i < list.length; i++) if (list[i].id === wanted) channel = list[i];
    $('start-channel').textContent = 'Channel ' + (channel.number || 1) + ': ' + channel.name;
    tuneBtn.focus();
  });
})();
