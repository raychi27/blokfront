# Blokfront: projectanalyse

> Gedeelde kennis voor de QA-, Research- en Balancing-agent.
> Stand van zaken: commit `f4fd3e1`, 15 december 2026.
> De code is altijd leidend. Klopt iets hier niet meer, dan geldt de code. Meld het verschil in je rapport.

## 1. Wat is Blokfront?

Blokfront is een snelle first-person shooter in CoD-stijl die in de browser draait. Je speelt **4 tegen 4 met AI-bots** (geen online multiplayer).

- **Hoofdplatform:** iPad met een PlayStation-controller.
- **Ook ondersteund:** toetsenbord en muis, Xbox-controller en een aanraakscherm.
- **Taal:** alle teksten in de game zijn Nederlands.
- **Waar het staat:**
  - GitHub Pages (branch `main` van `raychi27/blokfront`): https://raychi27.github.io/blokfront/
  - een kopie als Claude-artefact.
  - Publiceren doet alleen de maker (of de hoofdsessie met toestemming), nooit een agent.

## 2. Techniek

- **Geen build-stap:** losse ES-modules met een import map in `index.html`. three.js r187 staat lokaal in `lib/`.
- **Alles is procedureel opgebouwd:**
  - de wereld bestaat uit botsingsdozen (AABB) met een ruimtelijk raster;
  - de wapens zijn 3D-modellen uit afgeronde blokken;
  - geluid wordt in de code gesynthetiseerd (geen geluidsbestanden).
- **Enige externe asset:** het geanimeerde mannequin-model `assets/soldier.json` (CC0, Quaternius Universal Animation Library), aangekleed per personage.
- **Opslag:** instellingen, XP en vrijgespeelde items staan in `localStorage` (`loadSave`/`save` in `js/util.js`).
- **Testhaak:** `window.__bf` geeft toegang tot de interne staat:
  - `G`, `actions`, `I` (invoer), `THREE`, `AB` (abilities), `nav`, `focused`, `panel`, `renderer`, `scene`;
  - `__bf.sim(n, dt = 1/30)` laat de spellogica `n` stappen lopen (30 stappen = 1 s);
  - `G.hold = true` bevriest de logica.

### Bestanden

| Bestand | Regels | Inhoud |
|---|---|---|
| `index.html` | 344 | Pagina, CSS, HUD- en menu-opbouw, import map |
| `js/game.js` | 760 | Hoofdlus, wedstrijdverloop, HUD, menu's met controller-navigatie, instellingen, loadout- en gunsmith-scherm |
| `js/player.js` | 618 | Speler: bewegen (sprint, slide, liggen, klimmen, ladders, ziplines), richten, terugslag, herladen, richthulp, first-person armen |
| `js/bots.js` | 431 | AI-soldaten: 10 speelstijlen, 3 moeilijkheden, zien/horen/onthouden, dekking, uitrusting, vaardigheden, killstreaks |
| `js/guns.js` | 468 | Wapenstatistieken, attachments (8 slots, max 5 tegelijk), wapenlevels, schade-afval, 3D-wapenmodellen |
| `js/combat.js` | 100 | Kogelbanen, trefzones (hoofd/romp/been), doorschieten door hout/gips, schade, geluid voor bots |
| `js/abilities.js` | 614 | Personages en vaardigheden, tactische en dodelijke uitrusting, explosies, Beton-muren, voorraadkisten, killstreak-beloning |
| `js/streaks.js` | 379 | De 9 killstreaks (een deel bestuur je zelf) |
| `js/modes.js` | 381 | 6 spelmodi (de kopregel noemt er nog 4: verouderd commentaar) |
| `js/world.js` | 1261 | Wereld, botsingen, raytests, alle maps, navigatienet (A*) voor bots (de kopregel noemt alleen Nexus: verouderd commentaar) |
| `js/events.js` | 244 | Kaart-events (één per wedstrijd) |
| `js/range.js` | 149 | Oefenterrein met doelen, schadegetallen en tijd-tot-kill |
| `js/models.js` | 302 | Soldaatmodel, uitrusting per personage, teamkleuren, first-person armen (IK) |
| `js/progress.js` | 67 | Spelerslevel, wapenlevels, perks en vrijspelen |
| `js/input.js` | 172 | Toetsenbord/muis, controller (Gamepad API), touch, samengevoegd tot één invoerstaat |
| `js/fx.js` | 80 | Effecten: lichtsporen, mondingsvuur, inslagen, hulzen, rook |
| `js/props.js` | 64 | Brekende ramen en ontploffende vaten |
| `js/audio.js` | 128 | Gesynthetiseerde geluiden en ruimtelijk geluid |
| `js/util.js` | 65 | Gedeelde staat `G`, hulpfuncties, `SHIELD = 50`, controller-indelingen, standaardinstellingen |
| `tools/qa/` | – | Testscripts voor de agents (geen onderdeel van de game) |

## 3. Kernmechanieken

- **Levenspunten:**
  - 100 HP plus 50 schild. Het schild vangt schade 1-op-1 op en laadt niet vanzelf op.
  - HP herstelt na 4 s zonder schade (met de perk Taai na 2,5 s).
- **Trefzones:** hoofd (per wapen een eigen factor), romp ×1 en benen ×0,9 (per wapen aan te passen).
- **Schade-afval:** volle schade tot `range[0]`, daarna lineair aflopend naar `minDmg` bij `range[1]`.
- **Beweging** (m/s): lopen 4,6 · sprinten 7,0 · richten 2,7 · bukken 2,5 · liggen 1,1.
  - Per wapen geldt een loopfactor (`move`).
  - Verder zijn er: sliden, klimmen op randen, ladders en ziplines.
  - Hoogtes: staan 1,75 m · bukken 1,2 m · sliden 1,0 m · liggen 0,62 m.
- **Omgeving:** je kunt door hout en gips heen schieten (wallbang), ramen breken en vaten ontploffen.
- **Bots** zien met een gezichtsveld, horen schoten en voetstappen, onthouden posities en zoeken dekking.
  - Ze gebruiken granaten, vaardigheden en killstreaks.
  - Moeilijkheid (`DIFF`): reactietijd, richtfout, draaisnelheid en spreiding.

## 4. Wapens (basiswaarden, zonder attachments)

Gemeten met `node tools/qa/wapenstats.cjs`. Doelwit: 150 (100 HP + 50 schild). STK = schoten tot kill, TTK = tijd tot kill.

| Wapen | Klasse | Schade (min) | Bereik m | RPM | Mag | Herladen | STK 5/15/30/50 m | TTK 5 m | TTK 50 m | Hoofd-STK |
|---|---|---|---|---|---|---|---|---|---|---|
| M4 | Aanvalsgeweer | 27 (21) | 38–70 | 800 | 30 | 2,0 s | 6/6/6/7 | 375 ms | 450 ms | 4 |
| AK | Aanvalsgeweer | 33 (25) | 42–75 | 600 | 30 | 2,3 s | 5/5/5/5 | 400 ms | 400 ms | 4 |
| MP5 | Machinepistool | 23 (15) | 16–30 | 882 | 30 | 1,85 s | 7/7/10/10 | 408 ms | 612 ms | 5 |
| Vector | Machinepistool | 19 (12) | 12–24 | 1154 | 25 | 1,75 s | 8/9/13/13 | 364 ms | 624 ms | 6 |
| RPK | Lichte mitrailleur | 30 (23) | 45–80 | 698 | 75 | 4,3 s | 5/5/5/6 | 344 ms | 430 ms | 4 |
| SKS | Precisiegeweer | 76 (52) | 45–80 | 250 | 15 | 2,4 s | 2/2/2/3 | 240 ms | 480 ms | 1 |
| L96 | Sluipschutter | 155 (120) | 80–160 | 52 | 5 | 3,2 s | 1/1/1/1 | 0 ms | 0 ms | 1 |
| M870 | Shotgun | 26×9 (8×9) | 7–18 | 71 | 6 | 3,0 s | 1/2/3/3 | 0 ms | 1700 ms | – |
| Pistool | Pistool | 30 (20) | 18–35 | 545 | 15 | 1,45 s | 5/5/7/8 | 440 ms | 770 ms | 4 |
| .357 | Revolver | 62 (42) | 20–40 | 188 | 6 | 2,5 s | 3/3/3/4 | 640 ms | 960 ms | 2 |
| RPG | Raketwerper | explosief | – | – | 1 (+2) | 3,2 s | – | – | – | – |

- **Attachments:** 8 slots (vizier, monding, loop, laser, kolf, achtergreep, ondergreep, munitie), maximaal 5 tegelijk. Je speelt ze vrij met wapenlevels.
- **Perks** (3 slots): Taai, Aaseter, Explosiebestendig, Tactisch masker · Snelle handen, Lichtvoetig, Vaste hand, Streakjager · Spotter, Spook, Stille stap, Gevechtsbewustzijn.

## 5. Uitrusting, personages en killstreaks

- **Tactisch:** Flitsgranaat, Schokgranaat, Stim, Rookgranaat, Medipuls.
- **Dodelijk:** Granaat, Semtex, C4, Werpmes, Thermiet.
- **Personages:** elk met een eigen vaardigheid (D-pad ↑ of Z) die vanzelf oplaadt, plus een passieve eigenschap. Er zijn geen ultimates meer: dat was een bewuste keuze van de maker.

| Personage | Vaardigheid | Oplaadtijd | Passief |
|---|---|---|---|
| Flits | Raketsprong | 16 s | 12% sneller rennen, langer sprinten |
| Ram | Stormram (55 schade + verdoving) | 18 s | 35% sneller herladen |
| Havik | Sonarpuls (35 m, door muren) | 24 s | Geraakte vijanden gloeien 2 s op |
| Atlas | Voorraadkist | 30 s | Meer en sneller uitrusting |
| Lynx | Sprong/dash, 2 ladingen | 7 s | Echt stille voetstappen, ook voor bots |
| Beton | Betonnen muur (520 HP, 25 s) | 26 s | 50% minder explosieschade |

- **Killstreaks** (kies er 3): Scanner 3 · Mortiersalvo 4 · Autobom 4 · Napalm 5 · Wachtgeschut 5 · Bestuurbare raket 6 · Gevechtsdrone 7 · Helikopter 8 · Hemelkanon 10.
  - In Gun Game, Wapenkoers en op het oefenterrein staan killstreaks uit.
  - De instelling "Killstreaks testen" geeft bij elke kill alle gekozen streaks.

## 6. Maps en events

Alle maps zijn eigen ontwerpen. Kopieën van maps uit bestaande games zijn niet toegestaan.

| Map | Beschrijving | Event (één keer per wedstrijd) |
|---|---|---|
| Nexus | Sci-fi basis: reactorhal, tunnel, lab, radarterrein | Reactoralarm: de hal gaat op slot, de route loopt via de tunnel |
| Haven | Containerhaven met loods, kantoor en vrachtschip | De kraan zet een container neer |
| Kantoor | L-vormig kantoor, 2 verdiepingen, balkon, binnenplaats | Stroomstoring met onweer |
| Sneeuwbasis | Bevroren rivier (3 bruggen, 4 hellingen), bunker, toren, heuvel | Sneeuwstorm |
| Medina | Ommuurd stadje: steegjes, daken, plein, tunnel | De tunnel loopt onder water (15 s aftellen) |
| Station | Stationsplein, loopbrug, hal, perrons, spoor | Treinen razen door het station (waarschuwing vooraf) |
| Oefenterrein | Schietbaan, doelen op 10/25/50/75 m, wapenrek | – (geen bots) |

## 7. Spelmodi

- **Team Deathmatch:** eerste team met 40 kills.
- **Gun Game:** elke 2 kills een nieuw wapen.
- **Hardpoint:** zone vasthouden. De zone verplaatst elke minuut; eerste team met 150 punten wint.
- **Search & Destroy:** geen respawn, bom op A of B.
- **Wapenkoers:** ieder voor zich, 18 stappen. Een meskill zet je tegenstander een wapen terug.
- **Penningjacht:** penningen oprapen en inleveren bij 3 banken; eerste team met 50 wint.

## 8. Bots

| Speelstijl | Gedrag | Personage |
|---|---|---|
| Bestormer | rent recht op gevechten af | Ram |
| Kampeerder | ligt op de loer achter een muur | Beton |
| Uitkijk | houdt lange lijnen vanaf hoge plekken | Havik |
| Flankeerder | loopt om | Flits |
| Tacticus | gooit eerst granaten | Atlas |
| Hospik | blijft bij teamgenoten en geneest ze | Atlas |
| Jager | volgt elk geluid | Lynx |
| Verdediger | houdt het midden vast | Beton |
| Sluiper | piekt, schiet en verdwijnt weer | Lynx |
| Allrounder | doet van alles een beetje | Havik |

- **Moeilijkheden:** Makkelijk, Normaal, Moeilijk.
- **Navigatienet:** een raster van 1 m met A*. Muren van Beton blokkeren nodes, en kleine losse stukjes net krijgen een strafpunt.

## 9. Besturing en menu's

- Alle menu's werken met de controller (D-pad en knoppen).
- Er zijn twee controller-indelingen (Standaard en Tactisch: bukken op R3), en elke knop is opnieuw toe te wijzen.
- Touch heeft eigen knoppen; richthulp kan aan of uit.
- **Instellingen:** gevoeligheid per richtsoort, FOV, graphics, botmoeilijkheid, kaart-events, en de testopties "Alles vrijgespeeld" en "Killstreaks testen".

## 10. Visuele stijl

- **Wereld:** blokkerig en low-poly, opgebouwd uit dozen met duidelijke kleuren en materialen (beton, hout, metaal, glas).
- **Thema per map:** elke map heeft eigen lucht, licht, mist en grond (bijvoorbeeld de avondgloed bij Nexus en sneeuw bij Sneeuwbasis).
- **Wapens:** gedetailleerd, met afgeronde vormen en metalen reflecties.
- **Soldaten:** geanimeerde mannequins met uitrusting per personage, in teamkleuren blauw en oranje.
- **HUD:** donker en half-transparant met accentkleuren, in de stijl van moderne shooters.

## 11. Ontwerpfilosofie

Afgeleid uit de code en de keuzes van de maker. Bij twijfel: vraag het de maker.

1. **Snel en arcade-achtig, in CoD-stijl:**
   - korte TTK (ongeveer 0,35–0,45 s met automatische wapens dichtbij);
   - duidelijke treffers (hitmarkers, killfeed);
   - progressie met vrijspelen.
2. **Spelen tegen bots die menselijk aanvoelen:** eigen speelstijlen, reactietijd, fouten en onthouden, zonder valsspelen.
3. **Eerst voor de controller, op de iPad:** alles moet met een PlayStation-controller te bedienen zijn.
4. **Origineel:** eigen maps, personages en namen, geïnspireerd door het genre maar nooit gekopieerd.
5. **Variatie per potje:** kaart-events, keuze in killstreaks, personages en attachments.
6. **Licht en zelfstandig:** geen build-stap en bijna geen externe bestanden, zodat het overal draait (GitHub Pages en het artefact).
7. **Nederlandstalig.**
8. **De maker beslist:** nieuwe functies, balans en stijl zijn altijd een keuze van de maker.

## 12. Testen

Alle testscripts staan in `tools/qa/` (zie `tools/qa/README.md`). Ze starten zelf een webserver, openen de game headless in Chromium en veranderen niets aan de game. Screenshots komen in een tijdelijke map buiten de repo.

- `node tools/qa/rooktest.cjs`: maps en modi laten lopen, en fouten, navigatieproblemen, door de vloer vallen en vastzittende bots melden.
- `node tools/qa/wapenstats.cjs`: wapentabel met STK en TTK, plus personages en killstreaks.
