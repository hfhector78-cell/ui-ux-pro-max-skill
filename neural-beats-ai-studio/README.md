# NEURAL BEATS AI STUDIO

KI-gestützte, vollständig editierbare Beatmaschine / generative DAW im Browser.
**Stand: Phase 3 – Professional Studio (lauffähig, Phasen 1–2 enthalten).** Siehe [ROADMAP.md](ROADMAP.md).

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

## Was in Phase 3 dazukam

Fünf Ansichten (Umschalter über dem Raster): **Step Sequencer · Piano Roll · MPC Pads · Sample Studio · Mixer**.

- **Piano Roll** (Bass/Melodie): Noten setzen/ziehen/verlängern/löschen, Skalen- und Grundton-Hervorhebung, Oktavfenster, **Akkordeditor** (Dreiklänge, 7er, sus, power …), „Harmonisieren“ (diatonisch), „Akkorde aus Progression“, Quantisieren. Akkorde sind echte Zusatztöne (`Step.extra`) und werden vom Sequencer gespielt.
- **MPC Pads:** 16 Pads (Maus/Touch/Tastatur Z-X-C-V … 1-2-3-4), frei auf Spuren oder Samples belegbar, **Echtzeitaufnahme** mit Ausgabelatenz-Korrektur und optionaler Quantisierung (sonst Microtiming), **MIDI-Eingang** (Web MIDI; Noten 36–51 = Pads, andere Noten spielen die gewählte Melodie-/Bass-Spur).
- **Sample Studio:** WAV/MP3-Import (Datei oder Drag & Drop), Waveform mit Auswahl, Trim, Reverse, Normalize, Fades, **Pitch Shift und Time Stretch (WSOLA, im Web Worker)**, Loop-Punkte, **Transientenerkennung**, **BPM-Erkennung** und **Tonarterkennung mit Konfidenzanzeige**, **Chop** (aus Transienten oder gleiche Teile → Pads 1–16), Bibliothek mit Suche und Favoriten (IndexedDB), „Beat als Sample rendern“. Sample-Spuren laufen im Sequencer und Mixer wie alle anderen.
- **Mixer:** pro Spur Gain, 3-Band-EQ, Hoch-/Tiefpass, Kompressor, Distortion, Limiter, Chorus, Stereobreite, Pan, Fader, **Sidechain-Ducking durch die Kick**, Sends an **Reverb**- und **Delay**-Return (tempo-synchron), Peak/RMS-Pegel je Kanal; Master mit **Frequenzspektrum, Stereo-Korrelation, Clipping-Anzeige** und Kurzzeit-RMS-Lautheit. Inaktive Stufen sind echter Bypass.

## Ehrliche Einschränkungen

- Der Claude-Pfad wurde **nur gegen einen Fake-Upstream getestet** (Protokoll, Schlüsselhandling, Filter, Fehlerfälle). Ein echter Aufruf der Claude-API wurde in dieser Umgebung nicht ausgeführt (kein Schlüssel/Netz). Qualität der Claude-Antworten ist daher ungetestet; das Modell ist per `ANTHROPIC_MODEL` konfigurierbar.
- Claude steuert über Aktionen die **lokale** Engine/den Editor – es erzeugt keine Audiodateien. Musikalische Qualität hängt an Generator und Regeln.
- Der lokale Producer versteht nur feste Schlüsselwörter; „emotionale Piano-Melodie“ o. Ä. wird heuristisch (Wort → DNA/Spur) abgebildet.
- Beat DNA wirkt nur auf neu erzeugte Spuren, nicht rückwirkend auf bestehende.
- Die Klangerzeugung ist **parametrische Synthese**, keine neuronale Audio-KI.
- Der Master-Bus ist kein echter Look-ahead-Limiter (Kompressor + Soft-Clip).
- Piano Roll/Datenmodell: **eine Note pro Step-Position** (monophone Linie) plus Akkord-Zusatztöne; keine überlappenden Einzelnoten gleicher Spur, keine Pitch-Bends/Controller-Lanes.
- **MIDI wurde nicht mit echter Hardware getestet** (nur der Nachrichten-Parser per Unit-Test; Web MIDI braucht Browser-Berechtigung, Firefox/Safari je nach Version nicht unterstützt).
- **Lautheit ist eine RMS-Näherung**, kein ITU-R-BS.1770-LUFS. Das Spektrum ist eine Analyser-FFT (kein Messgerät-Standard).
- **Tonart-/Tempoerkennung sind Heuristiken:** Tempo funktioniert gut bei rhythmischem Material (Prior 70–180 BPM), Tonart braucht tonales Material; Drums/Einzeltöne liefern niedrige Konfidenz (wird angezeigt). Time Stretch/Pitch Shift (WSOLA + lineares Resampling) ist für Loops/Drums/Einzelstimmen brauchbar, bei dichten polyphonen Mixen hörbar artefaktbehaftet.
- Import wird auf 44,1 kHz resampled (Browser-Decoder), WAV-Speicherung 16 Bit. Samples liegen in IndexedDB und sind **nicht in der Projekt-JSON enthalten** – beim Übertragen auf ein anderes Gerät fehlen sie (Sample-Spuren bleiben dann stumm).
- Effektketten haben eine feste Reihenfolge (bypassbar); keine frei sortierbaren Ketten, keine Automation (Phase 4). Reverb ist synthetisch (deterministisches Rauschen), kein gemessener Raum.
- Noch nicht umgesetzt: Arrangement, Automation, MP3/MIDI/Stem-Export, KI-Mixing/Mastering, Beginner-/Pro-Modus.
- Klangqualität (auch Mixer-Effekte, Hall, Chorus, Time Stretch) wurde messtechnisch (Pegel, Clipping, NaN, Reproduzierbarkeit), aber nicht per Gehör beurteilt.
