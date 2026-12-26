import test from 'node:test'; import assert from 'node:assert';
import { dimForMeetings, oncoming } from '../src/meeting.js';
const at = (north, east, brg) => [25 + east / 52400, 62 + north / 111195, brg]; // metreinä
test('vastaantuleva juna lyhentää molempien valot, ja ohituksen jälkeen palataan kaukovaloihin', () => {
  const a = { p: at(0, 0, 0) }, b = { p: at(400, 4.5, 180) }; dimForMeetings([a, b], .1); assert.equal(a.low, 1); assert.equal(b.low, 1);
  b.p = at(10, 4.5, 180); dimForMeetings([a, b], .1); assert.equal(a.low, 1);
  b.p = at(-20, 4.5, 180); for (let i = 0; i < 20; i++) dimForMeetings([a, b], .1); assert.ok(a.low < .01 && b.low < .01);
});
test('kaukana, samaan suuntaan tai poikittain kulkeva juna ei vaikuta', () => {
  const a = at(0, 0, 0);
  assert.ok(!oncoming(a, at(900, 0, 180))); assert.ok(!oncoming(a, at(300, 4.5, 5))); assert.ok(!oncoming(a, at(300, 0, 90))); assert.ok(!oncoming(a, at(100, 300, 180)));
});
