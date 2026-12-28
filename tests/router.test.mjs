/* روتر: شکستن hash به مسیر/آرگومان/کوئری (رگرسیون C-01 و B-05) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-core.mjs';

const load = (hash) => loadScripts(['src/js/00-core.js', 'src/js/20-ui.js'], { hash });

test('parseRoute: مسیر و آرگومان‌ها', () => {
  const { evalIn } = load('#/library/albums');
  const r = evalIn('parseRoute()');
  assert.equal(r.name, 'library');
  assert.deepEqual([...r.args], ['albums']);
  assert.equal(r.query.get('q'), null);
});

test('parseRoute: hash خالی خانه است', () => {
  const { evalIn } = load('');
  assert.equal(evalIn('parseRoute()').name, 'home');
});

test('parseRoute: علامت ? داخل مقدار کوئری دور ریخته نمی‌شود', () => {
  const { evalIn } = load('#/search?q=' + encodeURIComponent('چرا؟ what?'));
  const r = evalIn('parseRoute()');
  assert.equal(r.name, 'search');
  assert.equal(r.query.get('q'), 'چرا؟ what?');
});

test('parseRoute: مسیر درصد-کدشدهٔ خراب باعث استثنا نمی‌شود', () => {
  const { evalIn } = load('#/artist/%E0%A4%A');
  const r = evalIn('parseRoute()');
  assert.equal(r.name, 'artist');
  assert.equal(r.args.length, 1);
});

test('navigate(replace) رندر را فراموش نمی‌کند (B-05)', () => {
  const { evalIn } = load('#/settings');
  evalIn('render = () => { globalThis.__renders = (globalThis.__renders || 0) + 1; };');
  evalIn("navigate('home', true)");
  assert.equal(evalIn('globalThis.__renders'), 1);
});

test('navigate به همان مسیر هم رندر می‌کند (بدون hashchange)', () => {
  const { evalIn } = load('#/library/songs');
  evalIn('render = () => { globalThis.__renders = (globalThis.__renders || 0) + 1; };');
  evalIn("navigate('library/songs')");
  assert.equal(evalIn('globalThis.__renders'), 1);
  assert.equal(evalIn('location.hash'), '#/library/songs');
});
