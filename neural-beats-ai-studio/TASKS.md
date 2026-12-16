# Tasks

## Abgeschlossen (Phase 1–2)
Siehe CHANGELOG.md.

## Offen / nächste Schritte
- Phase 5: erweiterte Soundgenerierung/Sound-Designer-KI, optionale generative Audio-KI, Desktop-Version, VST3-Prüfung, Plugin-Architektur
- Arrangement: Audio-Clips auf der Timeline, Übergangs-Effekte (Riser/Crash), Abschnitts-Voice-Overrides, Drag-and-drop der Abschnitte
- Automation: weitere Parameter (Sends, EQ, Pan, Tempo), Aufnahme von Reglerbewegungen
- Mastering: True-Peak-Limiter/Mastering-EQ im Master-Bus, damit Lautheitsziele erreichbar werden
- Preset-Verwaltung (Spur-/Mixer-/Projektvorlagen), Beginner-/Pro-Modus
- Smoke-Test beschleunigen (Offline-Render ist in der Sandbox ~Echtzeit)
- MIDI mit echter Hardware verifizieren; MIDI-Learn/CC-Mapping; Step-Eingabe über MIDI
- Echte LUFS-Messung (BS.1770) statt RMS-Näherung; True-Peak-Limiter (Look-ahead, evtl. AudioWorklet)
- Polyphonie auf Step-Ebene (mehrere unabhängige Noten pro Position), Piano-Roll-Velocity-Lane
- Samples in Projektdatei einbetten (Export als Bundle); Sample-Normalisierung beim Import optional
- Echten Claude-Aufruf mit Schlüssel verifizieren und Prompt/Modell tunen
- Streaming/Verlauf-Persistenz im Chat; Varianten A/B-Vergleich mit Sofort-Umschalten (aktuell: laden + Undo)
- Beat DNA rückwirkend auf bestehende Spuren anwenden (Transformationen statt Neugenerierung)
- Lock für einzelne Patterns/Steps (aktuell nur ganze Spuren); Effekt-Locks folgen mit dem Mixer (Phase 3)
- Metronom, Echtzeitaufnahme, Pattern Copy/Paste, Drag-and-drop im Raster
- Beginner-/Professional-Modus, Vollbild, anpassbare Arbeitsbereiche
- Mono-Limit von Bass/Melodie aufheben (Polyphonie)

## Bekannte Einschränkungen / Fehler
- Skalenname wird in der UI technisch angezeigt (z. B. „harmonicMinor“).
- Loop-Länge ändern kopiert vorhandene Steps (Tiling) statt neu zu generieren.
- Klang nur messtechnisch geprüft (kein Hörtest in der CI-Umgebung möglich).
- Kein Safari-/Firefox-Test durchgeführt (nur Chromium).
