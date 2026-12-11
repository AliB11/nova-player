# Review of reference players — what Nova 2.0 takes and refuses

Reviewed patterns: Poweramp, Musicolet, Pulsar, VLC, AIMP, Spotify, Apple Music, MusicBee, Foobar2000.
The test for every pattern: does it help one of the jobs in `design/README.md`, and can it work offline on phone, web, and desktop?

| Reference | Pattern worth having | Decision |
|---|---|---|
| Poweramp | Folder hierarchy, queue, EQ, visualizer, per-track info, dense settings | Take folders, queue, EQ; keep density opt-in, not the default |
| Musicolet | Multiple queues, two folder modes, multi-select and batch actions, quick search, fully offline | Take one first-class queue, multi-select, search, offline; multiple queues wait for 2.1 |
| Pulsar | Library tabs (album/artist/folder), smart lists, sleep timer, tag editor | Take tabs, smart lists, sleep timer; tag writing is out of scope |
| VLC | Sources and folder browsing, visible playback | Take source concept and folders |
| AIMP | Playlist tabs, queue, DSP controls | Take queue manager; skip the desktop-console look |
| Spotify | Persistent mini-player, full-screen Now Playing, Home shelves, queue, quick context switch | Backbone of the shell |
| Apple Music | Album/artist/playlist pages with large art, calm typography | Take the content-first hierarchy; reject light-only default |
| MusicBee | Desktop sidebar, now-playing bar, column browser | Take sidebar + player bar; skip column browser |
| Foobar2000 | Queue manager and keyboard-first control | Take keyboard alternatives and queue editing |

## What the review changed in the plan

1. **Queue is a first-class object**, not a mutation of the library. Next/Prev follow the context the person started (playlist, album, artist, folder, search, smart list).
2. **Playlists need a real index and editor**: list, rename, delete, duplicate, reorder, add/remove, missing-track repair.
3. **Files are a source, not a hidden side effect**: local/imported/device sources, storage use, missing/duplicates, M3U.
4. **The mini-player is permanent**; opening a page never hides the current track.
5. **Multi-select is standard**: long-press on touch, Ctrl/Cmd-click and checkboxes on desktop, with batch Play/Queue/Add/Remove.
6. **Search is global** and normalizes Persian letter variants (`ی/ي`, `ک/ك`) and digits.
7. **The visualizer is a destination**, not the background. Three presets, quality budgets, pauses when hidden.
8. **No pattern is copied as decoration.** Every adopted pattern must answer a job on the jobs map.

## Explicitly not in 2.0

- Multiple simultaneous queues (Musicolet) — one queue plus context and history first.
- Tag writing / metadata editor (Pulsar) — reading tags stays; writing is a separate project.
- Android Auto, Chromecast, Assistant browsing — these require a MediaBrowserService/Media3 host, not a WebView service. The notification/lock-screen session is in scope; Android Auto is not.
- Streaming, accounts, cloud sync.
- Custom themes and accent pickers.
