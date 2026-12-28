/* تست‌های واقعی روی کد تولیدی: توابع خالص، ذخیره‌سازی و تحلیل تگ ID3.
   اجرا: npm test  (node --test، بدون وابستگی) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore, buildId3, latin1, utf16, fakeFile, concat } from './load-core.mjs';

/* ------------------------------------------------------------------ norm --- */
test('norm: نیم‌فاصله و فاصله‌های نامرئی به فاصله تبدیل می‌شوند', () => {
  const { evalIn } = loadCore();
  assert.equal(evalIn('norm("پلی‌لیست من")'), evalIn('norm("پلی لیست من")'));
  assert.equal(evalIn('norm("پلی\\u200cلیست")'), 'پلی لیست');
  assert.equal(evalIn('norm("a\\u200bb\\ufeffc")'), 'a b c');
});

test('norm: ی/ک عربی و اعراب و ارقام فارسی', () => {
  const { evalIn } = loadCore();
  assert.equal(evalIn('norm("كتابِ من")'), 'کتاب من');
  assert.equal(evalIn('norm("علي")'), 'علی');
  assert.equal(evalIn('norm("۱۲۳")'), '123');
  assert.equal(evalIn('norm("٤٥٦")'), '456');
  assert.equal(evalIn('norm(null)'), '');
});

/* -------------------------------------------------------- decodeId3Text --- */
test('decodeId3Text: BOM بزرگ‌انتها انتخاب درست می‌شود', () => {
  const { evalIn } = loadCore();
  const arr = JSON.stringify(Array.from(utf16('د', { little: false, bom: true })));
  assert.equal(evalIn(`decodeId3Text(Uint8Array.from(${arr}), 1)`), 'د');
  const le = JSON.stringify(Array.from(utf16('د', { little: true, bom: true })));
  assert.equal(evalIn(`decodeId3Text(Uint8Array.from(${le}), 1)`), 'د');
});

test('decodeId3Text: enc=2 (UTF-16BE بدون BOM) و enc=3 (UTF-8) پشتیبانی می‌شوند', () => {
  const { evalIn } = loadCore();
  const be = JSON.stringify(Array.from(utf16('آهنگ', { little: false })));
  assert.equal(evalIn(`decodeId3Text(Uint8Array.from(${be}), 2)`), 'آهنگ');
  const u8 = JSON.stringify([...new TextEncoder().encode('ترانه')]);
  assert.equal(evalIn(`decodeId3Text(Uint8Array.from(${u8}), 3)`), 'ترانه');
});

test('decodeId3Text: NUL پایانی متن لاتین حذف می‌شود', () => {
  const { evalIn } = loadCore();
  assert.equal(evalIn('decodeId3Text(Uint8Array.from([65,66,67,0,0]), 0)'), 'ABC');
});

/* --------------------------------------------------------------- readId3 --- */
const APIC_FRAME = (() => {
  const mime = latin1('image/jpeg');
  const desc = latin1('cover');
  const img = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
  const body = concat([
    new Uint8Array([0]), mime, new Uint8Array([0]), desc, new Uint8Array([0]), img,
  ]);
  return body;
})();

test('readId3: کاور APIC پیدا می‌شود (رگرسیون B-01)', async () => {
  const { evalIn } = loadCore();
  const tag = buildId3([
    ['TIT2', concat([new Uint8Array([3]), new TextEncoder().encode('عنوان')])],
    ['TPE1', concat([new Uint8Array([3]), new TextEncoder().encode('خواننده')])],
    ['APIC', APIC_FRAME],
  ]);
  const readId3 = evalIn('readId3');
  const out = await readId3(fakeFile(tag));
  assert.equal(out.title, 'عنوان');
  assert.equal(out.artist, 'خواننده');
  assert.ok(out.art, 'art باید Blob باشد');
  assert.equal(out.art.type, 'image/jpeg');
});

test('readId3: APIC با توضیح UTF-16 (پایان‌دهندهٔ دو بایتی) هم خوانده می‌شود', async () => {
  const { evalIn } = loadCore();
  const mime = latin1('image/png');
  const desc = utf16('تصویر', { little: true, bom: true });
  const img = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const apic = concat([new Uint8Array([1]), mime, new Uint8Array([0]), desc, new Uint8Array([0, 0]), img]);
  const tag = buildId3([['APIC', apic]]);
  const out = await evalIn('readId3')(fakeFile(tag));
  assert.ok(out.art);
  assert.equal(out.art.type, 'image/png');
});

test('readId3: فایل بدون تگ ID3 خروجی خالی می‌دهد و خطا نمی‌دهد', async () => {
  const { evalIn } = loadCore();
  const out = await evalIn('readId3')(fakeFile(new Uint8Array([1, 2, 3])));
  assert.deepEqual({ ...out }, { title: '', artist: '', album: '', art: null });
});

/* --------------------------------------------------------------- sanitize --- */
test('sanitizeStore: ورودی آشغال به پیش‌فرض امن تبدیل می‌شود', () => {
  const { evalIn } = loadCore();
  const s = evalIn('sanitizeStore')({ favorites: 'x', playlists: 5, settings: { hz: 9999, theme: 'neon' }, volume: 42 });
  assert.equal(s.favorites.length, 0);
  assert.equal(s.playlists.length, 0);
  assert.equal(s.settings.hz, 560); // خارج از بازه به نزدیک‌ترین حد بریده می‌شود
  assert.equal(s.settings.theme, 'dark');
  assert.equal(s.volume, 1);
});

test('sanitizeStore: پلی‌لیست‌های معتبر نگه داشته و تکراری‌ها پاک می‌شوند', () => {
  const { evalIn } = loadCore();
  const s = evalIn('sanitizeStore')({
    playlists: [
      { id: 'a', name: 'صبح', keys: ['k1', 'k2', 'k1'] },
      { id: 'a', name: 'تکراری', keys: [] },
      { name: 'بی‌شناسه', keys: ['k3'] },
      null,
    ],
  });
  assert.equal(s.playlists.length, 1);
  assert.deepEqual([...s.playlists[0].keys], ['k1', 'k2']);
});

test('migrateV2: کلید file: به local: نگاشت می‌شود', () => {
  const { evalIn } = loadCore();
  const out = evalIn('migrateV2')({ favorites: ['file:abc.mp3'], session: { key: 'file:x' } });
  assert.equal(out.favorites[0], 'local:abc.mp3');
  assert.equal(out.session.queue[0], 'local:x');
});

test('loadStore: دادهٔ خراب localStorage باعث کرش نمی‌شود', () => {
  const { evalIn } = loadCore({ storage: { 'nova-v3': '{not json' } });
  const store = evalIn('STORE');
  assert.equal(store.settings.hz, 432);
});

/* ---------------------------------------------------------------- helpers --- */
test('helpers: esc/fa/fmt/dirname/fileBase/isAudioFile/bytesFmt', () => {
  const { evalIn } = loadCore();
  assert.equal(evalIn('esc("<b>\\"x\\"</b>")'), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
  assert.equal(evalIn('esc(null)'), '');
  assert.equal(evalIn('fa(123)'), '۱۲۳');
  assert.equal(evalIn('fmt(65)'), '۱:۰۵');
  assert.equal(evalIn('fmt(NaN)'), '—');
  assert.equal(evalIn('dirname("a/b/c.mp3")'), 'a/b');
  assert.equal(evalIn('dirname("c.mp3")'), '');
  assert.equal(evalIn('fileBase("x.y.mp3")'), 'x.y');
  assert.equal(evalIn('isAudioFile({name:"a.FLAC",type:""})'), true);
  assert.equal(evalIn('isAudioFile({name:"a.txt",type:"text/plain"})'), false);
  assert.equal(evalIn('bytesFmt(0)'), '۰ مگابایت');
});

test('itemSub: برچسب نوع آهنگ بدون ایموجی است (B-16)', () => {
  const { evalIn } = loadCore();
  const label = evalIn('itemSub')({ type: 'device' });
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(label), `ایموجی در «${label}»`);
});

/* ------------------------------------------------------------------ album --- */
test('albumKeyOf/albumNameOf حول‌وبرگرد می‌شوند', () => {
  const { evalIn } = loadCore();
  const key = evalIn('albumKeyOf')({ album: 'شب', artist: 'نوا' });
  assert.equal(evalIn('albumNameOf')(key), 'شب');
  assert.equal(evalIn('typeof artistNameOf'), 'undefined', 'helper مرده باید حذف شده باشد');
});
