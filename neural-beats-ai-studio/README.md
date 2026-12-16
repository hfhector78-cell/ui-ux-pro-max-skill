# NEURAL BEATS AI STUDIO

KI-gestützte, vollständig editierbare Beatmaschine / generative DAW im Browser.
**Stand: Phase 1 – Core Beat Engine (lauffähig).** Siehe [ROADMAP.md](ROADMAP.md).

## Schnellstart

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Unit-Tests (Vitest)
npm run build      # Typecheck + Produktions-Build
npm run test:audio # Audio-Smoke-Test in headless Chromium (Playwright nötig)
```

## Was in Phase 1 funktioniert

- Echtzeit-Audio-Engine (Web Audio API, Lookahead-Scheduler auf der Audio-Uhr)
- Synthetisierte Drums (Kick, Snare, Clap, Closed/Open Hat, Perc), 808-/Sub-/Saw-Bass, Pluck/Keys(FM)/Pad
- Multitrack-Step-Sequencer: 16/32/64/128 Steps, Polymeter-fähiges Datenmodell, Swing 50–75 %, BPM 40–300, Tap Tempo
- Pro Step: Velocity, Probability, Microtiming, Ratchets (1–4×), Notenhöhe & -länge (Bass/Melodie)
- Pro Spur: Lautstärke, Pan, Mute/Solo, Stimmung, Decay, Sättigung
- **Lokale regelbasierte Beat-Engine** (ohne KI-Modell), seed-reproduzierbar, 10 Genres (modular erweiterbar)
- Undo/Redo (Strg+Z / Strg+Y), Autosave (IndexedDB), Projekt als JSON speichern/laden (validiert)
- Offline-Rendering → WAV-Export (16 Bit)
- Master-Bus mit Kompressor + Soft-Clip-Ceiling, echte Pegel-/Wellenformanzeige

## Ehrliche Einschränkungen

- Die „KI“ ist in Phase 1 **nicht vorhanden**; die Anzeige „Engine: Lokal (regelbasiert)“ ist korrekt. Claude-API folgt in Phase 2 über ein Backend (Schlüssel nie im Frontend).
- Die Klangerzeugung ist **parametrische Synthese**, keine neuronale Audio-KI.
- Der Master-Bus ist kein echter Look-ahead-Limiter (Kompressor + Soft-Clip).
- Bass und Melodie sind monophon; Akkordeditor/Piano Roll folgen in Phase 3.
- Noch nicht umgesetzt: MPC-Pads, Mixer-Effekte, Sample Studio, Arrangement, MIDI, MP3/MIDI/Stem-Export, Beginner-/Pro-Modus.
- Klangqualität wurde messtechnisch (Pegel, Clipping, NaN, Reproduzierbarkeit), aber nicht per Gehör beurteilt.
