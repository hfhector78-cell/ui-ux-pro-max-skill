# phenoroots.de – Verlauf und Übergabe (Stand 08.12.2026)

Weitermachen im Terminal:

```bash
git clone https://github.com/hfhector78-cell/ui-ux-pro-max-skill.git
cd ui-ux-pro-max-skill
git checkout claude/confident-feynman-6l7b2d
cd projects/phenoroots
```

Vorschau lokal öffnen: `site/index.html` im Browser (kein Build, kein Server nötig).
Ausführliche Notizen (Strato-Supporttext, Mail-Speicher, DNS-Wege, Livegang-Checkliste): `PROJEKT.md`.

## Ziel

Statischer One-Pager mit kleinem Shop auf Cloudflare Pages. Die Domain bleibt bei Strato, die MX-Records für die Strato-Mail bleiben erhalten. Zuerst nur Vorschau, die Domain wird erst nach Freigabe umgestellt.

## Was bisher passiert ist

1. **Seite gebaut** (`site/`): index.html, impressum.html, datenschutz.html, agb.html, widerruf.html, styles.css, _headers, img/.
   - Dunkles Grün-Schwarz (#0E1411), Gold (#D2AA55), Grün (#7FB38A), Systemschriften.
   - Keine Cookies, kein Tracking, keine externen Schriften, daher kein Cookie-Banner.
   - Vorschau: `noindex` in allen HTML-Dateien und in `_headers`, gelbe Vorschau-Leiste oben. Beim Livegang entfernen.
   - Platzhalter sind gelb markiert: `<mark class="todo">[…]</mark>`. Mit `grep -n 'class="todo"' site/*.html` findest du alle.
2. **Leasing komplett entfernt** (Wunsch Nutzerin): Startseite, Meta-Beschreibung, Kontakttext, AGB § 1 Abs. 3.
3. **CSC-Service:** nur noch App, One-Pager und Beratung, jeweils „auf Anfrage“ ohne Details.
4. **Eingebaut:**
   - Hero-Text: „Phenoroots baut Aironix, ein Low-Pressure-Aeroponik-System, handgefertigt in Deutschland. Dazu unterstützen wir Anbauvereinigungen mit App, Website und Beratung.“
   - Aironix-Text: modular, werkzeugloser Aufbau, Nährlösung alle 7–10 Tage auffüllen, kein Wasserwechsel. Ausstattung: Spezialdüse, Befüllstopfen, Wasserstandsanzeige, Zwischenboden, Abläufe. „In 5 Farben erhältlich“.
   - Hersteller Aironix: „Phenoroots, Anschrift siehe Impressum“. Annahme, von der Nutzerin noch nicht bestätigt.
   - Button „Kostenloser LPA-Ratgeber“, Link fehlt noch.
   - Auszeichnungen (6 Zeilen): 2026 Süddeutscher Cannabis Cup Hash 1. Platz / Blüten 7. Platz; 2026 The Homegrowers Global Competition (Skunk Magazine) Winner's Circle (Top 15); 2026 Growmotion Phenohunt Top 12; 2025 Kaliseeds Homegrown Cup 3. Platz und 8. Platz.
   - Golden Keepers Cup: Women Edition 2027, 16 + 4 Wildcards, Pink Kalimist von Serious Seeds, Start 1.1.2027, Finale Mary Jane Berlin 2027 am Stand von Serious Seeds, Anmeldung per DM an @pamgreen.official, Partner Serious Seeds und Mary Chainz, Link goldenkeepers.de. Regel: Simon nie mit Nachnamen.
5. **Bilder** (`site/img/`, aus den Instagram-Uploads):
   - phenoroots-logo.png (hell, freigestellt, im Menü), phenoroots-mark.png (Zeichen im Kopf), favicon.png
   - aironix-mark.png (Würfel neben dem Produktnamen)
   - Galerie: aironix-blau/-gruen/-schwarz/-front/-seite.webp. Klick auf ein kleines Bild wechselt das große (kleines Inline-Script am Ende der index.html).
   - Bewusst nicht verwendet: das Foto mit Pflanzen im System (Cannabis sichtbar, Risiko KCanG § 6 und PayPal/Stripe) und die Unboxing-Grafik (Fremdmarke „Easy Growing“).
6. **Widerrufsfunktion (08.12.2026, zweite Sitzung):** Pages Function `functions/api/widerruf.js` sendet den Widerruf über die Brevo-API an info@ und schickt dem Kunden eine Eingangsbestätigung (Inhalt, Datum/Uhrzeit, Vorgangsnummer). Honeypot gegen Spam, Rückfall aufs Mailprogramm, wenn der Dienst nicht antwortet. Footer-Link „Vertrag widerrufen“ auf allen Seiten, Datenschutz um Abschnitt „Widerruf über die Website“ ergänzt (Brevo-Anschrift gelb markiert). Lokal mit gemockter API getestet.
7. **Handy-Ansicht überarbeitet (08.12.2026):** Menü-Button mit ausklappbarer Navigation (vorher gab es auf dem Handy kein Menü), Logo-Kreis und Pokal-Grafik auf dem Handy ausgeblendet, Galerie-Vorschaubilder in einer Reihe, Auszeichnungen kompakter. Unter dem Hero drei Eckdaten (handgefertigt in Deutschland, Aufbau ohne Werkzeug, Nachfüllen alle 7–10 Tage).
8. **Aironix und GreenCut (08.12.2026):** Aironix-Gestell immer mit schwarzen Ecken (blaue/grüne Galeriebilder gelöscht). Keine 5 Farben, sondern Varianten 2, 3 und 4 Pflanzplätze, ab 259 € (259 € = 2 Pflanzplätze, bestätigt). Wurzelfoto „Tag 23“ in der Galerie. Neuer Block „So funktioniert Aironix“ (4 Schritte, Text aus der Anleitung, mit Maskottchen). GreenCut: Fotos Schwarz/Weiß, Logo, Beschreibung (Schneideunterlage mit 45-Grad-Schnittführung). Rohbilder liegen in `neue-bilder/`.
   Bewusst nicht verwendet: Anleitungsgrafiken (gezeichnete Cannabispflanzen), Urkunde Kaliseeds (Hanfblätter, voller Name). IMG_2474.HEIC ließ sich nicht öffnen.
9. **Preise und Kopfbild (08.12.2026):** Aironix 2/3/4 Pflanzplätze = 259/279/299 €. GreenCut in Schwarz und Weiß, Hersteller Phenoroots (selbst im 3D-Druck gefertigt). Kopfbild ist jetzt das Foto „Wurzeln Stecklinge“ (Aironix), Wurzeln farblich aufgehellt (nur der Gelbstich in hellen Bereichen entfernt), statt des Logo-Kreises. Das Bild steht auch in der Aironix-Galerie.
10. **Redesign (08.12.2026):** Startseite komplett neu: dunkles, durchgehendes Design ohne harte Abschnittslinien (weiche Lichtflecken statt Rahmen), Schriften Space Grotesk + Inter lokal in `site/fonts/` (OFL, kein Google). Aufbau: Kopfbild mit Wurzelfoto im Verlauf, Kennzahlen, Laufband Auszeichnungen, Aironix mit Produktbühne und Größenwahl (2/3/4 Pflanzplätze, Preis wechselt), Kacheln, „So funktioniert Aironix“ als Zeitstrahl, GreenCut 19 € mit Farbwahl, Service-Karten mit Lichtkante, Cup-Karte, Auszeichnungen als Karten, Kontakt-Block. Einblend-Animationen beim Scrollen (aus bei „Bewegung reduzieren“). Neue Überschrift: „Wurzeln, die Luft atmen.“ Alte Fassung liegt in `alt-version/`.
11. **Nicht auf die Seite:** Seedstarter, Rootmachine (Prototypen), alte Aktionen („10 Samen gratis“, „50 Stück/Monat“).

## Was fehlt (von Kevin bzw. der Nutzerin)

- [ ] Pokal-Fotos (Süddeutscher Cup, Kaliseeds Cup) für die Auszeichnungen
- [ ] Impressum: Inhaber-Name, ladungsfähige Anschrift, Telefon, USt-ID (oder Kleinunternehmer)
- [ ] YouTube-Video ansehen und abgleichen: https://www.youtube.com/watch?v=xfPTagIR60Q&t=1177s (war aus der Cloud nicht erreichbar)

## Vor dem Livegang

- [ ] Strato: Mail-Speicher leeren (2/2 GB voll, sonst kommen Mails an info@ zurück)
- [ ] Strato-Support: Backup von vor dem 03.11.2026 (Paket 8885634) und Nameserver-Wechsel klären (Text in PROJEKT.md)
- [x] Widerrufsbutton gebaut (`functions/api/widerruf.js`, Brevo-Mailversand, Footer-Link „Vertrag widerrufen“ auf allen Seiten)
- [ ] Brevo-Konto, Domain-Authentifizierung und Variablen einrichten (PROJEKT.md Abschnitt 7), dann Testwiderruf
- [ ] Rechtstexte prüfen lassen (Generator mit Update-Service oder Anwalt)
- [ ] Cup-Abschnitt mit PamGreen abstimmen (Cup-Regel: Phenoroots bleibt im Cup unsichtbar)
- [ ] `noindex`, die `X-Robots-Tag`-Zeile und die Vorschau-Leiste entfernen
- [ ] Cloudflare Pages: mit `npx wrangler pages deploy site --project-name phenoroots` hochladen (nicht Drag-and-drop, sonst fehlt die Widerrufsfunktion), danach die Domain nach Weg A oder B aus PROJEKT.md umstellen

## Werkzeuge

- Screenshots wurden mit Playwright gemacht (Desktop 1440 px, Handy 390 px). Ergebnisse in `vorschau/`.
- Bilder wurden mit Python/Pillow freigestellt und als WebP gespeichert (max. 1100 px breit).

### 12. Version B im Stil von Black Karat (08.12.2026)
- Neue Dateien: `site/version-b.html`, `site/version-b.css`, `site/version-b.js`. Version A (`index.html`) bleibt unverändert, beide Seiten verlinken sich gegenseitig in der Vorschau-Leiste.
- Stil wie Black Karat: Geist und Geist Mono (lokal), Kennungen „PR/01–10“, Spaltenlinien, Kontur-Überschriften, weißer eckiger Button, Grün und Gold statt Lila.
- Aironix als „Specimen“ mit Scroll-Effekt (Eckmarken, Scanlinie, Lupe bei Mausberührung, leichte Neigung), danach Zoom in die Wurzelzone (Seitenansicht → Wurzeln Stecklinge → Wurzeln Tag 23).
- Größenwahl als große Zeilen 2/3/4 Pflanzplätze, Preis wechselt mit. GreenCut mit 45°-Platte, Schwarz/Weiß, 19 €.
- Rechtsseiten, Bilder und Widerrufs-Function sind gemeinsam. Noch offen: Entscheidung, welche Version Startseite wird.

### 13. Version B: Video, Aufbau, Prüfung durch Webdesigner (08.12.2026)
- Hero mit Video `site/video/aironix-wasser.mp4` (Düse sprüht Wasser; Garage weggeschnitten, ohne Ton, weicher Übergang am Loop-Ende, 2,2 MB) plus Handy-Fassung `aironix-wasser-480.mp4` (0,9 MB) und Standbild. Pause-Knopf; bei „Bewegung reduzieren“ startet es nicht von selbst. Quelle: `neue-bilder/Video Aironix läuft.MOV`.
- Scan-Effekt, Lupe und Neigung entfernt. Neuer Abschnitt „Aufbau – Stecken. Fertig.“: nummerierte Punkte 01–05 auf dem Produktbild (Rankgitter, Eckverbinder, Befüllstopfen, Pflanzöffnung, Box mit Düse), daneben die Erklärung.
- Bilder: Wurzeln im Foto „Tag 23“ weißer (aironix-wurzeln.webp und -xl, gilt auch für Version A), GreenCut nicht mehr verzerrt, Kaufbereich mit Produktbild.
- Webdesigner-Prüfung (25 Punkte) umgesetzt: saubere Umriss-Schrift (Geist 800 ohne Konturüberlappung), Handy-Überläufe im Konfigurator, in der Zahlenleiste und bei „Look inside“ behoben, Menü deutsch, mit „Cup“ und Fokusfalle, Auszeichnungen als Raster (Gold nur 1. und 3. Platz, 7. und 8. als Nebenzeile), kleinere Abstände, bessere Kontraste und größere Tippflächen, Lazy Loading.
- Offen: Handy-Test auf echtem iPhone/Android nach dem Hochladen.


## 14. Version B: kein Shop, kein GreenCut, Video über den ganzen Bildschirm (8.12.2026)
- Vorgaben der Nutzerin: kein Shop, kein GreenCut. Die Düse erzeugt einen Wasserstrahl, keinen Sprühnebel. Rankgitter und Eckverbinder heißen zusammen **PlantFlex** und werden nicht einzeln erwähnt.
- Hero: Das Video läuft über den ganzen Bildschirm, dunkel und grün eingefärbt (Kurven-Grade, Wasserstrahlen leuchten). Zwei Fassungen: `video/aironix-wasser-quer.mp4` (1280x720, 2,8 MB) und `aironix-wasser-hoch.mp4` (600x944, 2,0 MB, für Hochformat), jeweils mit Poster. Die alten Videodateien sind gelöscht.
- Aufbau: nur noch 4 Bauteile (PlantFlex, Befüllstopfen, Pflanzöffnungen, Box mit Spezialdüse).
- „Preise“ heißt jetzt „Modelle“ (#modelle): Größenwahl mit 259/279/299 € inkl. MwSt. und Knopf „Jetzt anfragen“ (Mail mit der gewählten Größe im Betreff). Kein Bezahllink, keine Lieferzeit/Versand-Platzhalter.
- GreenCut-Abschnitt und Navigationspunkt entfernt. Die GreenCut-Bilder liegen noch in `site/img/`.
- Alle Schriftgrößen deutlich kleiner. Geprüft per Screenshot: 1440x900, 1024x768, 768x1024, 390x844, 375x667.
- Offen: Version A hat noch Shop und GreenCut. AGB, Widerrufsseite und Brevo-Widerruf sind ohne Shop eventuell überflüssig, das muss die Nutzerin entscheiden.


## 15. Cup-Infos von goldenkeepers.de und Version C „Bone & Lime“ (8.12.2026)
- Cup-Abschnitt in Version B und C neu nach goldenkeepers.de: „Viele Phenos. Ein Keeper.“, Start 1.1.2027, Pink Kalimist (Seeds vom Cup), 16 Plätze vergeben + 4 Wildcards (DM an @pamgreen.official), Bewertung der Blüten, Finale Mary Jane Berlin 2027 am Stand von Serious Seeds, Frauen ab 18, Preise: von Simon signierte Trophäe, Golden Bud von Mary Chainz. Knopf „Wildcard anfragen“.
- Version C = `version-c.html` (Kopie von B) + `version-c.css` (überschreibt nur Farben). Konzept: dunkle Kino-Abschnitte (Video, Aufbau, Wurzeln) im Wechsel mit hellen Flächen in Off-White #F3F1EA, Akzent Neon-Lime #C8F03C (Knöpfe als Pillen, Marker unter Überschriften), Waldgrün #1F5A36 als Textakzent, Kontakt als volle Lime-Fläche, Cup in den Farben von goldenkeepers.de (Nachtviolett + Gold #C9A24B).
- Achtung: version-c.html ist eine Kopie. Änderungen am Inhalt von B müssen in C nachgezogen werden (oder C neu aus B erzeugen: Stylesheet-Link und Vorschau-Leiste ersetzen).

## 16. Version C: ohne Preise, Look inside ohne Produktbild, Serif-Typo (8.12.2026)
- Nur in Version C: alle Preise entfernt (Eckdaten zeigen „Pflanzplätze 2 · 3 · 4“, Modelle ohne Preisspalte, Box zeigt die gewählte Größe, Anfrage per Mail). In Version B stehen die Preise noch.
- „Look inside“ startet direkt mit den Wurzelfotos, das Produktbild (aironix-seite) ist dort raus.
- Typografie: Geist Bold in Großbuchstaben + Instrument Serif Italic (lokal, OFL) für die zweite Zeile/Akzente: „AIRONIX / Aeroponik“, „STECKEN. / Fertig.“, „LOOK / inside.“, „VIELE PHENOS. / Ein Keeper.“, Akzente mit Lime-Marker.
- version-b.js zeigt ohne data-price die Größe statt des Preises (für B und C gemeinsam).

- Version C Hero: Überschrift jetzt „LOW PRESSURE / Aeroponik“, darüber „Aironix — Handgefertigt in Deutschland“ (8.12.2026).

- Version C Look inside: Produktbild (aironix-seite) wieder als erstes Bild. Zweites Bild getauscht gegen die Wurzelmatte aus IMG_2474.HEIC (neue Datei img/aironix-wurzelmatte-xl.webp, Wurzeln aufgehellt, Arme ausgenommen). Drittes Bild bleibt Tag 23. „Aufbau ohne Werkzeug“ als USP hervorgehoben (Hero, Eckdaten, Aufbau). Überschrift Aufbau: „INNOVATION / aus Deutschland.“ (8.12.2026)
- Version C Hero: „LPS“ groß, darunter „AEROPONIK“ in Unbounded Bold (fonts/unbounded-700.woff2, OFL), Lime. Testschriften und Vergleichsseite gelöscht. (8.12.2026)
- Version C: Kopf und Footer zeigen jetzt das originale Phenoroots-Logo (img/phenoroots-logo.webp aus phenoroots-logo.png) statt Zeichen + getipptem Schriftzug. Cup: großer goldener Hinweis „Alle Plätze sind vergeben“, Wildcard-Knopf und Wildcard-Zeile entfernt, Überschrift „Unsere Projekte“. (8.12.2026)
- Version C: Instagram-Karten im Kontakt (@phenoroots_official, @pamgreen.official, @goldenkeeperscup) und die drei Konten im Footer. @goldenkeeperscup stammt aus den Cup-Unterlagen, nicht von der Nutzerin bestätigt. (8.12.2026)

## 17. Version C ist die Startseite, Rechtsseiten neu (8.12.2026)
- `site/index.html` ist jetzt Version C. Dateien umbenannt: version-b.css → `base.css` (Grundgerüst), version-c.css → `theme.css` (Farben, Schriften), version-b.js → `main.js`.
- Alte Fassungen liegen in `archiv/version-a`, `archiv/version-b`, `archiv/version-c` (nur zum Nachschlagen, dort ohne Bilder/CSS lauffähig nur teilweise). `styles.css` (Version A) ist aus `site/` raus.
- Rechtsseiten (Impressum, Datenschutz, AGB, Widerruf) im neuen Design mit eigenem `legal.css`: dunkler Kopf mit Logo und „Zur Startseite“, heller Inhalt, Footer wie die Startseite.
- Inhaltlich angepasst an „kein Shop“: Bestellung per Anfrage und Angebot per E-Mail (AGB § 2–5), Zahlungswege als Platzhalter, PayPal/Stripe aus Datenschutz und Impressum entfernt, Video als eigenes Hosting erwähnt, alle drei Instagram-Konten in der Datenschutzerklärung.
- Fehler behoben: Das Script des Widerrufsformulars hatte echte Zeilenumbrüche in Zeichenketten und lief deshalb gar nicht. Jetzt geprüft (node --check).
- Offen: Rechtstexte prüfen lassen (vor allem AGB § 2 Vertragsschluss per E-Mail), Impressum-Angaben, Zahlungswege, Versandkosten, Lieferländer, Rücksendekosten, Aufsichtsbehörde, Log-Speicherdauer. Entscheiden, ob die Online-Widerrufsfunktion (Brevo) bleibt; bei Vertragsschluss per E-Mail ist sie wohl nicht vorgeschrieben.

## 18. Aufräumen (09.12.2026)
- Ungenutzte Dateien aus `site/` nach `archiv/ungenutzt/` verschoben (13 Bilder: GreenCut, Maskottchen, alte Logos und Zeichen, Wurzeln-Stecklinge, Vorderansicht; Schriften Inter und Space Grotesk). `site/` ist jetzt 5,6 MB, davon 4,9 MB Video. Geprüft: Alle Verweise in HTML, CSS und JS zeigen auf vorhandene Dateien.
- `site/fonts/LIZENZ.txt` nennt nur noch die genutzten Schriften.
- PROJEKT.md an „kein Shop“ angepasst (Abschnitt 3 Bezahlung, Abschnitt 4 offene Platzhalter nur noch in den Rechtsseiten).
- Die archivierten Versionen A und B laufen ohne diese Dateien nicht mehr vollständig (nur zum Nachschlagen).
- Zahlungswege, Versand und Rücksendung aus den Rechtsseiten genommen (Wunsch der Nutzerin, wird pro Anfrage im Angebot geklärt). AGB § 3–5 verweisen aufs Angebot, Datenschutz nennt Versandunternehmen und Zahlungsdienst allgemein. Widerruf: Kevin entscheidet, dass der Kunde die Rücksendung zahlt. Der Satz „Du trägst die unmittelbaren Kosten der Rücksendung der Waren.“ steht in der Belehrung (ohne ihn müsste Phenoroots zahlen, § 357 Abs. 5 BGB).
- Nächster Schritt: Kevins Angaben Schritt für Schritt eintragen (Name, Anschrift, Telefon, USt-ID, dann Aufsichtsbehörde aus der Anschrift).
