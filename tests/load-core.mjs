/* بارگذاری ۰۰-core.js در یک زمینهٔ vm با حداقل DOM؛ بدون هیچ وابستگی npm.
   هدف: اجرای واقعی کد تولیدی (نه کپی) و تست توابع خالص/تحلیل تگ. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function makeLocalStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: k => { map.delete(k); },
    clear: () => map.clear(),
    key: i => [...map.keys()][i] ?? null,
    get length() { return map.size; },
    _map: map,
  };
}

function makeElement(tag = 'div') {
  const el = {
    tagName: String(tag).toUpperCase(),
    children: [], dataset: {}, style: { setProperty() {} }, classList: {
      add() {}, remove() {}, toggle() {}, contains() { return false; },
    },
    attributes: {},
    innerHTML: '', textContent: '', value: '', disabled: false, hidden: false,
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; },
    removeAttribute(k) { delete this.attributes[k]; },
    hasAttribute(k) { return k in this.attributes; },
    appendChild(c) { this.children.push(c); return c; },
    remove() {}, replaceWith() {},
    addEventListener() {}, removeEventListener() {}, focus() {}, click() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    closest() { return null; },
    get firstElementChild() { return this.children[0] || null; },
    get lastElementChild() { return this.children[this.children.length - 1] || null; },
  };
  return el;
}

export function loadScripts(files, { storage = {}, hash = '' } = {}) {
  const localStorage = makeLocalStorage(storage);
  const document = {
    documentElement: makeElement('html'),
    getElementById: () => null,
    createElement: tag => makeElement(tag),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    body: makeElement('body'),
  };
  const historyStub = { length: 2, replaceState() {}, pushState() {}, back() {} };
  const sandbox = {
    console, document, localStorage, Blob, TextDecoder, TextEncoder, URL, URLSearchParams,
    setTimeout, clearTimeout, setInterval, clearInterval, crypto, history: historyStub,
    navigator: { storage: { estimate: async () => ({ usage: 0 }) }, mediaSession: null, wakeLock: null },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    indexedDB: undefined,
    location: { hash, protocol: 'https:', hostname: 'example.test', href: 'https://example.test/' + hash },
    requestAnimationFrame: cb => setTimeout(() => cb(0), 0),
    cancelAnimationFrame: id => clearTimeout(id),
    addEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const f of files) vm.runInContext(readFileSync(join(root, f), 'utf8'), ctx, { filename: f });
  const evalIn = expr => vm.runInContext(expr, ctx);
  return { ctx, evalIn, localStorage, sandbox };
}

export function loadCore({ storage = {} } = {}) {
  const code = readFileSync(join(root, 'src/js/00-core.js'), 'utf8');
  const localStorage = makeLocalStorage(storage);
  const document = {
    documentElement: makeElement('html'),
    getElementById: () => null,
    createElement: tag => makeElement(tag),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    body: makeElement('body'),
  };
  const sandbox = {
    console,
    document,
    localStorage,
    Blob,
    TextDecoder,
    TextEncoder,
    URL,
    setTimeout, clearTimeout, setInterval, clearInterval,
    crypto,
    navigator: { storage: { estimate: async () => ({ usage: 0 }) } },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    indexedDB: undefined,
    location: { hash: '', protocol: 'https:', hostname: 'example.test' },
    requestAnimationFrame: cb => setTimeout(() => cb(0), 0),
    cancelAnimationFrame: id => clearTimeout(id),
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename: 'src/js/00-core.js' });
  const evalIn = expr => vm.runInContext(expr, ctx);
  return { ctx, evalIn, localStorage };
}

/* سازندهٔ تگ ID3v2.3 برای تست تحلیل‌گر */
export function buildId3(frames, { version = 3 } = {}) {
  const parts = [];
  for (const [id, body] of frames) {
    const header = new Uint8Array(10);
    for (let i = 0; i < 4; i++) header[i] = id.charCodeAt(i);
    const size = body.length;
    if (version === 4) {
      header[4] = (size >> 21) & 0x7f; header[5] = (size >> 14) & 0x7f;
      header[6] = (size >> 7) & 0x7f; header[7] = size & 0x7f;
    } else {
      header[4] = (size >> 24) & 0xff; header[5] = (size >> 16) & 0xff;
      header[6] = (size >> 8) & 0xff; header[7] = size & 0xff;
    }
    parts.push(header, body);
  }
  const payload = concat(parts);
  const head = new Uint8Array(10);
  head[0] = 0x49; head[1] = 0x44; head[2] = 0x33; head[3] = version; head[4] = 0;
  const n = payload.length;
  head[6] = (n >> 21) & 0x7f; head[7] = (n >> 14) & 0x7f;
  head[8] = (n >> 7) & 0x7f; head[9] = n & 0x7f;
  return concat([head, payload]);
}

export function concat(list) {
  const total = list.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  for (const a of list) { out.set(a, p); p += a.length; }
  return out;
}

export function latin1(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

export function utf16(str, { little = false, bom = false } = {}) {
  const bytes = [];
  if (bom) bytes.push(little ? 0xff : 0xfe, little ? 0xfe : 0xff);
  for (const ch of str) {
    const c = ch.codePointAt(0);
    if (little) bytes.push(c & 0xff, (c >> 8) & 0xff);
    else bytes.push((c >> 8) & 0xff, c & 0xff);
  }
  return new Uint8Array(bytes);
}

export function fakeFile(bytes, name = 'track.mp3', type = 'audio/mpeg') {
  return {
    name, type, size: bytes.length, lastModified: 1700000000000,
    slice: () => ({ arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }),
  };
}
