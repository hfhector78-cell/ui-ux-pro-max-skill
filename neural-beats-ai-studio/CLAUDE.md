# CLAUDE.md – Neural Beats AI Studio

Projektkontext für Claude Code. Dieses Verzeichnis ist ein eigenständiges Vite/React/TS-Projekt innerhalb des Repos.

- Befehle: `npm run dev | test | typecheck | build | test:audio`
- `src/core/` = reine, testbare Logik (kein DOM/Audio): Modell, Generator, Sequencer-Logik, Validierung.
- `src/audio/` = Web-Audio (Synthese, Graph, Transport, Offline-Render, WAV).
- `src/ui/` = React-UI. Audio-Zustand liegt NICHT im React-State; der Transport liest das Projekt über eine Ref.
- Regeln: keine Fake-Funktionen; Tests wirklich ausführen; KI-/Importdaten immer durch `validateProject`; API-Schlüssel nur im Backend; keine unnötigen Abhängigkeiten; neue Genres über `registerGenre`.
- KI-Änderungen laufen NUR über `sanitizeActions` → `applyActions` (Locks!). Neue Aktionstypen in `actions.ts`, `server/index.mjs` (ALLOWED + Prompt) und Tests ergänzen.
- Mixer-/Sample-Änderungen: Werte neuer Kanäle sofort setzen (nicht rampen); neue Effektstufen in `AudioGraph.wire` einhängen und im Smoke-Test messen.
- Song/Export: Ereignisse immer über `collectEvents`/`eventsForSongStep` (eine Quelle für Wiedergabe, Render, MIDI). Neue Automations-Parameter brauchen einen eigenen Gain-Knoten (sync() überschreibt Fader/Cutoff) und einen Messtest im Smoke-Test.
- Desktop: `desktop/` (Electron, eigenes package.json; `lib.cjs` rein/testbar). Änderungen dort mit `desktop/smoke.mjs` prüfen.
- Backend: `npm run server`; `.env` nie committen.
- Nach Änderungen an Audio-Code: `npm run test:audio` (Pegel, Clipping, Reproduzierbarkeit).
