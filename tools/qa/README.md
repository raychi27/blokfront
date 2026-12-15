# QA-testscripts

Hulpmiddelen voor de agents (vooral de QA-agent). Ze zijn **geen onderdeel van de game** en veranderen niets aan de game:
- ze starten zelf een kleine webserver voor deze map;
- ze openen de game headless in Chromium;
- ze gebruiken de testhaak `window.__bf`.

Screenshots komen standaard in de tijdelijke map van het systeem (`/tmp/blokfront-qa`), niet in de repo.

**Nodig:** Node.js en Playwright met Chromium. In de cloudomgeving van Claude Code is dat al geïnstalleerd. Lokaal installeer je het met `npm i -D playwright && npx playwright install chromium`.

| Script | Wat het doet | Duur |
|---|---|---|
| `node tools/qa/rooktest.cjs` | Speelt alle 6 maps met TDM en elke andere modus één keer. Meldt paginafouten, onbereikbare plekken voor bots, spawns naast het navigatienet, actoren die door de vloer vallen of `NaN`-posities krijgen, en bots die lang stilstaan. | ± 1 min |
| `node tools/qa/rooktest.cjs --alles` | Elke map met elke modus (36 runs). | ± 6 min |
| `node tools/qa/rooktest.cjs --maps medina --modes snd --sec 60 --shots` | Gerichte test, met screenshot. | kort |
| `node tools/qa/wapenstats.cjs` | Wapentabel met STK en TTK op 5–80 m, plus personages en killstreaks, rechtstreeks uit de code. `--json` geeft de ruwe data. | ± 10 s |

**Opties voor `rooktest.cjs`:**
- `--sec N`: speeltijd per run (standaard 20 s);
- `--sterfelijk`: de speler kan doodgaan (standaard onsterfelijk);
- `--uit <map>`: map voor de screenshots.

De exitcode is 1 als er problemen zijn gevonden.

## Zelf iets testen

`lib.cjs` heeft de functie `open()`. Die geeft `{ page, errors, ev, shot, close }` terug. Een voorbeeld:

```js
const { open } = require('./lib.cjs');
(async () => {
  const app = await open();
  await app.ev(() => { const B = window.__bf, G = B.G; G.settings.map = 'kantoor'; G.settings.mode = 'tdm'; B.actions.play(); });
  const r = await app.ev(() => { const B = window.__bf, G = B.G; B.sim(90); return { hp: G.player.hp, pos: G.player.pos.toArray() }; });
  console.log(r, app.errors);
  await app.close();
})();
```

**Handig om te weten:**
- `__bf.sim(n)` laat `n` stappen van 1/30 s lopen; dat is sneller dan echte tijd.
- `G.hold = true` bevriest het spel.
- Met `__bf.I` zet je invoer (bijvoorbeeld `fire`, `ads`, `move`, `lookX`).
- Losse testscripts zet je in de tijdelijke map (`/tmp`), niet in de repo. Een script dat blijvend nuttig is, stel je voor aan de maker.
