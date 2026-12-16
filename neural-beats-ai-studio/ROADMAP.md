# Roadmap

- [x] **Phase 1 – Core Beat Engine**: Architektur, Audio-Engine, Drum-/Bass-/Melodie-Synthese, Step-Sequencer, BPM/Swing, lokaler Generator, UI, Speicherung, WAV-Export
- [x] **Phase 2 – AI Producer**: Node-Backend + Claude API (gegen Fake-Upstream getestet), Chat, strukturierte Aktionen, Beat DNA, Genre Fusion, Track Lock, Regeneration, Varianten
- [x] **Phase 3 – Professional Studio**: Piano Roll + Akkordeditor, Sample Studio, MPC-Pads + Echtzeitaufnahme, Mixer + Effekte (EQ, Comp, Reverb, Delay, Sidechain …), MIDI-Eingang (Hardware ungetestet)
- [x] **Phase 4 – Advanced Production**: Arrangement, Smart Beat Evolution, Automation (Volume/Filter/Master), KI-Mixing (regelbasiert, gemessen) + Master-Pegel, WAV/MP3/MIDI/Stem-/Loop-/Backup-Export
- [x] **Phase 5 – Next Generation (teilweise, siehe Details)**:
  - [x] Sound Designer (Text → Synth-Parameter; Subtraktiv/FM/Wavetable/Noise/ADSR/Filter/LFO/Pitch-Env/Glide/Sättigung/Verzerrung)
  - [x] Plugin-Architektur (Genres, Sound-Archetypen, Audio-Anbieter) und Schnittstelle für generative Audio-KI
  - [ ] Echte neuronale Audio-KI: **nicht umgesetzt** (nur Schnittstelle)
  - [x] PWA-Installation + Offline-Start (getestet)
  - [x] Desktop-App (Electron-Hülle in `desktop/`, nur Linux getestet; ohne Installer/Signierung/Auto-Update), siehe DESKTOP_VST3.md
  - [x] Linux-Installer (AppImage, deb) per electron-builder, Pakete per Smoke-Test geprüft
  - [x] Windows-Installer in GitHub Actions (NSIS + portable, unsigniert, Paket-Smoke-Test)
  - [ ] macOS-Installer (konfiguriert, nicht gebaut), Code-Signierung, Auto-Update, Release-Veröffentlichung
  - [ ] VST3: **nur Machbarkeitsprüfung**, siehe DESKTOP_VST3.md
