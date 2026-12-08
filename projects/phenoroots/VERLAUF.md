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
6. **Nicht auf die Seite:** Seedstarter, Rootmachine (Prototypen), alte Aktionen („10 Samen gratis“, „50 Stück/Monat“).

## Was fehlt (von Kevin bzw. der Nutzerin)

- [ ] Namen der 5 Aironix-Farben (auf den Fotos: blau, grün, schwarz)
- [ ] Aironix-Varianten mit Preisen
- [ ] LPA-Ratgeber als PDF (nach `site/`) oder Link
- [ ] GreenCut: Foto, Text, Preis, Hersteller
- [ ] Pokal-Fotos (Süddeutscher Cup, Kaliseeds Cup) für die Auszeichnungen
- [ ] Optional: Wurzel-Kopfbild (jetzt steht dort das Phenoroots-Zeichen)
- [ ] Impressum: Inhaber-Name, ladungsfähige Anschrift, Telefon, USt-ID (oder Kleinunternehmer)
- [ ] Lieferzeit, Versandkosten, Lieferländer, Versanddienstleister, wer die Rücksendung zahlt
- [ ] Hersteller Aironix = Phenoroots bestätigen
- [ ] YouTube-Video ansehen und abgleichen: https://www.youtube.com/watch?v=xfPTagIR60Q&t=1177s (war aus der Cloud nicht erreichbar)

## Vor dem Livegang

- [ ] Strato: Mail-Speicher leeren (2/2 GB voll, sonst kommen Mails an info@ zurück)
- [ ] Strato-Support: Backup von vor dem 03.11.2026 (Paket 8885634) und Nameserver-Wechsel klären (Text in PROJEKT.md)
- [ ] PayPal und Stripe schriftlich fragen, ob Aeroponik-Systeme erlaubt sind; Produkttexte ohne Cannabis-Bezug
- [ ] Widerrufsbutton (Pflicht seit 19.06.2026): Das Formular öffnet bisher nur das Mailprogramm. Nötig ist ein Formular, das direkt sendet und automatisch bestätigt (z. B. Cloudflare Pages Function mit Mailversand).
- [ ] Rechtstexte prüfen lassen (Generator mit Update-Service oder Anwalt)
- [ ] Cup-Abschnitt mit PamGreen abstimmen (Cup-Regel: Phenoroots bleibt im Cup unsichtbar)
- [ ] Bezahllinks anlegen und die Buttons „Bezahllink folgt“ ersetzen
- [ ] `noindex`, die `X-Robots-Tag`-Zeile und die Vorschau-Leiste entfernen
- [ ] Cloudflare Pages: `site/` hochladen, danach die Domain nach Weg A oder B aus PROJEKT.md umstellen

## Werkzeuge

- Screenshots wurden mit Playwright gemacht (Desktop 1440 px, Handy 390 px). Ergebnisse in `vorschau/`.
- Bilder wurden mit Python/Pillow freigestellt und als WebP gespeichert (max. 1100 px breit).
