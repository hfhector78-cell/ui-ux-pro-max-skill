# Architektur

```
src/core/    types, rng (seeded), theory, genres (Registry), generator, sequencer (pure), validate, storage
src/audio/   voices (Synthese), graph (Mixer/Master), transport (Echtzeit), offline (Render), wav
src/ui/      App, Sequencer, Inspector, Meter, useHistory
```

## Technische Entscheidungen

| Entscheidung | Begründung |
|---|---|
| Rohes Web Audio statt Tone.js | Weniger Abhängigkeiten (Vorgabe), volle Kontrolle über Scheduling/Offline-Render; Tone.js bleibt später optional. |
| Lookahead-Scheduler (25 ms Tick, 120 ms Vorlauf) | Startzeiten liegen auf der Audio-Uhr → stabil, kein setTimeout-Jitter im Klang. Sample-genau im Rahmen der WebAudio-Planung. |
| `eventsForStep` als reine Funktion | Echtzeit und Offline-Render nutzen identische Logik; vollständig unit-testbar. |
| Probability über `hash01(seed, step, spur)` | Deterministisch → reproduzierbare Renders, kein Math.random im Audiopfad. |
| Pro-Spur-Steplänge + globaler Step-Zähler | Polymeter/Polyrhythmen ohne Sonderfall. Swing hängt an der globalen Parität. |
| Pro-Spur-RNG-Ströme im Generator | Änderung/Regeneration einer Spur verschiebt andere nicht (Basis für Track Lock, Phase 2). |
| Genres als Daten (`GenreProfile`) | Modular erweiterbar; Patterns in 16-Zeichen-Notation mit Wahrscheinlichkeiten. |
| `validateProject` an jeder Vertrauensgrenze | Autosave, Import und spätere KI-Ausgaben werden geklemmt/bereinigt (Schutz vor extremen Parametern). |
| Autosave in IndexedDB | Vorgabe; Fehler (z. B. Privatmodus) werden still gemeldet. |
| Master: Kompressor + Soft-Clip | Verhindert Clipping nachweislich (Smoke-Test), ist aber kein True-Peak-Limiter. |
| Rauschen aus eigenem LCG | Offline-Render bleibt (bis auf ~1e-5 Float-Rauschen des Kompressors) reproduzierbar. |

## Vorbereitung für später

- **Phase 2:** `server/` (Node) proxyt Claude-API; Antworten sind JSON im `Project`-Schema und laufen durch `validateProject`. `Project.engine` unterscheidet `local | manual` (+ später `ai`).
- **Desktop/VST3:** `core/` ist DOM-frei und kann in Electron/Tauri bzw. einen JUCE-/WASM-Host wandern; Audio-Voices sind austauschbar.
- **AudioWorklets:** bisher nicht nötig (alle Voices nutzen native Nodes); für Time-Stretch/Pitch-Shift (Phase 3) vorgesehen.
