import test from 'node:test';
import assert from 'node:assert/strict';
import { trainHash, shareUrl, parseHash, shareText, notRunning } from '../src/share.js';

test('linkki säilyttää junan ja päivän', () => {
  assert.deepEqual(parseHash(trainHash({ num: 967, date: '2026-12-25' })), { num: 967, date: '2026-12-25' });
  assert.deepEqual(parseHash('#juna=967%2F2026-12-25'), { num: 967, date: '2026-12-25' });
  assert.deepEqual(parseHash('#juna=967'), { num: 967, date: null });
  assert.deepEqual(parseHash('#asema=H%C3%84'), { station: 'HÄ' });
  for (const h of ['', '#juna=x', '#juna=967/"}', '#asema=%']) assert.equal(parseHash(h), null);
});
test('jaettava osoite', () => {
  const t = { num: 149, date: '2026-12-25', cat: 'Long-distance' }, base = 'https://hokkanent.github.io/raidelintu/';
  assert.equal(shareUrl(t, base), base + 'juna/149/#2026-12-25');
  assert.equal(shareUrl({ ...t, cat: 'Cargo' }, base), base + '#juna=149/2026-12-25');
});
test('jaetun linkin otsikko', () => {
  assert.equal(shareText({ type: 'IC', line: '', num: 967 }, ['Helsinki', 'Turku']), 'Seuraa junaa IC 967 Helsinki–Turku livenä');
  assert.equal(shareText({ type: 'HL', line: 'R', num: 9612 }, ['Helsinki', 'Turku satama']), 'Seuraa junaa R 9612 Helsinki – Turku satama livenä');
  assert.equal(shareText({ type: '', line: '', num: 5 }, null), 'Seuraa junaa 5 livenä');
});
test('juna ei ole kartalla', () => {
  const r = (sched, act, cancelled = false) => ({ sched, act, cancelled }), d = rows => ({ type: 'IC', line: '', rows });
  assert.equal(notRunning(967, d([r(1, 1), r(2, 2)]), 5), 'Juna IC 967 on jo perillä.');
  assert.equal(notRunning(967, d([r(8, null), r(9, null)]), 5), 'Juna IC 967 ei ole vielä lähtenyt.');
  assert.equal(notRunning(967, d([r(1, null, true), r(2, null, true)]), 5), 'Juna IC 967 on peruttu.');
  assert.equal(notRunning(967, null, 5), 'Juna 967 ei ole nyt liikkeellä.');
});
