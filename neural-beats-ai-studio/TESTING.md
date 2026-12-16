# Testing

| Befehl | Prüft |
|---|---|
| `npm test` | Vitest (61 Tests): RNG, Theorie, Generator, Sequencer, Validierung, WAV; Phase 2: DNA-Wirkung je Regler, Fusion, Lock/Regeneration, Aktions-Sanitizing, lokaler Producer, Analyse; Backend gegen Fake-Upstream (Schlüssel-Leck, Filter, Fehlerfälle, Limits) |
| `npm run typecheck` | TypeScript strict |
| `npm run build` | Typecheck + Vite-Build |
| `npm run test:audio` | Headless Chromium: Offline-Render aller Genres (kein NaN, kein Clipping > 0.99, RMS > 0.01, reproduzierbar), Echtzeit-Play (Signal am Master, Playhead, Stop-Stille), Step-Toggle + Undo; Track Lock über „Neuer Beat“; KI Producer lokal und über Backend (Fake-Upstream, Schlüssel nicht im Browser-Request); DNA/Fusion-Renders; Varianten |

Nicht getestet: echte Claude-API (kein Schlüssel/Netz in der Testumgebung).

Nicht automatisiert: Hörqualität, MIDI-Hardware, andere Browser.
