# Testing

| Befehl | Prüft |
|---|---|
| `npm test` | Vitest: RNG, Theorie, Generator (alle Genres, Seeds, Tonart, Längen), Sequencer (Swing, Ratchet, Probability, Polymeter, Micro), Validierung, WAV-Header |
| `npm run typecheck` | TypeScript strict |
| `npm run build` | Typecheck + Vite-Build |
| `npm run test:audio` | Headless Chromium: Offline-Render aller Genres (kein NaN, kein Clipping > 0.99, RMS > 0.01, reproduzierbar), Echtzeit-Play (Signal am Master, Playhead, Stop-Stille), Step-Toggle + Undo |

Nicht automatisiert: Hörqualität, MIDI-Hardware, andere Browser.
