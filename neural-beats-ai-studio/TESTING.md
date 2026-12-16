# Testing

| Befehl | Prüft |
|---|---|
| `npm test` | Vitest (133 Tests): Phase 5: Patch-Klemmung/Idempotenz, Text → Patch (8 Beispiele + Modifikator-Richtung), Wavetables, Synth-Spuren in Projekt/Sequencer/MIDI, Plugin-Registry, Backend `/api/sound`; Phase 4: Phase 4: Arrangement/Song-Events, Validierung von Abschnitten/Lanes, Automation, Evolution (Betonung bleibt, Fills, Build-up-Dichte, Locks), KI-Aktionen `arrange`/`evolve`, MIDI-Round-Trip, ZIP/CRC, BS.1770-Lautheit (−20-dBFS-Sinus ≈ −20 LUFS, Gating, Kanalsumme), Bandenergie, Mix-Regeln, Backup; Phase 3: DSP (Pitch/Stretch/Fades), Transienten-/BPM-/Tonart-Erkennung an synthetischen Signalen, Akkorde, Aufnahme/Quantisierung, MIDI-Parser, Modell-Migration/-Klemmung; davor: RNG, Theorie, Generator, Sequencer, Validierung, WAV; Phase 2: DNA-Wirkung je Regler, Fusion, Lock/Regeneration, Aktions-Sanitizing, lokaler Producer, Analyse; Backend gegen Fake-Upstream (Schlüssel-Leck, Filter, Fehlerfälle, Limits) |
| `npm run typecheck` | TypeScript strict |
| `npm run build` | Typecheck + Vite-Build |
| `npm run test:audio` | Headless Chromium: Offline-Render aller Genres (kein NaN, kein Clipping > 0.99, RMS > 0.01, reproduzierbar), Echtzeit-Play (Signal am Master, Playhead, Stop-Stille), Step-Toggle + Undo; Track Lock über „Neuer Beat“; KI Producer lokal und über Backend (Fake-Upstream, Schlüssel nicht im Browser-Request); DNA/Fusion-Renders; Varianten |

Phase 3 im Smoke-Test: Offline-Messungen (Sidechain-Ducking, EQ +18 dB, Tiefpass, Reverb-Tail, Breite 0 = exakt mono, Extremeinstellungen ohne NaN/Clipping); Piano Roll (Setzen/Akkord/Löschen); Sample-Import (WAV), Normalize/Reverse/Pitch (Länge bleibt), Kopie, Bounce, Chop → Pads, Pad-Aufnahme per Tastatur, Mixer-Pegel/Master-Messwerte.

Phase 4 im Smoke-Test: Song-Länge/Pegel/NaN, Drop lauter als Breakdown, Master- und Filter-Automation wirken (Pegelverhältnis), Stem behält Sidechain, Loop exakt `bars` Takte lang, MP3-Sync-Header und Größe ≈ Bitrate·Dauer, Mix-Assistent senkt den Peak im geschlossenen Kreis, UI: Arrangement erstellen/abspielen, Automation-Punkt setzen, Downloads (WAV/MP3/MIDI/ZIP per Python `zipfile`/Drum-MIDI/Loop/Backup), KI-Mix-Messung.

`npm run test:pwa` (nach `npm run build`): Service Worker aktiv, App-Shell gecacht, Manifest, **Offline-Reload**, lokaler Beat offline.

Phase 5 im Smoke-Test: die 8 Beispiel-Sounds rendern endlich, nicht stumm, ohne Übersteuerung und reproduzierbar (Drums klingen aus); „hell“ hat mehr Höhen als „dunkel“; 808 hat den Schwerpunkt im Sub-Bereich; Pitch-Envelope der Kick ist messbar; extreme Patch-Werte bleiben begrenzt; Synth-Spur im Mixer-Graph; UI: lokal erzeugen (gekennzeichnet), manuell ändern, Claude-Patch (Fake-Upstream) wird geklemmt, neue Spur im Sequencer.

Nicht getestet: **Wie die Sounds klingen**, **Hörqualität von MP3/Fills/Evolution**, **MIDI-Datei in einer echten DAW** (nur eigener Round-Trip-Leser), **MIDI-Hardware**, MP3-Decoding, andere Browser, echte Claude-API (kein Schlüssel/Netz in der Testumgebung).

Nicht automatisiert: Hörqualität, MIDI-Hardware, andere Browser.

## Desktop (Electron)
- Unit: `tests/desktop.test.ts` (läuft mit `npm test`).
- Smoke: `npm run build && cd desktop && npm install && npm run smoke` (benötigt `xvfb-run`; startet Electron dreimal: ohne Schlüssel, Neustart/Autosave, mit Schlüssel + Fake-Upstream). Geprüft: Laden über `nb://app`, Backend-Health, CSP-Header, Traversal, kein Node im Renderer, IPC-Sperre, `window.open`/Fremdnavigation blockiert, Mikrofon verweigert, Autosave über Neustart, KI-Kette, Schlüssel nicht im DOM. **Nicht getestet:** Windows/macOS, Schlüssel-Dialog per Klick, `safeStorage` real, Installer.

## UI-Modus & Presets
- Unit: `tests/phase6.test.ts`. Browser: `npm run test:ui` (Vite-Dev-Server, kein Backend nötig): Modus-Wechsel/Persistenz, Preset-Liste/Filter/Suche, Anwenden (Autosave geprüft), Undo, Speichern/Reload, Umbenennen, Export, Import mit Müll und Extremwerten.
- Nicht geprüft: Klang der Werks-Presets (nur Werte/Validierung), Bedienung per Tastatur/Screenreader, andere Browser als Chromium.

## Desktop-Pakete
- `cd desktop && npm run dist`, dann z. B. `NB_EXEC=release/linux-unpacked/neural-beats xvfb-run -a node smoke.mjs` (für AppImage: `--appimage-extract` und `squashfs-root/neural-beats`; für deb: `dpkg -x` und `opt/Neural Beats AI Studio/neural-beats`). Geprüft: entpacktes Verzeichnis, AppImage (entpackt), deb (entpackt). **Nicht geprüft:** Installation per `dpkg -i`/apt, AppImage mit FUSE, Windows, macOS, Signierung, Auto-Update.

## Windows (CI)
- Der Workflow `neural-beats-desktop.yml` lief auf GitHub Actions komplett grün (Checks, Windows-Build, Smoke-Test gegen `win-unpacked/neural-beats.exe`, Artefakt ≈ 193 MB). **Nicht geprüft:** manuelle Installation des NSIS-Installers auf einem echten Windows-Rechner, Verhalten von `safeStorage`/DPAPI im Schlüssel-Dialog, SmartScreen, Signierung.
