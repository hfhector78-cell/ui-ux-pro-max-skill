# Changelog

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
