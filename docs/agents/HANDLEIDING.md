# Het agent-team van Blokfront

Drie gespecialiseerde AI-agents (subagents van Claude Code) helpen bij het verbeteren van Blokfront. Elk heeft een eigen taak en eigen rechten. **Jij houdt altijd de creatieve controle:** geen enkele agent voert zelfstandig iets door.

| Agent | Taak | Mag | Mag niet |
|---|---|---|---|
| **QA-agent** (`qa-agent`) | Testen, bugs opsporen en reproduceren, fixes controleren | Lezen, testscripts draaien, screenshots maken. **Na jouw toestemming:** een bug oplossen op een eigen `qa/`-branch | Iets op `main` wijzigen, pushen, mergen, bestanden verwijderen, balans of mechanieken aanpassen |
| **Research-agent** (`research-agent`) | Nieuwe ideeën en ontwikkelingen onderzoeken | Lezen, zoeken op het web | Iets wijzigen of aanmaken (alleen leesrechten) |
| **Balancing-agent** (`balancing-agent`) | Balans analyseren, met gegevens | Lezen, rekenen | Iets wijzigen of aanmaken (alleen leesrechten) |

De agents staan in `.claude/agents/`. Een sessie van Claude Code met deze repo kent ze automatisch.

## Een agent activeren

Start een Claude Code-sessie met de repo `raychi27/blokfront`, bijvoorbeeld op claude.ai/code of in de Claude-app. Daarna zijn er drie manieren:

1. **Gewoon vragen:** noem de agent bij naam.
   - "Laat de **QA-agent** Medina en Station testen in alle modi."
   - "Vraag de **Research-agent** om 3 ideeën voor nieuwe killstreaks die bij Blokfront passen."
   - "Laat de **Balancing-agent** kijken of de Vector te sterk is dichtbij."
2. **Met @:** typ `@` en kies de agent uit de lijst, bijvoorbeeld `@qa-agent test de ladders op Kantoor`. Of dit lijstje er is, hangt af van de app.
3. **Automatisch:** bij een passende vraag ("zit er een bug in het herladen?") kan Claude zelf de juiste agent inschakelen.

Een agent begint elke keer met een schone lei. Hij ziet het gesprek niet, alleen de opdracht en de bestanden. Geef dus genoeg context mee: welke map, wat je zag, wanneer het gebeurde.

## Wat je terugkrijgt

Elke agent levert een rapport in een vaste vorm met:
- samenvatting;
- bevindingen, met een ID per punt (`QA-…`, `RES-…`, `BAL-…`);
- bewijsmateriaal;
- aanbevelingen;
- prioriteit;
- risico's;
- of jouw toestemming nodig is;
- "Doorgeven aan" (voor de andere agents);
- vragen aan jou.

Wil je een rapport bewaren? Zeg dan "sla het rapport op". Het komt in `docs/agents/rapporten/`. Zet daar ook je besluiten bij, dan stellen de agents afgewezen ideeën niet opnieuw voor.

## Toestemming geven voor een fix (alleen de QA-agent)

1. De QA-agent meldt een bug met een voorstel, bijvoorbeeld **QA-20261215-1**.
2. Wil je dat hij het oplost? Zeg het letterlijk: *"Ik geef toestemming: laat de QA-agent QA-20261215-1 oplossen."* Toestemming geldt per bug. "Los alles op" is niet genoeg.
3. De QA-agent maakt een branch `qa/<naam>`, past alleen dat ene probleem aan, maakt een commit en test opnieuw (ook de rooktest op alle maps).
4. Je krijgt het resultaat en de wijziging te zien. Daarna beslis jij: samenvoegen met `main` en online zetten (door de hoofdsessie, op jouw verzoek), of niet.

De QA-agent pusht of publiceert zelf nooit.

## Samenwerken

Agents kunnen elkaar niet rechtstreeks aanroepen. Ze werken samen via de hoofdsessie (het gewone gesprek):
- Elk rapport heeft een kopje **"Doorgeven aan"**.
  - De QA-agent geeft een technisch probleem met gevolgen voor de gameplay door aan de Balancing-agent.
  - De Research-agent legt een nieuw concept voor aan de Balancing-agent.
  - De Balancing-agent vraagt de QA-agent om een test of meting.
- Zeg bijvoorbeeld *"geef de punten door"*. De hoofdsessie stuurt dan de juiste agent aan met die vraag.
- Doorgeven betekent alleen **onderzoeken, testen of beoordelen**. Een voorstel van een agent wordt nooit uitgevoerd zonder jouw uitdrukkelijke toestemming.

**Voorbeeld van een teamronde:** *"Laat de QA-agent een rooktest doen, de Balancing-agent de wapentabel beoordelen en de Research-agent 3 ideeën voor Medina bedenken. Geef daarna de doorgeefpunten door en vat alles samen."*

## Hoe de regels bewaakt worden

- **Research en Balancing** hebben technisch alleen lees-tools (lezen en zoeken; Research ook het web). Ze kunnen niets schrijven, uitvoeren of verwijderen.
- **QA** heeft een bewaker: `.claude/hooks/qa-bewaker.cjs`, gekoppeld via `.claude/settings.json`. Die bekijkt elke schrijf- of shell-opdracht vooraf. Komt de opdracht van de QA-agent (als subagent of als hele sessie met `--agent qa-agent`), dan blokkeert hij:
  - wijzigingen in de repo als de branch niet met `qa/` begint (dus nooit op `main`);
  - bestanden verwijderen (`rm`, `git rm`, `git clean`, …);
  - pushen, mergen, rebasen, `reset --hard` en wijzigingen weggooien;
  - het aanpassen van de eigen regels in `.claude/`.

  Voor de hoofdsessie en de andere agents laat de bewaker alles meteen door.
- **Geen agent kan andere agents starten:** ze hebben die tool niet. Ze kunnen dus ook geen voorstellen van elkaar laten uitvoeren.
- **"Alleen met toestemming"** staat in de instructies van de QA-agent. De bewaker vangt de gevaarlijke acties technisch op, maar of jij toestemming gaf, kan hij niet zien. Daarom vraagt de QA-agent per bug om jouw letterlijke toestemming.

## Testscripts

De QA-agent (en de hoofdsessie) gebruiken de scripts in `tools/qa/` (zie `tools/qa/README.md`):
- `node tools/qa/rooktest.cjs`: alle maps en modi automatisch laten spelen en fouten melden (± 1 minuut).
- `node tools/qa/wapenstats.cjs`: actuele wapentabel met schoten tot kill en tijd tot kill.

## Agents aanpassen

De instructies staan in gewone tekstbestanden: `.claude/agents/qa-agent.md`, `research-agent.md` en `balancing-agent.md`. Wil je iets veranderen, zoals een extra taak of een andere rapportvorm? Vraag het in een gewone sessie, of pas het bestand zelf aan. De agents kunnen hun eigen regels niet wijzigen.

De gedeelde kennis over de game staat in `docs/agents/projectanalyse.md`. Laat die bijwerken na grote updates.
