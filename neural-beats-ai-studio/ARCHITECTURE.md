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

## Phase 2

```
core/profile.ts      ResolvedProfile, blendProfiles (Fusion), applyDna
core/generator.ts    Profil → Spuren; DNA-Postprocessing; keep/kickOverride für Teil-Regeneration
core/regenerate.ts   Lock-respektierende (Teil-)Regeneration, Varianten
core/actions.ts      Aktionsprotokoll: sanitizeActions + applyActions
core/localProducer.ts, analyze.ts, summary.ts
server/index.mjs     Node-Backend (Proxy zur Claude Messages API)
ui/ai.ts, ProducerPanel.tsx, GeneratorPanel.tsx
```

| Entscheidung | Begründung |
|---|---|
| KI liefert **Aktionen**, nicht Projekte/Audio | Kleine, validierbare, undo-bare Änderungen; Locks lassen sich zentral erzwingen; Rechenarbeit/Musiktheorie bleibt in der deterministischen Engine. |
| Locks in `regenerate`/`applyActions` erzwungen, nicht im Prompt | Prompt ist nur eine Bitte; die Garantie kommt aus dem Code (getestet). |
| Teil-Regeneration behält Tonart/Tempo/Progression | Neue Spuren müssen zu gesperrten passen. Bass folgt der vorhandenen Kick (`kickOverride`). |
| DNA neutral bei 50 (Identität) | Bestehende Seeds bleiben reproduzierbar; Regler sind relativ zum Genre-Profil. |
| Fusion mischt Wahrscheinlichkeiten statt Patterns zu schneiden | Ergibt eigenständige Muster; einzelne Genres in der Mischung bleiben erkennbar. |
| Backend ohne Framework/SDK (`node:http` + `fetch`) | Keine unnötigen Abhängigkeiten; kleine Angriffsfläche; Upstream-URL konfigurierbar (Tests). |
| Doppelte Validierung (Server filtert Typen, Client `sanitizeActions`) | Server wird nicht blind vertraut; Modellausgabe ist untrusted. |
| Projektdaten im Prompt als „Daten“ markiert | Mindert Prompt-Injection über Spurnamen etc.; Aktionen werden ohnehin hart gefiltert. |

## Phase 3

```
audio/graph.ts      Kanalzug + Returns + Metering (ersetzt den einfachen Graph)
audio/samples.ts    Laufzeit-Puffer (AudioBuffer sind kontextunabhängig → Echtzeit = Offline)
core/dsp.ts, sampleAnalysis.ts, chords.ts, record.ts, midi.ts   reine, getestete Logik
ui/dsp.worker.ts + dspClient.ts   rechenintensive DSP im Web Worker (Fallback Hauptthread)
ui/PianoRoll, Pads, SampleStudio, Mixer, useMidi, useSampleLibrary
```

| Entscheidung | Begründung |
|---|---|
| Inaktive Effektstufen werden aus der Kette abgehängt (`wire`) | Echter Bypass: keine Latenz-/Phasenunterschiede (Chrome-Kompressor hat ~6 ms Vorlauf), weniger CPU. |
| Neue Kanäle setzen Werte sofort statt zu rampen | Sonst leckt Audio in der Einschwingzeit (Bug im Smoke-Test gefunden). |
| Sidechain als Gain-Automation getriggert aus `trigger()` | Funktioniert deterministisch auch im Offline-Render; kein Audio-Routing der Kick nötig (Kick darf stumm sein). |
| Sample-Slices = ein Track + `slices[]`, Slice über `note − 36` | 16 Pads ohne 16 Spuren; Pads, Sequencer und Aufnahme nutzen denselben Mechanismus wie Tonhöhen. |
| Pads referenzieren Spuren (nicht Voices) | Pad-Treffer laufen durch Mixer/Locks und lassen sich 1:1 in den Sequencer aufnehmen. |
| Akkorde als `Step.extra`-Intervalle | Polyphonie ohne Modellumbau; Sequencer expandiert zu Noten (Lautstärke ∝ 1/√n). |
| Aufnahmeposition aus Scheduler-Historie − Ausgabelatenz | Treffer landen dort, wo der Spieler sie gehört hat, nicht wo der Scheduler schon war (Lookahead). |
| WSOLA mit gemeinsamer Ausrichtung über alle Kanäle | Stereobild bleibt erhalten. Pitch = Resampling + Stretch. |
| Tempo-Prior bei der BPM-Erkennung | Löst Oktavfehler (70 vs. 140), dokumentiert als Heuristik. |
| Samples in IndexedDB als 16-Bit-WAV | Einfach, portabel, wiederverwendet den WAV-Encoder; kein eigenes Format. |

## Vorbereitung für später

- **Phase 2:** `server/` (Node) proxyt Claude-API; Antworten sind JSON im `Project`-Schema und laufen durch `validateProject`. `Project.engine` unterscheidet `local | manual` (+ später `ai`).
- **Desktop/VST3:** `core/` ist DOM-frei und kann in Electron/Tauri bzw. einen JUCE-/WASM-Host wandern; Audio-Voices sind austauschbar.
- **AudioWorklets:** bisher nicht nötig (alle Voices nutzen native Nodes); für Time-Stretch/Pitch-Shift (Phase 3) vorgesehen.
