#!/usr/bin/env node
// QA-bewaker: PreToolUse-hook uit .claude/settings.json. Draait bij elke schrijf- of shell-actie,
// maar grijpt alleen in als de actie van de QA-agent komt (agent_type "qa-agent": als subagent
// of als hele sessie met --agent qa-agent). Alle andere acties laat hij meteen door.
// (Een hook in de frontmatter van de agent zelf bleek in de praktijk niet uitgevoerd te worden.)
// Dwingt de harde regels technisch af, bovenop de instructies van de agent:
//   - nooit iets wijzigen in de repo op main/master (of buiten een qa/-branch);
//   - nooit bestanden verwijderen, nooit pushen/mergen/geschiedenis herschrijven;
//   - nooit de eigen regels (.claude/) aanpassen.
// Blokkeren = exitcode 2 met uitleg op stderr. Bij twijfel of een interne fout: blokkeren (veilige kant).
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');

const block = msg => { process.stderr.write('QA-BEWAKER: ' + msg + '\n'); process.exit(2); };
const allow = () => process.exit(0);

function branchOf(p) {
  // dichtstbijzijnde bestaande map, dan git vragen naar repo en branch
  let d = path.resolve(p);
  while (d !== path.dirname(d) && !(fs.existsSync(d) && fs.statSync(d).isDirectory())) d = path.dirname(d);
  try {
    const top = execFileSync('git', ['-C', d, 'rev-parse', '--show-toplevel'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    const br = execFileSync('git', ['-C', d, 'branch', '--show-current'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return { repo: top, branch: br };
  } catch (e) { return null; } // geen git-repo (bijv. /tmp): mag
}
const branchOk = b => /^qa\//.test(b);
const BRANCH_MSG = b => `de repo staat op "${b || 'losse HEAD'}". Wijzigingen in de repo mogen alleen op een eigen branch die met qa/ begint (bijv. git switch -c qa/korte-naam) en pas na uitdrukkelijke toestemming van de maker.`;

let input;
try { input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch (e) { block('kon de opdracht niet lezen, uit veiligheid geblokkeerd.'); }
const tool = input.tool_name || '', ti = input.tool_input || {}, cwd = input.cwd || process.cwd();
if (input.agent_type !== 'qa-agent') allow(); // hoofdsessie en andere agents: niet mijn taak

try {
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) {
    const f = path.resolve(cwd, ti.file_path || ti.notebook_path || '');
    if (/(^|\/)\.claude(\/|$)/.test(f)) block('de QA-agent mag de instellingen en regels in .claude/ niet wijzigen.');
    const g = branchOf(f);
    if (!g) allow();
    if (!branchOk(g.branch)) block(BRANCH_MSG(g.branch));
    allow();
  }

  if (tool === 'Bash') {
    const cmd = String(ti.command || '');
    const NEVER = [
      [/(^|[\s;&|(])(rm|rmdir|unlink|shred)\s/, 'bestanden verwijderen is niet toegestaan.'],
      [/\bfind\b[^\n]*\s-delete\b/, 'bestanden verwijderen is niet toegestaan.'],
      [/\bgit\s+(rm|clean)\b/, 'bestanden verwijderen is niet toegestaan.'],
      [/\bgit\s+push\b/, 'pushen doet alleen de hoofdsessie, na toestemming van de maker.'],
      [/\bgit\s+(merge|rebase|cherry-pick|revert|am|filter-branch|update-ref|replace)\b/, 'samenvoegen of geschiedenis aanpassen is niet toegestaan; dat beslist de maker.'],
      [/\bgit\s+reset\b[^\n]*--hard/, 'git reset --hard kan werk vernietigen en is niet toegestaan.'],
      [/\bgit\s+(checkout|switch)\b[^\n]*\s(-f|--force|--discard-changes)\b/, 'geforceerd wisselen gooit wijzigingen weg en is niet toegestaan.'],
      [/\bgit\s+checkout\s+(--\s|\.(\s|$))/, 'wijzigingen terugdraaien met checkout is niet toegestaan.'],
      [/\bgit\s+restore\b/, 'git restore kan werk weggooien en is niet toegestaan.'],
      [/\bgit\s+branch\b[^\n]*\s(-d|-D|--delete|-m|-M|--move|-f|--force)\b/, 'branches verwijderen of hernoemen is niet toegestaan.'],
      [/\bgit\s+stash\s+(drop|clear|pop)\b/, 'opgeslagen wijzigingen weggooien is niet toegestaan.'],
      [/\bgit\s+tag\b/, 'tags beheren is niet toegestaan.'],
      [/\bgh\s+(pr\s+(merge|create|close)|repo\s+(delete|edit|rename)|release|api)\b/, 'GitHub-acties doet alleen de hoofdsessie, na toestemming van de maker.'],
    ];
    for (const [re, msg] of NEVER) if (re.test(cmd)) block(msg);
    // eigen regels beschermen
    if (/\.claude\/(hooks|agents|settings)/.test(cmd) && /(>|\bsed\s+-i|\bperl\s+-[a-z]*i|\btee\b|\bcp\b|\bmv\b|\bchmod\b|\bln\b|\btruncate\b)/.test(cmd)) block('de QA-agent mag de instellingen en regels in .claude/ niet wijzigen.');
    // effectieve map: "cd X && ..." aan het begin telt mee
    const m = cmd.match(/^\s*cd\s+("([^"]+)"|'([^']+)'|(\S+))\s*(&&|;)/);
    const dir = m ? path.resolve(cwd, (m[2] || m[3] || m[4]).replace(/^~(?=\/|$)/, process.env.HOME || '~')) : cwd;
    const g = branchOf(dir);
    if (g && !branchOk(g.branch)) {
      // tekst in heredocs en aanhalingstekens (bijv. JavaScript met => of >) telt niet als schrijfopdracht
      const shell = cmd.replace(/<<-?\s*['"]?(\w+)['"]?([^\n]*)\n[\s\S]*?\n\s*\1[ \t]*(?:\n|$)/g, (_, tag, rest) => ' HEREDOC' + rest + '\n').replace(/'[^']*'/g, 'Q').replace(/"(?:\\.|[^"\\])*"/g, 'Q');
      if (/\bgit\s+(add|commit|stash|apply|mv)\b/.test(shell)) block(BRANCH_MSG(g.branch));
      if (/\bsed\s+-[a-zA-Z]*i|\bperl\s+-[a-zA-Z]*i|\btruncate\b|\bpatch\b/.test(shell)) block(BRANCH_MSG(g.branch));
      // schrijven via >, >>, tee, cp, mv, touch: alleen naar tijdelijke mappen
      const targets = [];
      for (const r of shell.matchAll(/(?:^|[^0-9&<>=-])>>?\s*([^\s;&|)]+)/g)) targets.push(r[1]);
      for (const seg of shell.split(/&&|\|\||;|\||\n/)) {
        const w = seg.trim().split(/\s+/);
        if (/^(cp|mv|install|rsync)$/.test(w[0])) targets.push(w[w.length - 1]);
        if (/^(tee|touch)$/.test(w[0])) targets.push(...w.slice(1).filter(x => !x.startsWith('-')));
      }
      const inRepo = t => { const p = path.resolve(dir, t.replace(/^["']|["']$/g, '')); return p === g.repo || p.startsWith(g.repo + path.sep) || t === 'Q'; };
      for (const t of targets) if (!t.startsWith('&') && inRepo(t)) block(`schrijven naar ${t} kan de repo veranderen terwijl ${BRANCH_MSG(g.branch)} Testbestanden en screenshots horen buiten de repo (bijv. in /tmp).`);
    }
    allow();
  }
  allow();
} catch (e) { block('interne fout in de bewaker (' + e.message + '), uit veiligheid geblokkeerd.'); }
