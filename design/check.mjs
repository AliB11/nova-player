#!/usr/bin/env node
/* Design-kit checks. No dependencies; runs in CI and locally. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const tokens = readFileSync(join(root, "tokens.css"), "utf8");
const kit = readFileSync(join(root, "kit.css"), "utf8");

const errors = [];
const required = [
  "color-bg", "color-surface", "color-surface-raised", "color-text", "color-text-secondary",
  "color-text-muted", "color-border", "color-border-control", "color-accent", "color-accent-hover",
  "color-accent-pressed", "color-accent-ink", "color-accent-soft", "color-accent-soft-text",
  "color-focus", "color-danger", "color-danger-soft", "color-success", "color-success-soft",
  "color-warning", "color-warning-soft", "color-info", "color-info-soft", "color-selection",
  "color-selection-text", "color-track", "color-skeleton", "color-divider", "color-scrim",
  "font-ui", "text-caption", "text-meta", "text-body", "text-body-lg", "text-title-sm",
  "text-title", "text-display", "text-display-lg", "leading-caption", "leading-body",
  "leading-title", "weight-regular", "weight-medium", "weight-semibold", "weight-bold",
  "space-1", "space-2", "space-3", "space-4", "space-5", "space-6", "space-8", "space-10",
  "space-12", "space-16", "radius-sm", "radius-md", "radius-lg", "radius-xl", "radius-pill",
  "control-sm", "control-md", "control-lg", "icon-sm", "icon-md", "icon-lg", "icon-stroke",
  "sidebar-width", "content-max", "player-height", "topbar-height", "bottom-nav-height",
  "shadow-1", "shadow-2", "motion-fast", "motion-base", "motion-slow", "ease-standard",
  "z-base", "z-player", "z-nav", "z-sheet", "z-dialog", "z-toast",
];

function block(selector) {
  const start = tokens.indexOf(selector + " {");
  if (start < 0) return "";
  const open = tokens.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < tokens.length; i++) {
    if (tokens[i] === "{") depth++;
    else if (tokens[i] === "}") {
      depth--;
      if (depth === 0) return tokens.slice(open + 1, i);
    }
  }
  return "";
}

function declarations(css) {
  const out = new Map();
  for (const m of css.matchAll(/(--[a-z0-9-]+|color-scheme)\s*:\s*([^;]+);/gi)) {
    out.set(m[1], m[2].replace(/\s+/g, " ").trim());
  }
  return out;
}

const rootBlock = declarations(block(":root"));
const lightBlock = declarations(block(':root[data-theme="light"]'));
const mediaLightMatch = tokens.match(/@media \(prefers-color-scheme: light\)\s*\{\s*:root:not\(\[data-theme\]\)\s*\{([\s\S]*?)\n\s*\}\s*\}/);
const systemLight = declarations(mediaLightMatch ? mediaLightMatch[1] : "");

for (const name of required) {
  if (!rootBlock.has("--" + name)) errors.push(`tokens.css: :root is missing --${name}`);
}
/* The light sets only override role colours (and shadows); they inherit type, space and motion. */
for (const name of required.filter(n => n.startsWith("color-"))) {
  if (!lightBlock.has("--" + name)) errors.push(`tokens.css: light theme is missing --${name}`);
  if (!systemLight.has("--" + name)) errors.push(`tokens.css: system light block is missing --${name}`);
}

for (const [key, value] of lightBlock) {
  if (systemLight.get(key) !== value) {
    errors.push(`tokens.css: system light ${key} is "${systemLight.get(key)}", explicit light is "${value}"`);
  }
}
for (const key of systemLight.keys()) {
  if (!lightBlock.has(key)) errors.push(`tokens.css: system light defines ${key} but explicit light does not`);
}

/* Raw colour literals are only allowed in tokens.css. */
const colourLiteral = /(#[0-9a-f]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\()/gi;
for (const m of kit.matchAll(colourLiteral)) {
  const line = kit.slice(0, m.index).split("\n").length;
  errors.push(`kit.css:${line}: raw colour "${m[0]}" — use a token`);
}

/* Every var(--token) must be declared, including local properties a primitive sets. */
const declared = new Set([...rootBlock.keys()].map(k => k.replace(/^--/, "")));
for (const m of kit.matchAll(/(--[a-z0-9-]+)\s*:/gi)) declared.add(m[1].replace(/^--/, ""));
for (const m of kit.matchAll(/var\(--([a-z0-9-]+)/gi)) {
  if (!declared.has(m[1])) errors.push(`kit.css: var(--${m[1]}) has no token`);
}

/* The method refuses truncation and hidden horizontal overflow. */
for (const [needle, why] of [
  ["text-overflow", "text-overflow truncates content"],
  ["line-clamp", "line-clamp truncates content"],
  ["overflow-x: hidden", "hidden horizontal overflow hides layout bugs"],
  ["overflow-x:hidden", "hidden horizontal overflow hides layout bugs"],
  ["overflow-x: clip", "clipped horizontal overflow hides layout bugs"],
  ["user-scalable=no", "zoom must stay available"],
]) {
  if (kit.includes(needle)) errors.push(`kit.css: ${why} (${needle})`);
}

/* Contrast floors: text 4.5:1, control edges 3:1, state text on its soft surface 4.5:1. */
function hex(css, name) {
  const v = rootBlock.get(`--${name}`) || "";
  const m = v.match(/^#([0-9a-f]{6})$/i);
  return m ? m[1] : null;
}
function lum(h) {
  const c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function checkPair(theme, fg, bg, floor) {
  const a = hex(tokens, fg), b = hex(tokens, bg);
  if (!a || !b) return;
  const r = ratio(a, b);
  if (r < floor) errors.push(`tokens.css (${theme}): --${fg} on --${bg} is ${r.toFixed(2)}:1, needs ${floor}:1`);
}

for (const [theme, names] of [
  ["dark", ["color-text", "color-text-secondary", "color-text-muted", "color-accent"]],
  ["light", ["color-text", "color-text-secondary", "color-text-muted", "color-accent"]],
]) {
  const saved = new Map(rootBlock);
  if (theme === "light") {
    for (const [k, v] of lightBlock) rootBlock.set(k, v);
  }
  for (const fg of names) {
    checkPair(theme, fg, "color-bg", 4.5);
    checkPair(theme, fg, "color-surface", 4.5);
  }
  checkPair(theme, "color-accent-ink", "color-accent", 4.5);
  checkPair(theme, "color-accent-soft-text", "color-accent-soft", 4.5);
  checkPair(theme, "color-border-control", "color-surface", 3);
  checkPair(theme, "color-border-control", "color-bg", 3);
  checkPair(theme, "color-danger", "color-danger-soft", 4.5);
  checkPair(theme, "color-success", "color-success-soft", 4.5);
  checkPair(theme, "color-warning", "color-warning-soft", 4.5);
  checkPair(theme, "color-info", "color-info-soft", 4.5);
  rootBlock.clear();
  for (const [k, v] of saved) rootBlock.set(k, v);
}

if (errors.length) {
  console.error(`design/check: ${errors.length} problem(s)`);
  for (const e of errors) console.error(" - " + e);
  process.exit(1);
}
console.log("design/check: tokens, themes, contrast, kit and truncation guards OK");
