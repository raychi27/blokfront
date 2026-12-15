// Wapenstatistieken rechtstreeks uit de code (js/guns.js), met schoten-tot-kill en tijd-tot-kill.
// Alleen lezen en rekenen: verandert niets aan de game.
//
//   node tools/qa/wapenstats.cjs            tabel in Markdown
//   node tools/qa/wapenstats.cjs --json     ruwe gegevens als JSON
//
// Aannames: doelwit heeft 100 HP + 50 schild (schild vangt schade 1-op-1 op), elke kogel raakt,
// basiswapen zonder attachments/perks. Shotgun: alle hagelkorrels raken. TTK = (schoten - 1) × tijd tussen schoten.
const { open, args } = require('./lib.cjs');

(async () => {
  const A = args(), app = await open();
  const data = await app.ev(async () => {
    const g = await import('./js/guns.js'), u = await import('./js/util.js'), ab = await import('./js/abilities.js');
    const ptxt = await (await fetch('./js/player.js')).text();
    const sp = (ptxt.match(/const SPEED = (\{[^}]+\})/) || [])[1];
    const SPEED = sp ? Function('return ' + sp)() : null;
    const HP = 100 + u.SHIELD, DIST = [5, 15, 30, 50, 80];
    const rows = [...g.PRIMARIES, ...g.SECONDARIES].map(k => {
      const W = g.WEAPONS[k], per = d => g.damageAt(W, d) * (W.pellets || 1);
      const stk = d => (per(d) > 0 ? Math.ceil(HP / per(d)) : null);
      const ttk = d => (stk(d) ? Math.round((stk(d) - 1) * W.rate * 1000) : null);
      const headStk = W.pellets ? null : Math.ceil(HP / (W.dmg * W.head));
      return { key: k, name: W.name, klasse: W.cls, schade: W.dmg, minSchade: W.minDmg, pellets: W.pellets || 1, bereik: W.range, rpm: Math.round(60 / W.rate), magazijn: W.mag,
        herladen: W.reload, herladenLeeg: W.reloadEmpty, richttijd: W.adsTime, loopfactor: W.move, hoofd: W.head, been: W.legMult || 0.9,
        stk: Object.fromEntries(DIST.map(d => [d, stk(d)])), ttk: Object.fromEntries(DIST.map(d => [d, ttk(d)])), hoofdStk: headStk, raket: !!W.rocket };
    });
    return { HP, SPEED, rows, chars: Object.entries(ab.CHARS).map(([k, c]) => ({ key: k, name: c.name, vaardigheid: c.ab, oplaad: c.cd, ladingen: c.charges || 1, passief: c.passive })),
      streaks: ab.STREAKS.map(s => ({ key: s.key, name: s.name, kills: s.kills })) };
  });
  await app.close();
  if (app.errors.length) console.error(app.errors.join('\n'));
  if (A.json) { console.log(JSON.stringify(data, null, 1)); return; }
  const D = [5, 15, 30, 50, 80], f = v => (v == null ? '–' : v);
  console.log(`# Wapenstatistieken (doelwit ${data.HP} levenspunten incl. schild, basiswapens)\n`);
  console.log('| Wapen | Klasse | Schade (min) | Bereik m | RPM | Mag | Herladen s | Richten s | Loop× | ' + D.map(d => `STK ${d}m`).join(' | ') + ' | ' + D.map(d => `TTK ${d}m`).join(' | ') + ' | Hoofd-STK |');
  console.log('|' + '---|'.repeat(10 + D.length * 2 + 1));
  for (const r of data.rows) {
    if (r.raket) { console.log(`| ${r.name} | ${r.klasse} | explosief | – | – | ${r.magazijn} | ${r.herladen} | ${r.richttijd} | ${r.loopfactor} | ${D.map(() => '–').join(' | ')} | ${D.map(() => '–').join(' | ')} | – |`); continue; }
    const dmg = r.pellets > 1 ? `${r.schade}×${r.pellets} (${r.minSchade}×${r.pellets})` : `${r.schade} (${r.minSchade})`;
    console.log(`| ${r.name} | ${r.klasse} | ${dmg} | ${r.bereik.join('–')} | ${r.rpm} | ${r.magazijn} | ${r.herladen} | ${r.richttijd} | ${r.loopfactor} | ${D.map(d => f(r.stk[d])).join(' | ')} | ${D.map(d => f(r.ttk[d]) + (r.ttk[d] != null ? ' ms' : '')).join(' | ')} | ${f(r.hoofdStk)} |`);
  }
  if (data.SPEED) console.log(`\nBewegingssnelheden (m/s, voor loopfactor): ${Object.entries(data.SPEED).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  console.log('\n## Personages\n');
  for (const c of data.chars) console.log(`- ${c.name}: ${c.vaardigheid} (oplaadtijd ${c.oplaad} s${c.ladingen > 1 ? `, ${c.ladingen} ladingen` : ''}) · passief: ${c.passief}`);
  console.log('\n## Killstreaks\n');
  console.log(data.streaks.map(s => `${s.name} ${s.kills}`).join(' · '));
})();
