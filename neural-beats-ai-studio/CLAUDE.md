# CLAUDE.md – Neural Beats AI Studio

Projektkontext für Claude Code. Dieses Verzeichnis ist ein eigenständiges Vite/React/TS-Projekt innerhalb des Repos.

- Befehle: `npm run dev | test | typecheck | build | test:audio`
- `src/core/` = reine, testbare Logik (kein DOM/Audio): Modell, Generator, Sequencer-Logik, Validierung.
- `src/audio/` = Web-Audio (Synthese, Graph, Transport, Offline-Render, WAV).
- `src/ui/` = React-UI. Audio-Zustand liegt NICHT im React-State; der Transport liest das Projekt über eine Ref.
- Regeln: keine Fake-Funktionen; Tests wirklich ausführen; KI-/Importdaten immer durch `validateProject`; API-Schlüssel nur im Backend; keine unnötigen Abhängigkeiten; neue Genres über `registerGenre`.
- Nach Änderungen an Audio-Code: `npm run test:audio` (Pegel, Clipping, Reproduzierbarkeit).
