# Tasks

## Abgeschlossen (Phase 1–2)
Siehe CHANGELOG.md.

## Offen / nächste Schritte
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
