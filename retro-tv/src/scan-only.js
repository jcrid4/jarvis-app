// "npm run scan": check your shows are found, and print today's lineup.
const { loadConfig } = require('./config');
const { scanChannel } = require('./library');
const { Schedule } = require('./schedule');

(async () => {
  const cfg = loadConfig();
  for (const ch of cfg.channels) {
    try {
      const schedule = new Schedule(ch, await scanChannel(ch, cfg.ffprobePath));
      console.log(`\n  Coming up on ${ch.name}:`);
      for (const x of schedule.upcoming(Date.now(), 10)) {
        const t = new Date(x.startsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        const ep = x.item.season != null ? ` S${x.item.season}E${x.item.episode}` : '';
        console.log(`    ${t.padStart(8)}  ${x.item.show}${ep}  ${x.item.title}`);
      }
    } catch (err) {
      console.error(`  ! ${ch.name}: ${err.message}`);
    }
  }
})();
