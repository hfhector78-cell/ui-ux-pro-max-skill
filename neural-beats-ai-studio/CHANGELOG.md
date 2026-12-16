# Changelog

## 0.8.0 – Beat-Finder und produzierter Grundmix
- `core/producerMix.ts`: rollenabhängiger Grundmix für jeden erzeugten Beat (Option `mix:false` für neutrale Regler); Beat DNA verschiebt Sättigung, Hall und Höhen.
- `ui/BeatFinder.tsx`: Genre-Kacheln, Nächster/Vorheriger Beat mit Auto-Play, ⭐ Behalten (Projekt-Preset), sechs Makro-Regler mit Neuerzeugung beim Loslassen.
- Tests: `tests/phase7.test.ts` (5 Fälle), Beat-Finder-Abschnitt in `scripts/ui-smoke.mjs`; bestehende Tests, die einen neutralen Mixer voraussetzten, nutzen `mix:false`.

## 0.7.2 – CI für den Windows-Installer
- `.github/workflows/neural-beats-desktop.yml`: Job `checks` (Typecheck, 151 Unit-Tests, Build; Ubuntu) und Job `windows` (`windows-latest`: `npm run dist:win` → NSIS + portable, Smoke-Test des gepackten `win-unpacked/neural-beats.exe`, Artefakt `neural-beats-windows-unsigned`). Trigger: Push/PR auf `neural-beats-ai-studio/**` und manuell.
- `desktop/smoke.mjs` nutzt das lokal installierte Playwright (`desktop/package.json`, ohne Browser-Download), sonst das der Sandbox.

## 0.7.1 – Desktop-Installer (Linux)
- `desktop/`: electron-builder (Konfiguration in `desktop/package.json`): Ziele AppImage + deb (gebaut), nsis/portable und dmg (konfiguriert, nicht gebaut). `stage.cjs` kopiert `dist/` und `server/` ins Paket; `main.cjs` findet sie über `app.isPackaged`. Icon `desktop/build/icon.png` (aus `public/icon.svg`).
- `desktop/smoke.mjs` testet mit `NB_EXEC=<Programmdatei>` das gepackte Programm (entpacktes Verzeichnis, AppImage, deb): alle drei bestanden.
- Fehler beim Bauen gefunden: ohne `publish: null` brach electron-builder nach dem deb mit `reading 'provider'` ab (Update-Metadaten ohne Publish-Ziel).

## 0.7.0 – Beginner-/Pro-Modus und Preset-Verwaltung
- `core/uiMode.ts`: Modus (nur UI), sichtbare Ansichten, Rückfall auf den Sequencer, Hilfetexte. Modus-Schalter in der Topbar, gespeichert in `localStorage`.
- `core/presets.ts`: Preset-Modell (Patch/Mixer/DNA+Fusion/Projekt), `cleanPreset` (Validierung/Klemmung), `capturePreset`, `applyPreset` (Locks, ein Undo-Schritt), JSON-Export/-Import (Größen-/Anzahl-Limits), Suche, 18 Werks-Presets.
- IndexedDB v3 mit Store `presets` (bestehende Daten bleiben); UI `PresetPanel` + `usePresets`.
- Tests: `tests/phase6.test.ts` (11 Fälle), `scripts/ui-smoke.mjs` (`npm run test:ui`, Chromium). `audio-smoke.mjs` setzt den Pro-Modus vor, weil der Standard jetzt Beginner ist.

## 0.6.0 – Electron-Desktop
- `desktop/`: Electron-Hülle (`main.cjs`, `preload.cjs`, `lib.cjs`, Schlüssel-Dialog). Schema `nb://app` serviert `dist/` (Traversal-Schutz, CSP, nosniff), `/api/*` geht an das im Hauptprozess gestartete Backend (`server/index.mjs`, Loopback, zufälliger Port).
- API-Schlüssel: Umgebungsvariable oder per `safeStorage` verschlüsselt (ohne OS-Verschlüsselung wird nichts gespeichert); IPC nur aus dem Dialogfenster.
- Härtung: Sandbox, `contextIsolation`, kein Node im Renderer, keine Fremdnavigation/`window.open` (https → Systembrowser), nur MIDI-Berechtigung, Single-Instance.
- Tests: `tests/desktop.test.ts` (11 Fälle: Traversal, MIME, CSP, URL-Klassifizierung, KeyStore) und `desktop/smoke.mjs` (Playwright `_electron` unter xvfb).
- Fix (vom Unit-Test gefunden): `classifyUrl` verglich `origin`, das bei eigenen Schemata `"null"` ist → Navigation innerhalb der App wäre blockiert worden.

## 0.5.0 – Phase 5: Next Generation
- Sound Designer: `core/synthPatch.ts` (Patch-Modell, `cleanPatch`, Text → Patch mit Regelliste, 6 Wavetables), `audio/synth.ts` (Synth), `audio/soundRender.ts` (Offline-Render), UI-Ansicht „Sound Designer“, Voice `synth` mit `Track.patch` (validiert, gespeichert, MIDI-Export als Perc/Noten).
- Backend: `/api/sound` (Claude liefert nur Parameter; Client klemmt per `cleanPatch`); Prompt `SOUND_PROMPT`.
- Plugin-Architektur `core/plugins.ts` + `AudioGenerator`-Schnittstelle (parametrisch/neuronal); eingebauter parametrischer Anbieter.
- PWA: Manifest, Icon, Service Worker (App-Shell offline); `npm run test:pwa`. Fix (vom Test gefunden): Cache-Treffer scheiterten am `Vary`-Header → `ignoreVary`.
- Doku: DESKTOP_VST3.md (Desktop-/VST3-Bewertung, nichts davon gebaut).
- Tests: 133 Unit-/Backend-Tests (22 neu) + Smoke-Test-Erweiterung (Klangmessungen, UI) + PWA-Smoke.

## 0.4.0 – Phase 4: Advanced Production
- Datenmodell: `Project.arrangement` (Abschnitte mit aktiven Spuren, Pattern-Blöcken, Velocity) und `Project.automation` (Lanes); alte Projekte laden mit leeren Listen. Validierung klemmt/verwirft kaputte Abschnitte und Lanes.
- Song-Modus: `eventsForSongStep`/`collectEvents` (reine Funktionen) für Echtzeit, Offline-Render und MIDI-Export aus einer Quelle; Transport mit Song-Wiedergabe, Loop-Option, Start ab Abschnitt.
- Smart Beat Evolution (`core/evolve.ts`): Variation, Drum-Fills, Build-ups, Arrangement-Vorlagen (Standard/EDM/Kurz), Abschnitts-Evolution; Locks respektiert.
- Automation (`core/automation.ts`, `AudioGraph.scheduleAutomation`): Spur-Lautstärke, Spur-Filter, Master – eigene Gain-Knoten, damit `sync()` sie nicht überschreibt.
- Mix-Analyse (`core/mixAnalysis.ts`): FFT-Bänder, **BS.1770-4-Lautheit mit Gating** (ersetzt die RMS-Näherung im Assistenten), Regeln → Vorschläge, `applySuggestions` (ein Undo-Schritt, Locks).
- Export: MIDI (SMF Typ 1) mit Round-Trip-Leser, ZIP-Writer (stored), Stems, nahtloser Loop (Ausklang gefaltet), MP3 (lamejs, lazy), Backup inkl. Samples; `renderProject` mit Optionen (`song`, `only`).
- KI-Aktionen `arrange` und `evolve` (Backend-Whitelist + Prompt, lokaler Producer erkennt Schlüsselwörter).
- Fix (vom Smoke-Test gefunden): Der Master-Absenken-Vorschlag war bei saturiertem Master-Bus wirkungslos (0,5 dB änderten den Peak nicht) → erster Schritt jetzt −3 dB mit Hinweis zum Neu-Messen.
- Tests: 111 Unit-/Backend-Tests (27 neu); Smoke-Test misst Song-Render, Abschnittsdynamik, Master-/Filter-Automation, Stem-Sidechain, Loop-Länge, MP3-Header/-Größe, MIDI-Header, den Mix-Assistenten im geschlossenen Kreis und testet die UI inkl. aller Download-Formate (ZIP per Python `zipfile`).

## 0.3.0 – Phase 3: Professional Studio
- Mixer-Graph neu: Kanalzug (Gain, EQ, Filter, Kompressor, Distortion, Limiter, Chorus, Stereobreite, Pan, Fader, Sidechain-Duck), Reverb-/Delay-Returns, Kanal- und Master-Metering (Spektrum, Korrelation, Clipping).
- Piano Roll mit Akkordeditor, Pads mit Echtzeitaufnahme und Web MIDI, Sample Studio (Import, Edit, Chop, Analyse, Bibliothek), Sample-Spuren.
- Reine Kern-Module: `dsp` (Normalize/Reverse/Trim/Fade/Resample/WSOLA/Pitch), `sampleAnalysis` (Transienten/BPM/Tonart), `chords`, `record`, `midi`.
- Modell erweitert (`Step.extra`, `Track.mixer/sampleId/slices/loop`, `Project.fx/pads`); Altprojekte laden mit Defaults.
- Fix: Neue Kanäle starteten mit Gain 1 und „leckten“ stumm geschaltete Spuren in den ersten ~50 ms (vom Smoke-Test gefunden).
- Tests: 84 Unit-/Backend-Tests; Smoke-Test misst Sidechain, EQ, Filter, Reverb-Send, Mono-Breite, Extremwerte; testet Piano Roll, Sample-Import/-Edit/-Chop, Aufnahme und Mixer-Meter im Browser.

## 0.2.0 – Phase 2: AI Producer
- Node-Backend (`server/index.mjs`, ohne Abhängigkeiten): `/api/health`, `/api/producer`; Schlüssel nur serverseitig, Rate-Limit, Größenlimit, Aktionsfilter, generische Fehler.
- Aktionsprotokoll (`core/actions.ts`) mit Sanitizing; Locks werden strikt respektiert; ein Aktionsbatch = ein Undo-Schritt.
- Lokaler Producer (Offline) + regelbasierte Analyse; Badges „Claude“/„Lokal“.
- Beat DNA (12 Regler), Genre Fusion (gewichtet), neues Genre Oriental, Seeds, Track Lock, Einzelspur-Regeneration, 4 Varianten.
- Projektmodell erweitert (`dna`, `fusion`, `progression`, `locked`, `engine: 'ai'`); alte Autosaves bleiben ladbar (Defaults).
- Tests: 61 Unit-/Backend-Tests; Smoke-Test deckt Lock, Chat (lokal + Fake-Claude), DNA/Fusion-Render ab.

## 0.1.0 – Phase 1: Core Beat Engine
- Erste lauffähige Version: Audio-Engine, Synthese, Sequencer, lokaler seed-basierter Generator (10 Genres), UI, Undo/Redo, Autosave, Projekt-Import/Export, WAV-Export.
