# Nova Player — design direction and kit

> Source of truth for the visual language. `AGENTS.md` routes every UI change here.
> Owner decisions are recorded with their date and the owner's words.

## The subject and the job

Nova is a private, offline-first music player for Persian-speaking people on Android, the web, and Windows. The app's one job is to get someone to their music quickly, then stay out of the way.

The direction is **Observatory**: the calm instrument you use at night, not a poster of space. Album art is the sky. The app is the brass frame around it. That gives the product a face without putting a galaxy behind every list.

Audience: people with a few hundred to ten thousand local tracks; phone first, desktop second. The app must work with one hand, in RTL, with no network, and with long Persian titles that wrap.

## Owner decisions

- **2026-12-11 — direction:** «رصدخانه — تیره و آرام (پیشنهادی)». Owner chose the dark, calm, album-art-led direction over the light editorial and dense studio-console alternatives.
- **2026-12-11 — theme:** «تیره پیش‌فرض + روشن (پیشنهادی)» — two token sets, system preference with a manual override.
- **2026-12-11 — visualizer:** «حالت مستقل Visuals با ۳ پریست (پیشنهادی)» — full-screen mode, not the shell background.
- **2026-12-11 — scope:** «تحول کامل (پیشنهادی)» — new shell, routes, queue, playlists, files, MediaSession; still shipped as one HTML file per platform.
- Owner's brief, in their words: «از طراحی و ساختارش خوشم نیومده… میخوام حرفه‌ای بشه… مدیریت فایل و پلی لیست درست بشه… بهترین پلیرها رو بازبینی کنی.» The jobs map and reference review answer that brief.

## The jobs map

| The job, in the person's words | Screen | The screen's one question | Primary action |
|---|---|---|---|
| «همین حالا چیزی گوش کنم» | Home | What should I continue? | Continue / Play |
| «کتابخانه‌ام را ببینم» | Library: Songs, Albums, Artists, Folders | What is here? | Play an item |
| «یک آهنگ پیدا کنم» | Search | Where is it? | Play a result |
| «فایل اضافه یا مدیریت کنم» | Files | What is available? | Add files / Scan |
| «پلی‌لیست بسازم یا ویرایش کنم» | Playlists, Playlist | What belongs in it? | Play / Edit |
| «صف را کنترل کنم» | Queue | What is next? | Reorder / Play next |
| «پخش را کنترل کنم» | Now Playing | What is playing? | Play / Pause / Seek |
| «متن ترانه ببینم» | Lyrics sheet | What are the words? | Fetch / Seek |
| «صدا و ظاهر را تنظیم کنم» | Settings | How should it behave? | Change a setting |
| «فقط تماشا کنم» | Visuals | What does the music look like? | Choose a preset |

A screen without a job is cut. A job without a screen is a gap. Every screen carries empty, loading, error, permission, and missing states.

## Direction: Observatory

**One palette per theme, two themes.** The background is ink with a warm neutral step; surfaces are flat; hairlines are quiet. The only saturated colour in the chrome is the amber action accent. Album art is the only place colour arrives from the content. Status colours report only; they never mean "press".

**Type.** One family: Vazirmatn, bundled locally (SIL OFL). The Persian UI needs one family with a real Persian rhythm, not a Latin face with an Arabic fallback. Sizes are fixed, not fluid; body text is 16px on phones; times and counts are tabular.

**Layout.** Desktop: a 240px sidebar, a content column capped at 1120px, and one player bar across the bottom. Phone: a top bar, five bottom destinations, and the same player bar above them. The player is always visible; browsing never hides the current track.

**Surfaces.** Flat surfaces, one border, one radius family. No glass, no backdrop blur, no decorative gradients, no glow. The visualizer is a separate route.

**Identity.** One mark: a four-point star carried by a single orbit (`static/nova-mark.svg`). It is the same mark in the header, favicon, PWA icon, Android launcher, and Windows icon. The mark is amber on ink; the orbit is quiet.

## Palette (tokens.css)

| Role | Dark | Light | Why |
|---|---|---|---|
| background | `#0b0d12` | `#f4f5f7` | ink, not pure black; daylight paper, not cream |
| surface | `#141821` | `#ffffff` | one step above the page |
| raised | `#1b202b` | `#f0f2f6` | the only nesting step |
| text | `#f4f6fa` | `#141821` | high contrast in both |
| secondary | `#bac2ce` | `#495260` | metadata without whisper |
| muted | `#939cad` | `#5f6876` | still ≥ 4.5:1 |
| border | `#262d39` | `#e1e5eb` | grouping hairline |
| control border | `#6a768c` | `#7d889b` | 3:1 control edge |
| accent | `#e8a33d` | `#8f4e00` | brass, acts; the only action colour |
| accent ink | `#241703` | `#ffffff` | readable on the accent |
| danger | `#f07a82` | `#b4232e` | destructive only |
| success | `#5ad39a` | `#1e7a4d` | status only |
| warning | `#ebc35a` | `#8a5a00` | status only |
| info | `#8fb8ff` | `#255ea8` | status only |

The accent's hue stays in the brass band in both sets. Washes (`--color-accent-soft`) are measured against their text. `design/check.mjs` verifies the light block is duplicated exactly for the system-preference path, and every required token exists in both sets.

**Why not the current cosmic palette:** cyan/violet/pink on near-black made every surface a glow, the active nav was the accent, and the content could not be the brightest thing. The new chrome spends saturation in one place: the action.

## Type and tokens

- `--font-ui`: Vazirmatn, bundled; no CDN, no network dependency.
- Sizes: 12 caption, 13 meta, 16 body, 17 body-lg, 20 title-sm, 24 title, 28 display, 32 display-lg.
- Weights: 400/500/600/700; hierarchy only, never a second signal for state.
- Line heights: 1.5 caption, 1.75 body (Persian), 1.4 titles.
- Spacing: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- Radii: 8 controls, 12 lists/cards, 16 dialogs/hero art, 24 sheets, pill for tags only.
- Controls: 32 small segmented, 40 medium, 44 touch target; icons 16/20/24, stroke 1.75.
- Motion: 140/180/240ms, standard easing; reduced motion collapses all of it.
- Z: base 0, sticky 10, player 30, nav 40, sheet 60, dialog 70, toast 90 (native dialogs use the top layer).
- Layout: sidebar 240, content 1120, player 76, bottom nav 64.

## Component roles

- **Primary button:** one per group; amber fill, ink label. Play is the only persistent primary in the player.
- **Secondary:** a real action; raised surface with a control border. Cancel is always secondary.
- **Danger:** the secondary's twin in the danger colour; destructive confirmation is never primary.
- **Icon button:** 44×44, icon and an `aria-label`; no visible label inside it.
- **Quiet:** only icon buttons and panel-head toggles; never text navigation.
- **Segmented:** short names only (theme, density). A choice that needs explaining is a radio list, not a segment.
- **Tabs:** library scope; current tab neutral, never amber.
- **Rows:** one list panel; 64px rows, 48px art, wrapping titles, tabular duration. Current row gets a neutral raised surface and an accent playing mark, not a coloured bar.
- **Dialogs/sheets:** native `<dialog>`; close button in the head; initial focus set before `showModal`; Escape and backdrop close unless the action is destructive-in-progress.
- **Toasts:** polite, non-focusing, above the player.
- **Empty:** an invitation to the next action, in the populated typography but without a count or badge.

## Owner review and gates

1. **Artboards** (`design/artboards/`) are built from these tokens and open without a build. They show Home, Library, Now Playing, Files, Playlist, Settings in dark and light at phone and desktop widths.
2. The owner judges the look at the artboard preview; the design gate. No screen rewrite starts before that approval.
3. The final release gets the screenshot critique at 320/360/390/768/1440 in both themes, the newcomer walkthrough, and the scored audit. P0/P1 findings block release.

## Departures from the method

No glass, no decorative gradients, no truncation of user text, no zoom lock, no emoji icons. Two deliberate choices outside the defaults are recorded here because they govern every future screen:

- **Album art is the only colour source.** The shell stays neutral so covers carry the palette.
- **Android hides the system status bar** (`MainActivity.hideSystemBars`, re-applied in `onWindowFocusChanged`). The app is a full-bleed surface on phones and the time/battery row is intentionally not part of it; on the web, desktop and Windows builds the normal browser/OS chrome stays. If this changes, it changes here first.

## Visuals (2.2)

The visualizer is a content surface, not chrome. Each preset is a composed scene — deep sky, orbital grid, black hole accretion disk and lensing, dust, spectrum corona, waveform and core — and owns its palette (amber, gold, cyan, violet). The stage stays dark in the light theme, like a projection screen; the badge and header use the normal shell tokens so contrast and focus remain predictable. Fullscreen is a stage action, never a page action.

## What is not part of this kit

- The visualizer palettes: they are content, not chrome. The literal colours are declared once as `--viz-*` tokens in `tokens.css` and read at boot by `loadVizTokens()`, so a palette change is a token change; they never leak into shell components.
- The download page: it uses the same tokens for colour and type but has its own layout; it must not invent a second palette.
- Third-party surfaces: none in the app.
