# NEURAL BEATS AI STUDIO

KI-gestützte, vollständig editierbare Beatmaschine / generative DAW im Browser.
**Stand: Phase 5 – Next Generation (lauffähig, Phasen 1–4 enthalten; Electron-Desktop-Hülle enthalten, VST3 nur bewertet).** Siehe [ROADMAP.md](ROADMAP.md).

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

## Was in Phase 4 dazukam

Drei neue Ansichten: **Arrangement · KI Mix · Export**.

- **Arrangement:** Timeline aus Abschnitten (Intro, Verse, Pre-Hook, Hook, Chorus, Bridge, Breakdown, Build-up, Drop, Outro) mit 1–8 Takten, Spur-Matrix je Abschnitt, Abschnitts-Velocity, Duplizieren/Verschieben/Löschen. Jeder Abschnitt kann einen eigenen **Pattern-Block** je Spur haben. „Aus Loop Arrangement erstellen“ (Vorlagen Standard/EDM/Kurz) baut daraus einen ganzen Song. **Song-Wiedergabe** (mit Loop-Option, Start per Doppelklick auf einen Abschnitt) nutzt denselben Scheduler wie der Loop.
- **Smart Beat Evolution:** regelbasierte, deterministische Varianten – Betonungen (Downbeat-Kick, Backbeat) bleiben, schwache Zählzeiten variieren (Synkopen, Ghost-Notes, Hat-Ratchets), Melodien bewegen sich nur in Nachbartönen der Skala (erste Note je Takt bleibt), **Drum-Fills im letzten Takt** (Snare-Wirbel, Hat-Rolls, Kick-Pause), **Build-ups** mit Takt für Takt dichter werdendem Snare-Wirbel, Instrumentenwechsel über die Spuraktivität je Abschnitt. Gesperrte Spuren werden nie variiert.
- **Automation:** Lanes für Spur-Lautstärke, Spur-Filter (Cutoff, exponentiell) und Master, mit Kurveneditor (Klick = Punkt, Ziehen, Doppelklick = löschen) und „Filter-Sweep“-Vorlage. Wirkt in Wiedergabe und Export.
- **KI-Mixing/Mastering-Assistent:** misst Master und jede Spur per Offline-Render (Peak, RMS, **Lautheit nach ITU-R BS.1770-4 mit Gating**, 6 Frequenzbänder, Stereo-Korrelation, Clipping) und leitet nach offenen Regeln Vorschläge ab (Kick/Bass-Sidechain, Hochpass gegen Tiefen-Matsch, Pegel-Ausreißer, Mono-Bass, Mono-Kompatibilität, Master-Pegel/-Lautheit). Jeder Vorschlag nennt seine Messwerte, ist abwählbar, wird als **ein Undo-Schritt** angewendet und lässt sich danach von Hand ändern.
- **Export Studio:** WAV, **MP3** (LAME, 128–320 kbit/s), nahtloser **Loop-Export**, **Stems** (ZIP mit WAV je Spur + MIDI), **MIDI** (SMF Typ 1, Drums auf Kanal 10/GM, entspricht dem Klang inkl. Swing, Ratchets, Akkorden), Drum-Pattern als MIDI und WAV, **Backup inkl. Samples** (JSON) und Wiederherstellung. Alle Audio-Exporte rendern offline.
- **KI-Producer:** neue Aktionen `arrange` und `evolve` (Chat: „erstelle ein Arrangement“, „entwickle den Beat weiter“), validiert und über Locks/Undo abgesichert.

## Was in Phase 5 dazukam

- **KI Sound Designer** (Ansicht „Sound Designer“): Beschreibung („Tiefe verzerrte 808“, „Warme analoge Bassline“, „Harte Techno-Kick“, „Metallische Snare“, „Atmosphärischer Synthesizer“, „Düsterer Bell-Sound“, „Cinematic Pad“, „Kurze aggressive Percussion“ …) → **Synthesizer-Parameter**. Der Synth bietet subtraktive Synthese (Sinus/Dreieck/Säge/Rechteck, zweiter Oszillator, Sub), **FM**, **Wavetable** (6 eigene additive Tabellen), Noise-Generator, ADSR, Filter (LP/HP/BP) mit Filterhüllkurve, LFO (Pitch/Filter/Amp), Pitch-Envelope, Portamento/Glide, Sättigung und Verzerrung. Alle Regler sind editierbar; Ergebnis als neue Spur, auf eine Spur anwenden oder als Sample rendern.
- Zwei Quellen, **klar gekennzeichnet**: „Lokale Regel-Engine“ (Archetyp + Modifikatoren, mit Liste der angewendeten Regeln) oder „Claude“ (nur Parameter, über `/api/sound`, client-seitig geklemmt). **Das ist parametrische Synthese, keine neuronale Audioerzeugung.**
- **Schnittstelle für generative Audio-KI:** `AudioGenerator` (`src/core/plugins.ts`) mit `kind: 'parametric' | 'neural'`. Eingebaut ist nur der parametrische Anbieter; **es ist kein neuronales Modell enthalten**, die UI sagt das.
- **Plugin-Architektur:** `registerPlugin({ genres, archetypes, generators })`.
- **PWA / Offline-Installation:** App-Shell wird gecacht, die App startet offline (`npm run test:pwa`).
- **Desktop (Electron):** `desktop/` – `cd desktop && npm install && npm start` (baut das Frontend und öffnet es in einem Fenster). Eigenes Schema `nb://app` (stabile Herkunft → Autosave/Samples bleiben erhalten), das Backend läuft im selben Prozess, der API-Schlüssel kommt aus `ANTHROPIC_API_KEY` oder wird über *Datei → KI-Schlüssel setzen* **verschlüsselt über das Betriebssystem** gespeichert (nie im Renderer). Gehärtet: Sandbox, `contextIsolation`, CSP, keine Fremdnavigation/`window.open`, nur MIDI-Berechtigung. Test: `cd desktop && npm run smoke` (xvfb). **Installer (Linux):** `cd desktop && npm run dist` baut ins Verzeichnis `desktop/release/` ein AppImage und ein `.deb` (je ≈ 90–115 MB, Electron inklusive; `npm run pack` nur den entpackten Ordner). **Windows:** Der Workflow `.github/workflows/neural-beats-desktop.yml` (GitHub Actions, `windows-latest`) baut NSIS-Installer und portable `.exe` (`npm run dist:win`), startet das gepackte Programm im Smoke-Test und legt beide als Artefakt `neural-beats-windows-unsigned` ab (14 Tage). Lokal unter Linux ist der Windows-Build nicht möglich (braucht `wine`). `dist:mac` ist konfiguriert, aber **nicht gebaut** (braucht einen Mac). **Keine Signierung, kein Auto-Update** – unsignierte Pakete lösen unter Windows/macOS Warnungen aus.
- **VST3:** nur Bewertung in [DESKTOP_VST3.md](DESKTOP_VST3.md) – nicht gebaut.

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
- Effektketten haben eine feste Reihenfolge (bypassbar); keine frei sortierbaren Ketten. Automation deckt nur Spur-Lautstärke, Spur-Filter und Master ab (keine Sends, EQ, Pan, Tempo-Kurven; Filter-Lanes wirken nur bei aktivem Spurfilter). Reverb ist synthetisch (deterministisches Rauschen), kein gemessener Raum.
- **Arrangement:** Pattern-Blöcke sind pro Abschnitt und Spur ganze Takte (Vielfache von 16 Steps, max. 8 Takte); die Abschnitte starten ihre Patterns immer bei Step 0. Audio-Clips auf der Timeline und Übergangs-Effekte (Riser, Crash, Reverse-Cymbal) gibt es nicht – Übergänge entstehen durch Fills, Build-ups, Automation und Spuraktivität. „Instrumentenwechsel“ heißt: andere Spuren spielen, nicht: dieselbe Spur wechselt den Klang.
- **Evolution ist regelbasiert**, keine Musik-KI: sie erzeugt plausible, aber nicht zwingend „gute“ Variationen. Hören und selektieren bleibt Aufgabe des Nutzers.
- **Mix-Assistent:** Regeln über Messwerte, kein Geschmacksurteil, keine automatische Anwendung. Der Master-Bus ist fest (Kompressor + Soft-Clip); „Mastering“ beschränkt sich daher auf Master-Pegel/Lautheit und Hinweise – es gibt keinen Mastering-EQ, Multiband oder True-Peak-Limiter. Peak ist **Sample-Peak**. Wenn der Soft-Clip bereits sättigt, unterschätzt der gemessene Peak die Übersteuerung (der Assistent schlägt dann −3 dB vor; danach neu messen).
- **Stems** enthalten Kanal-FX, Sends und Sidechain-Ducking der Spur, summieren sich aber wegen Master-Kompressor/Soft-Clip nicht bit-genau zum Master.
- **MP3** über @breezystack/lamejs (LGPL-3.0) – wird erst beim Export nachgeladen (eigener Chunk, ~170 KB). Lizenzpflichten bei Weitergabe des Pakets beachten. **MIDI-Export enthält keine Automation und keine Sample-Audiodaten** (Sample-Spuren nur als Noten).
- **Render-Zeit:** Offline-Renderings laufen in der CI/Sandbox ungefähr in Echtzeit (Software-Audio); auf echten Rechnern ist das deutlich schneller. Stem-Export und Mix-Messung rendern je Spur einmal (daher bei langen Songs lang) – Fortschritt wird angezeigt.
- **Sound Designer:** Die lokale Text-Erkennung kennt feste Archetypen/Modifikatoren (deutsch/englisch); freie Beschreibungen jenseits davon ergeben einen neutralen Patch. Claude liefert Parameter, deren Klangqualität ich nicht beurteilen konnte. Portamento merkt sich die letzte Note je Spur (nicht je Stimme, der Synth ist monophon pro Note-Event; Akkorde gleiten nicht korrekt). Die Hüllkurve gibt Noten mindestens Attack+Decay Länge. Sound-Patches liegen in der Projektdatei (nicht in der Sample-Bibliothek); eine Preset-Bibliothek für Patches fehlt.
- **Neuronales Audio:** nicht vorhanden. Die Schnittstelle ist vorbereitet, aber ohne Modell inaktiv; ein echtes Modell (Server oder lokal) wäre ein eigenes Projekt (Latenz, Rechte, Lizenz der Trainingsdaten).
- **Desktop:** Electron-Hülle und Linux-Pakete (AppImage/deb) nur unter Linux/xvfb getestet (Windows/macOS ungetestet; `safeStorage` dort Keychain/DPAPI, unter Linux ggf. ohne Schlüsselbund nicht verfügbar → Schlüssel dann nur per Umgebungsvariable). Das lokale Backend lauscht auf einem zufälligen Loopback-Port; andere Prozesse desselben Nutzers könnten ihn ansprechen (Rate-Limit aktiv). Keine Installer/Signierung. **VST3:** nur bewertet. PWA-Installation nur in Chromium getestet.
- **Beat-Finder** (oben in der Hauptansicht): Genre-Kachel antippen → fertig produzierter Beat startet sofort; „Nächster Beat“ blättert durch neue Beats (◀ geht zurück), „⭐ Behalten“ legt den aktuellen Beat als Projekt-Preset ab; sechs Makro-Regler (Energie, Härte, Dunkel, Bass, Groove, Melodie = Beat DNA) erzeugen den Beat beim Loslassen mit gleichem Seed neu angepasst. 🔒 gesperrte Spuren bleiben dabei unverändert. Danach alles manuell editierbar.
- **Produzierter Grundmix:** Frisch erzeugte Spuren starten nicht mit neutralen Reglern, sondern mit rollenabhängigem Mix (`core/producerMix.ts`): Kompression/Limiter auf Kick, Snare, 808; Sättigung und Mono-Sub, Sidechain-Ducking von Bass/Melodie/Open-Hat durch die Kick; Hochpass und Breite auf Hats; Hall-/Delay-Sends, Chorus und Breite auf Pads/Keys. Beat DNA verschiebt die Werte. Gemessen (Offline-Render, 2 Takte, Seed 4242, alle 11 Genres): Lautheit im Schnitt ≈ 1,6 LU höher (−12,4…−10,4 → −10,2…−9,3 LUFS), Peaks ≤ −3,9 dBFS, kein NaN. **Ob es „fett“ klingt, ist nicht gehört, nur gemessen.**
- **Beginner-/Professional-Modus** (Schalter oben, wird in `localStorage` gemerkt; Standard Beginner): Beginner zeigt Sequencer, MPC Pads, Arrangement und Export, blendet Seed/Step-Länge aus und zeigt kurze Hilfetexte. Pro zeigt alles. Der Modus ändert nur die Oberfläche, nie Projekt- oder Audiodaten; er ersetzt keine Einsteiger-Führung (kein Tutorial).
- **Presets** (Tab „Presets“): Klang (Synth-Patch), Mixer-Kanal, Beat DNA + Fusion, ganzes Projekt. 18 Werks-Presets (schreibgeschützt; Patches aus der lokalen Sound-Regel-Engine, Mixer-/DNA-Werte von Hand gesetzt, **nicht nach Gehör abgestimmt**), eigene Presets in IndexedDB mit Suche, Filter, Umbenennen, Löschen, Export/Import als JSON (Import wird validiert und geklemmt). Anwenden respektiert Track-Locks und ist ein Undo-Schritt.
- Noch nicht umgesetzt: Vollbild-Taste, anpassbare Arbeitsbereiche, Preset-Ordner/Favoriten, Presets für Effekt-Sends (Reverb/Delay), Spur-Vorlagen mit Pattern.
- Klangqualität (auch Mixer-Effekte, Hall, Chorus, Time Stretch) wurde messtechnisch (Pegel, Clipping, NaN, Reproduzierbarkeit), aber nicht per Gehör beurteilt.
