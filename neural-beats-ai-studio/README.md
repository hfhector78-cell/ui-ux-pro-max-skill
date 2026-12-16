# NEURAL BEATS AI STUDIO

KI-gestützte, vollständig editierbare Beatmaschine / generative DAW im Browser.
**Stand: Phase 2 – AI Producer (lauffähig, Phase 1 enthalten).** Siehe [ROADMAP.md](ROADMAP.md).

## Schnellstart

```bash
npm install
npm run dev        # http://localhost:5173 (Frontend)
npm run server     # optional: Node-Backend für Claude (Port 8787, Schlüssel in .env)
npm test           # Unit- und Backend-Tests (Vitest)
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

## Was in Phase 2 dazukam

- **KI Producer (Chat):** natürliche Texteingabe → strukturierte Aktionen (`generate`, `set_dna`, `set_params`, `set_track`, `set_steps`, `humanize`). Jede Änderung ist **ein Undo-Schritt**.
  - **Claude-Pfad:** Browser → `/api/producer` (Node-Backend) → Claude Messages API. Der Schlüssel (`ANTHROPIC_API_KEY` in `.env`, siehe `.env.example`) liegt nur im Backend; Antworten werden serverseitig gefiltert und clientseitig erneut validiert/geklemmt.
  - **Lokaler Pfad (Offline):** regelbasierter Parser mit festem deutschen/englischen Wortschatz – **kein Sprachmodell**. Greift automatisch, wenn kein Schlüssel/Backend da ist oder per Schalter „Nur lokal“.
  - Jede Antwort trägt ein Badge **Claude** oder **Lokal**; die Engine-Anzeige oben nennt die Herkunft.
  - Analyse („Analysiere meinen Beat“): regelbasierte Befunde aus den Notendaten (Backbeat, Kick/Bass, Monotonie, Tonart …).
- **Beat DNA:** 12 Regler (0–100 %, 50 = neutral) mit nachweisbarer Wirkung auf Tempo, Dichte, Ghost-Notes, Rolls, Skala, Melodiedichte/-länge, Swing, Sättigung, Timing-/Velocity-Humanisierung u. a. (durch Tests abgesichert).
- **Genre Fusion:** beliebig gewichtete Genres (z. B. 50 % Trap / 30 % Techno / 20 % Oriental). Drum-Wahrscheinlichkeiten werden gemittelt, Bass-/Melodiecharakter, Skala und Akkordfolge gewichtet gezogen. Neues Genre „Oriental“ (Phrygisch-Dominant).
- **Track Lock & Regeneration:** 🔒 pro Spur – gesperrte Spuren ändern weder Generator noch KI; ↻ erzeugt eine einzelne Spur neu (Tonart/Tempo/Akkordfolge bleiben, Bass folgt der vorhandenen Kick). **Seeds** machen alles reproduzierbar. **4 Varianten** erzeugen, laden, vergleichen.

## Ehrliche Einschränkungen

- Der Claude-Pfad wurde **nur gegen einen Fake-Upstream getestet** (Protokoll, Schlüsselhandling, Filter, Fehlerfälle). Ein echter Aufruf der Claude-API wurde in dieser Umgebung nicht ausgeführt (kein Schlüssel/Netz). Qualität der Claude-Antworten ist daher ungetestet; das Modell ist per `ANTHROPIC_MODEL` konfigurierbar.
- Claude steuert über Aktionen die **lokale** Engine/den Editor – es erzeugt keine Audiodateien. Musikalische Qualität hängt an Generator und Regeln.
- Der lokale Producer versteht nur feste Schlüsselwörter; „emotionale Piano-Melodie“ o. Ä. wird heuristisch (Wort → DNA/Spur) abgebildet.
- Beat DNA wirkt nur auf neu erzeugte Spuren, nicht rückwirkend auf bestehende.
- Die Klangerzeugung ist **parametrische Synthese**, keine neuronale Audio-KI.
- Der Master-Bus ist kein echter Look-ahead-Limiter (Kompressor + Soft-Clip).
- Bass und Melodie sind monophon; Akkordeditor/Piano Roll folgen in Phase 3.
- Noch nicht umgesetzt: MPC-Pads, Mixer-Effekte, Sample Studio, Arrangement, MIDI, MP3/MIDI/Stem-Export, Beginner-/Pro-Modus.
- Klangqualität wurde messtechnisch (Pegel, Clipping, NaN, Reproduzierbarkeit), aber nicht per Gehör beurteilt.
