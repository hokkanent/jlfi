import test from 'node:test'; import assert from 'node:assert';
import { attitude, turn } from '../src/tilt.js';
const near = (a, b, m) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < .3, `${m}: ${a.map(q => q.toFixed(2))}`));
test('pystyssä pidetty puhelin kääntyy oikealle ja ylös', () => {
  near(turn(attitude(0, 90, 0), attitude(350, 90, 0)), [10, 0], 'oikealle');
  near(turn(attitude(0, 90, 0), attitude(0, 100, 0)), [0, 10], 'ylös');
});
test('vaakatasossa pidetty puhelin: oikean reunan nosto kääntää oikealle, yläreunan nosto ylös', () => {
  near(turn(attitude(0, 0, 0), attitude(0, 0, -10)), [10, 0], 'oikea reuna ylös');
  near(turn(attitude(0, 0, 0), attitude(0, 10, 0)), [0, 10], 'yläreuna ylös');
});
test('vaakasuuntaan käännetty ruutu', () => {
  // Pystyasennossa y-akselin suunta osoittaa vaakaruudulla sivulle, joten samat kierrot vaihtavat paikkaa.
  const a = attitude(0, 0, 0), up = attitude(0, 0, -10), side = attitude(0, 10, 0);
  near(turn(a, up, 90), [0, 10], 'ylös'); near(turn(a, side, 90), [-10, 0], 'sivulle');
  near(turn(a, up, -90), [0, -10], 'alas'); near(turn(a, side, -90), [10, 0], 'sivulle');
});
