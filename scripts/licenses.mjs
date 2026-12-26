// Kokoaa julkaistavaan sivuun päätyvien kirjastojen lisenssitekstit tiedostoon public/licenses.txt.
import fs from 'node:fs';
const lock = JSON.parse(fs.readFileSync('package-lock.json')).packages, out = [], missing = [];
for (const [dir, p] of Object.entries(lock)) {
  if (!dir || p.dev || !fs.existsSync(dir)) continue;
  let files = fs.readdirSync(dir).filter(f => /^(licen[cs]e|copying)/i.test(f));
  if (!files.length) files = fs.readdirSync(dir).filter(f => /^readme/i.test(f) && /copyright/i.test(fs.readFileSync(`${dir}/${f}`, 'utf8'))); // lisenssi vain README:ssä
  const text = files.map(f => fs.readFileSync(`${dir}/${f}`, 'utf8').trim()).join('\n\n');
  if (!text) missing.push(dir);
  out.push(`${'='.repeat(78)}\n${dir.replace(/^.*node_modules\//, '')} ${p.version}${p.license ? ` (${p.license})` : ''}\n${'='.repeat(78)}\n\n${text || 'Lisenssitekstiä ei ole paketissa.'}\n`);
}
// Aineistot, jotka eivät ole npm-paketteja
for (const f of fs.readdirSync('scripts/lisenssit')) out.push(`${'='.repeat(78)}\n${f.replace('.txt', '')}\n${'='.repeat(78)}\n\n${fs.readFileSync('scripts/lisenssit/' + f, 'utf8').trim()}\n`);
fs.writeFileSync('public/licenses.txt', 'Raidelinnun käyttämien kirjastojen ja fonttien lisenssit\n\n' + out.join('\n'));
console.log(out.length, 'pakettia, tekstiä ei löytynyt:', missing);
