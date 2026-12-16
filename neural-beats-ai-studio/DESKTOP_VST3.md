> **Update 0.6.0:** Die Electron-Hülle ist gebaut (`desktop/`, siehe README). Linux-Installer (AppImage/deb) sind gebaut; Windows-/macOS-Installer, Signierung und Auto-Update fehlen weiterhin; VST3 bleibt nur bewertet.

# Desktop-Version und VST3 – Bewertung (Phase 5)

Stand: **Bewertung und Vorbereitung, keine fertige Desktop-App und kein Plugin.** Was gebaut und getestet ist, steht unter „Umgesetzt“; alles andere ist Planung.

## Umgesetzt und getestet

- **Installierbare Web-App (PWA):** `public/manifest.webmanifest`, `public/icon.svg`, `public/sw.js`. In Chromium-Browsern (Chrome, Edge) lässt sich NEURAL BEATS als eigenes Fenster installieren („App installieren“). Der Service Worker legt die App-Shell beim ersten Besuch in den Cache; danach startet die App **offline**, und die lokale Engine, der Sequencer, Mixer, Sample Studio, Export und Autosave (IndexedDB) funktionieren ohne Netz. Getestet mit `npm run test:pwa` (Produktions-Build, Offline-Reload, lokaler Beat offline). Dabei gefundener Fehler: Cache-Treffer scheiterten an einem `Vary`-Header – behoben (`ignoreVary`).
- Grenzen der PWA: Der Service Worker läuft nur im Produktions-Build und nur über HTTPS oder `localhost`. KI-Funktionen brauchen weiterhin das Backend (`/api/*` wird nie gecacht). Nach einem Update wird die neue Version erst beim nächsten Laden aktiv (Cache-Name `neural-beats-v1` bei Änderungen am Service Worker erhöhen). Dynamisch nachgeladene Teile (MP3-Encoder, Worker) liegen erst nach erstmaliger Nutzung im Cache. Safari/Firefox: Installation und Web-MIDI unterschiedlich/nicht unterstützt – nicht getestet.
- **Plugin-Architektur** (`src/core/plugins.ts`): Genres, Sound-Archetypen und Audio-Anbieter (`AudioGenerator`) lassen sich als `Plugin` registrieren. Das ist Grundlage für spätere Erweiterungen, aber **kein Mechanismus zum Laden von Fremdcode** (bewusst: kein Code aus dem Netz).

## Desktop-Version (Plan)

| Option | Vorteile | Nachteile | Einschätzung |
|---|---|---|---|
| **PWA (jetzt)** | Null Zusatzaufwand, gleiche Codebasis, offline | Kein Dateisystemzugriff außerhalb des Browsers, Browser-Audio-Latenz, kein eigenes Menü | für viele Nutzer ausreichend |
| **Electron** | Chromium-Engine = identisches Web-Audio/Web-MIDI-Verhalten, volle Datei-/MIDI-Rechte, Auto-Update | ~100 MB+ Installer, Chromium-Updates pflegen | **schnellster Weg zu einer echten Desktop-App**: `main.cjs` lädt `dist/`, Backend als Kindprozess; Schlüssel in OS-Keychain statt `.env` |
| **Tauri** | Klein (System-WebView), Rust-Backend | WebView-Unterschiede (WebKit/Linux, WebView2/Windows): Web-Audio-/Web-MIDI-Verhalten je Plattform prüfen | möglich, aber Audio-Verhalten müsste je OS neu abgenommen werden |

Offene Arbeiten für Electron/Tauri: Dateidialoge statt Download-Links, native MIDI-Geräteliste, Autosave im Nutzerordner, Code-Signierung/Notarisierung, Auto-Update. **Nichts davon ist begonnen oder getestet.**

## VST3 – Machbarkeitsprüfung

**Kernproblem:** Ein VST3-Plugin ist eine native Bibliothek (C++), die im Prozess der DAW läuft und deren Audio-Callback echtzeitfähig (keine Allokation, kein GC, keine Sperren) sein muss. Die Audio-Engine dieses Projekts besteht aus Web-Audio-Knoten (Chromium-interne DSP-Graphen) und JavaScript-Scheduling. Sie lässt sich **nicht** in einen VST3-Prozess „einbetten“, ohne einen Browser/WebView mitzuliefern, und ein WebView-Audio-Ausgang ist nicht sample-synchron mit dem Host-Takt der DAW.

Realistische Wege:

1. **Plugin-Hülle mit WebView + DSP-Neuschreibung (empfohlen, wenn VST3 wirklich nötig):** UI bleibt die Web-App (JUCE `WebBrowserComponent` / WebView2). Die Klangerzeugung (`voices.ts`, `synth.ts`, Mixer-Kette) wird in C++/JUCE oder Rust (`nih-plug`) neu implementiert; `core/` (Generator, Sequencer-Logik, Patches, Arrangement, Validierung) ist reine TypeScript-Logik ohne DOM und kann als JSON-Protokoll (Projekt/Events) zur UI wandern oder nach C++ portiert werden. Der Host liefert Tempo/Transport (Host-Sync), MIDI-Eingang und Audio-Ausgang.
2. **Nur MIDI/Projekt-Brücke (günstig, heute möglich):** DAW nutzt die exportierten **MIDI-Dateien und Stems** (bereits umgesetzt). Kein Echtzeit-Plugin, aber produktiv nutzbar.
3. **Standalone + virtuelles MIDI/Audio (Loopback):** Desktop-App sendet MIDI an die DAW; Audio per Loopback-Treiber. Fragil, nur für Experten.
4. **CLAP statt/zusätzlich zu VST3:** frei lizenziert, einfacher zu implementieren; `nih-plug` unterstützt beide.

**Lizenzen:** Das VST3-SDK steht seit 2025 unter MIT; JUCE hat eine kommerzielle/GPL-Doppellizenz – vor einer Veröffentlichung klären. Das Projekt nutzt außerdem LAME über `@breezystack/lamejs` (LGPL-3.0).

**Empfehlung:** Erst Electron-Desktop-Version (Weg zu Dateisystem/MIDI), VST3 nur bei konkretem Bedarf und als eigenes C++/Rust-Projekt mit portierter Klangerzeugung (Aufwand: mehrere Monate; Referenztests gegen den Web-Audio-Offline-Render sind bereits vorhanden und können als Abnahmetest für die Portierung dienen).
