// Rooktest: laadt maps en spelmodi, laat de wedstrijd een tijdje vanzelf lopen (bots vechten)
// en meldt fouten. Verandert niets aan de game. Screenshots komen buiten de repo terecht.
//
//   node tools/qa/rooktest.cjs                       standaardronde (alle maps met TDM + elke modus één keer)
//   node tools/qa/rooktest.cjs --alles               elke map met elke modus (duurt lang)
//   node tools/qa/rooktest.cjs --maps medina --modes snd,hardpoint --sec 60 --shots
//   opties: --sec N (speeltijd per run, standaard 20)  --sterfelijk (speler kan doodgaan)  --uit <map> (screenshots)
//
// Uitvoer: per run een regel met resultaat, daarna een JSON-samenvatting. Exitcode 1 als er fouten zijn.
const { open, args, list } = require('./lib.cjs');

const MAPS = ['nexus', 'haven', 'kantoor', 'sneeuw', 'medina', 'station'];
const MODES = ['tdm', 'gg', 'hardpoint', 'snd', 'wapenkoers', 'penningjacht'];

(async () => {
  const A = args(), sec = +A.sec || 20, maps = list(A.maps) || MAPS, modes = list(A.modes);
  let runs = [];
  if (A.alles) for (const mo of MODES) for (const ma of maps) runs.push([mo, ma]);
  else if (modes) for (const mo of modes) for (const ma of maps) runs.push([mo, ma]);
  else { for (const ma of maps) runs.push(['tdm', ma]); MODES.slice(1).forEach((mo, i) => runs.push([mo, maps[(i + 1) % maps.length]])); }

  const app = await open({ outDir: typeof A.uit === 'string' ? A.uit : undefined });
  const navDone = new Set(), report = [];
  for (const [mode, map] of runs) {
    const errStart = app.errors.length;
    const r = { mode, map, problemen: [], info: [] };
    try {
      await app.ev(([mode, map, mortal]) => { const B = window.__bf, G = B.G; G.settings.map = map; G.settings.mode = mode; B.actions.play(); if (!mortal) G.player.hp = 1e9; }, [mode, map, !!A.sterfelijk]);
      // navigatiecontrole (één keer per map)
      if (!navDone.has(map)) {
        navDone.add(map);
        const nav = await app.ev(() => {
          const B = window.__bf, G = B.G, W = G.world, V = B.THREE.Vector3, bad = [];
          for (const h of W.hotspots) for (const f of [W.base[0], W.base[1]]) if (!W.path(f, h)) bad.push(`hotspot ${h.x.toFixed(1)},${h.y.toFixed(1)},${h.z.toFixed(1)} onbereikbaar`);
          for (const z of W.points.hp || []) if (!W.path(W.base[0], new V(z[0], z[2], z[1]))) bad.push('hardpoint-zone ' + z.join(',') + ' onbereikbaar');
          for (const [n, s] of Object.entries(W.points.sites || {})) { const v = new V(s[0], s[2], s[1]); if (!W.path(W.base[0], v) || !W.path(W.base[1], v)) bad.push('bomplek ' + n + ' onbereikbaar'); }
          for (const t of [0, 1, 'mid']) for (const s of W.spawns[t] || []) { const n = W.nearestNode(new V(s.x, s.y, s.z)); if (!n || Math.hypot(n.x - s.x, n.z - s.z) > 1.2 || Math.abs(n.y - s.y) > 0.5) bad.push(`spawn ${t} ${s.x},${s.z} ligt niet op het navigatienet`); }
          for (const f of W.linkFails || []) bad.push('ladder/zipline niet gekoppeld: ' + JSON.stringify(f));
          return { bad: [...new Set(bad)], nodes: W.nav.length, boxes: W.boxes.length };
        });
        r.problemen.push(...nav.bad); r.info.push(`navigatie: ${nav.nodes} punten, ${nav.boxes} dozen`);
      }
      // laten lopen in stukjes van 5 s, en tussendoor de toestand bekijken
      const hist = new Map(); let st = 'play', last;
      for (let t = 0; t < sec && st === 'play'; t += 5) {
        last = await app.ev(mortal => {
          const B = window.__bf, G = B.G; B.sim(150); if (!mortal && G.player.alive) G.player.hp = Math.max(G.player.hp, 1e9);
          const actors = [G.player, ...G.bots].map(a => ({ n: a === G.player ? 'speler' : a.name || '?', x: a.pos.x, y: a.pos.y, z: a.pos.z, alive: a.alive, d: a.deaths, m: a.mode || '', st: a.st ? a.st.key : '' }));
          return { st: G.state, score: G.match && G.match.score, kills: G.actors.reduce((s, a) => s + (a.kills || 0), 0), actors };
        }, !!A.sterfelijk);
        st = last.st;
        for (const a of last.actors) {
          if (![a.x, a.y, a.z].every(Number.isFinite)) r.problemen.push(`${a.n}: positie is geen getal (NaN)`);
          else if (a.y < -25) r.problemen.push(`${a.n}: door de vloer gevallen (y=${a.y.toFixed(1)}) bij ${a.x.toFixed(1)},${a.z.toFixed(1)}`);
          const h = hist.get(a.n) || []; h.push(a); hist.set(a.n, h.slice(-4));
        }
      }
      // bots die 15 s levend op dezelfde plek staan (kan bewust zijn bij verdedigers: controleren)
      for (const [n, h] of hist) {
        if (n === 'speler' || h.length < 4 || !h.every(s => s.alive && s.d === h[0].d) || h.some(s => s.m === 'hold')) continue; // 'hold' = bewust een plek vasthouden
        const moved = Math.max(...h.map(s => Math.hypot(s.x - h[0].x, s.z - h[0].z)));
        if (moved < 0.75) r.info.push(`mogelijk vast: ${n} (${h[0].st}, ${h[3].m}) op ${h[0].x.toFixed(1)},${h[0].y.toFixed(1)},${h[0].z.toFixed(1)}`);
      }
      r.info.push(`na ${sec} s: toestand ${st}, kills ${last && last.kills}, score ${JSON.stringify(last && last.score)}`);
      if (A.shots) r.screenshot = await app.shot(`rook_${mode}_${map}`);
    } catch (e) { r.problemen.push('script-fout: ' + e.message.split('\n')[0]); }
    r.problemen.push(...app.errors.slice(errStart));
    await app.ev(() => { const B = window.__bf; if (B.G.state !== 'menu') B.actions.quit(); }).catch(() => {});
    report.push(r);
    console.log(`${r.problemen.length ? 'FOUT' : 'OK  '} ${mode.padEnd(12)} ${map.padEnd(8)} ${r.problemen.length} problemen · ${r.info.join(' · ')}`);
    for (const p of r.problemen) console.log('       - ' + p);
  }
  await app.close();
  const nFout = report.reduce((s, r) => s + r.problemen.length, 0);
  console.log('\nSAMENVATTING ' + JSON.stringify({ runs: report.length, problemen: nFout, screenshots: app.outDir }));
  process.exit(nFout ? 1 : 0);
})();
