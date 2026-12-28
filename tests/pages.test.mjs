/* صفحات: رگرسیون صفحهٔ خانه وقتی کتابخانه خالی نیست (ReferenceError محلی/دستگاهی) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-core.mjs';

const load = () => loadScripts(['src/js/00-core.js', 'src/js/20-ui.js', 'src/js/30-pages.js']);

function stubPlayer(evalIn, item = null) {
  evalIn(`var PLAYER = { item: () => (${item ? `globalThis.__item` : 'null'}), playing: false, queue: [], qIndex: -1 };`);
}

test('pageHome با کتابخانهٔ خالی بدون خطا و با دکمه‌های افزودن رندر می‌شود', () => {
  const { evalIn } = load();
  stubPlayer(evalIn);
  const html = evalIn('pageHome()');
  assert.match(html, /کتابخانه هنوز خالی است/);
  assert.match(html, /data-action="add-files"/);
  assert.match(html, /data-action="add-folder"/);
  assert.doesNotMatch(html, /data-action="play-context"/);
});

test('pageHome با آهنگ‌های محلی و گوشی بدون ReferenceError رندر می‌شود', () => {
  const { evalIn } = load();
  const item = {
    key: 'local:a|10|1', type: 'local', name: 'آهنگ الف', artist: 'خواننده', album: 'آلبوم',
    addedAt: 1700000000000, dur: 120, fileName: 'a.mp3', size: 10
  };
  evalIn(`
    globalThis.__item = ${JSON.stringify(item)};
    addItem(globalThis.__item);
    addItem({ key: 'device:/media/7', type: 'device', name: 'آهنگ گوشی', artist: 'گوشی', album: 'گوشی', dur: 90, uri: '/media/7' });
    STORE.favorites = ['local:a|10|1'];
    STORE.stats['local:a|10|1'] = { plays: 3, last: 1700000001000 };
    STORE.playlists = [{ id: 'pl1', name: 'شب', keys: ['local:a|10|1'], createdAt: 1, updatedAt: 1 }];
  `);
  stubPlayer(evalIn, true);
  const html = evalIn('pageHome()');
  assert.match(html, /۲ آهنگ · ۱ فایل محلی · ۱ آهنگ گوشی/);
  assert.match(html, /id="homeProgress"/);
  assert.match(html, /class="shelf"/);
  assert.match(html, /آهنگ الف/);
  assert.match(html, /پلی‌لیست‌ها/);
});

test('pageLibrary با کتابخانهٔ خالی دکمهٔ پوشه و فهرست تب‌ها را دارد', () => {
  const { evalIn } = load();
  stubPlayer(evalIn);
  const html = evalIn("pageLibrary('songs')");
  assert.match(html, /data-action="add-folder"/);
  assert.match(html, /href="#\/library\/favorites"/);
  assert.match(html, /class="lib-controls"/);
});
