// Writes docs/DATA-STATUS.md: which restaurant facts are official, unverified, conflicting or missing.
// Run: npm run data-report
import { readFileSync, writeFileSync } from 'node:fs';

const rows = JSON.parse(readFileSync(new URL('../src/data/restaurants.json', import.meta.url), 'utf8'));
const FIELDS = {
  sector: 'Sector', description: 'Description', altitudeM: 'Altitude', gps: 'GPS', nearestLift: 'Nearest lift',
  nearestPistes: 'Nearest pistes', pisteDifficulty: 'Difficulty', skiAccess: 'Ski access',
  routeFromLesMenuires: 'Route from Les Menuires', returnRoute: 'Return route', website: 'Website', phone: 'Phone',
  email: 'Email', reservationUrl: 'Reservations', menuUrl: 'Menu', menuPrices: 'Prices', openingHours: 'Opening hours',
  indoorSeating: 'Indoor', terrace: 'Terrace', terraceOrientation: 'Terrace orientation', estimatedCost: 'Estimated cost',
};
const mark = { official: '✅', unverified: '⚠️', conflict: '❗' };
let md = `# Restaurant data status\n\nGenerated from \`src/data/restaurants.json\` by \`npm run data-report\`. Do not edit by hand.\n\n`;
md += `✅ official source (restaurant or resort/tourist office), not yet checked in person · ⚠️ unverified (secondary source, older season or the brief) · ❗ sources disagree · — not known\n\n`;
md += `| # | Restaurant | ${Object.values(FIELDS).join(' | ')} | Map |\n|${'---|'.repeat(Object.keys(FIELDS).length + 3)}\n`;
for (const r of rows.sort((a, b) => a.number - b.number)) {
  const cells = Object.keys(FIELDS).map((k) => (r[k] ? mark[r[k].status] : '—'));
  md += `| ${r.number} | ${r.nickname ? `${r.nickname} (${r.name})` : r.name} | ${cells.join(' | ')} | ${r.mapPosition ? '✅' : '—'} |\n`;
}
md += `\n## Caveats and conflicts\n\n`;
for (const r of rows) {
  const items = [...r.notes];
  for (const [k, v] of Object.entries(r)) if (v && typeof v === 'object' && v.note) items.push(`${FIELDS[k] ?? k}: ${v.note}`);
  if (items.length) md += `### ${r.number}. ${r.name}\n${items.map((i) => `- ${i}`).join('\n')}\n\n`;
}
writeFileSync(new URL('../docs/DATA-STATUS.md', import.meta.url), md);
console.log('wrote docs/DATA-STATUS.md');
