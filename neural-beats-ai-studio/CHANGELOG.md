# Changelog

## 0.2.0 – Phase 2: AI Producer
- Node-Backend (`server/index.mjs`, ohne Abhängigkeiten): `/api/health`, `/api/producer`; Schlüssel nur serverseitig, Rate-Limit, Größenlimit, Aktionsfilter, generische Fehler.
- Aktionsprotokoll (`core/actions.ts`) mit Sanitizing; Locks werden strikt respektiert; ein Aktionsbatch = ein Undo-Schritt.
- Lokaler Producer (Offline) + regelbasierte Analyse; Badges „Claude“/„Lokal“.
- Beat DNA (12 Regler), Genre Fusion (gewichtet), neues Genre Oriental, Seeds, Track Lock, Einzelspur-Regeneration, 4 Varianten.
- Projektmodell erweitert (`dna`, `fusion`, `progression`, `locked`, `engine: 'ai'`); alte Autosaves bleiben ladbar (Defaults).
- Tests: 61 Unit-/Backend-Tests; Smoke-Test deckt Lock, Chat (lokal + Fake-Claude), DNA/Fusion-Render ab.

## 0.1.0 – Phase 1: Core Beat Engine
- Erste lauffähige Version: Audio-Engine, Synthese, Sequencer, lokaler seed-basierter Generator (10 Genres), UI, Undo/Redo, Autosave, Projekt-Import/Export, WAV-Export.
