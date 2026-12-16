# Testing

| Befehl | Prüft |
|---|---|
| `npm test` | Vitest (84 Tests): Phase 3: DSP (Pitch/Stretch/Fades), Transienten-/BPM-/Tonart-Erkennung an synthetischen Signalen, Akkorde, Aufnahme/Quantisierung, MIDI-Parser, Modell-Migration/-Klemmung; davor: RNG, Theorie, Generator, Sequencer, Validierung, WAV; Phase 2: DNA-Wirkung je Regler, Fusion, Lock/Regeneration, Aktions-Sanitizing, lokaler Producer, Analyse; Backend gegen Fake-Upstream (Schlüssel-Leck, Filter, Fehlerfälle, Limits) |
| `npm run typecheck` | TypeScript strict |
| `npm run build` | Typecheck + Vite-Build |
| `npm run test:audio` | Headless Chromium: Offline-Render aller Genres (kein NaN, kein Clipping > 0.99, RMS > 0.01, reproduzierbar), Echtzeit-Play (Signal am Master, Playhead, Stop-Stille), Step-Toggle + Undo; Track Lock über „Neuer Beat“; KI Producer lokal und über Backend (Fake-Upstream, Schlüssel nicht im Browser-Request); DNA/Fusion-Renders; Varianten |

Phase 3 im Smoke-Test: Offline-Messungen (Sidechain-Ducking, EQ +18 dB, Tiefpass, Reverb-Tail, Breite 0 = exakt mono, Extremeinstellungen ohne NaN/Clipping); Piano Roll (Setzen/Akkord/Löschen); Sample-Import (WAV), Normalize/Reverse/Pitch (Länge bleibt), Kopie, Bounce, Chop → Pads, Pad-Aufnahme per Tastatur, Mixer-Pegel/Master-Messwerte.

Nicht getestet: **MIDI-Hardware**, MP3-Decoding, andere Browser, echte Claude-API (kein Schlüssel/Netz in der Testumgebung).

Nicht automatisiert: Hörqualität, MIDI-Hardware, andere Browser.
