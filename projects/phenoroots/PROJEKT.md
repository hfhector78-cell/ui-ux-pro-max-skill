# phenoroots.de – Neustart (Stand 08.12.2026)

Statischer One-Pager mit kleinem Shop in `site/`. Kein Build nötig: Cloudflare Pages nimmt den Ordner so, wie er ist.
Keine Cookies, kein Tracking, keine Google Fonts (Systemschriften), daher ist kein Cookie-Banner nötig.

## 1. Zuerst: Mail-Speicher (2/2 GB voll)

Solange das Postfach voll ist, kommen Mails an info@phenoroots.de als unzustellbar zurück, auch Bestell- und Widerrufsmails.

1. Strato Webmailer öffnen, „Gesendet“, „Papierkorb“ und „Spam“ leeren. Große Anhänge suchen (nach Größe sortieren).
2. Was bleiben soll: vorher per IMAP mit Thunderbird in einen **lokalen Ordner** verschieben (nicht nur kopieren). Danach auf dem Server löschen.
3. Reicht das nicht, im Kundenlogin prüfen, ob sich der Mail-Speicher im Domain-Schutz-Paket vergrößern lässt.
4. Testmail von außen an info@phenoroots.de schicken.

## 2. Nachricht an den Strato-Support (Backup)

> Betreff: Datensicherung Webspace Paket 8885634 vor dem 03.11.2026
>
> Guten Tag,
>
> mein Paket 8885634 (Domains phenoroots.de und phenoroots.com) wurde am 03.11.2026 auf das Domain-Schutz-Paket umgestellt. Dabei sind der Webspace und die Datenbank meiner WordPress/WooCommerce-Seite weggefallen. Im Kundenkonto finde ich keine Sicherung.
>
> Bitte prüfen Sie, ob noch eine Sicherung von Webspace und MySQL-Datenbank aus der Zeit vor dem 03.11.2026 existiert, und stellen Sie sie mir als Download bereit. Falls das kostenpflichtig ist, nennen Sie mir bitte vorher den Preis.
>
> Außerdem: Kann ich bei diesem Paket die Nameserver der Domains auf einen externen Anbieter (Cloudflare) umstellen, und bleibt die Strato-Mail dabei erhalten, wenn ich die MX-Einträge dort übernehme?
>
> Kundennummer: [ ]
> Mit freundlichen Grüßen
> [Name]

Am schnellsten geht es per Telefon. Backups werden meist nur einige Tage oder Wochen gehalten, also bald anrufen.

## 3. Bezahllinks: Ist Grow-Equipment erlaubt?

**Noch nicht geprüft.** Aus dieser Arbeitsumgebung waren paypal.com und stripe.com nicht erreichbar. Was ich aus der Erinnerung weiß (bitte gegen die aktuellen Seiten prüfen):

- Stripe listet „Drug paraphernalia“ und Cannabis-Produkte bei den eingeschränkten bzw. verbotenen Branchen: https://stripe.com/de/legal/restricted-businesses
- PayPal schließt in seiner Nutzungsrichtlinie Artikel aus, die Drogenkonsum fördern oder „drug paraphernalia“ sind: https://www.paypal.com/de/legalhub/paypal/acceptableuse-full
- Lüftung, Luftreinigung oder Trimmer sind nicht automatisch „Paraphernalia“. Riskant wird es vor allem durch Cannabis-Bezug in Produkttext, Bildern und Shopnamen.

Empfehlung: Vor dem Anlegen der Links bei beiden Anbietern **schriftlich** anfragen, mit Produktbeschreibung und Link auf die Vorschau. Ohne Freigabe droht die Sperre des Kontos samt Guthaben.

Beim Anlegen der Links:
- Bei Stripe Payment Links Lieferadresse abfragen und die AGB-Zustimmung einschalten (URL `https://phenoroots.de/agb.html`).
- Bei PayPal einen Zahlungslink pro Variante anlegen, Versand einrechnen.
- Danach in `site/index.html` die Buttons „Bezahllink folgt“ ersetzen durch `<a class="btn btn-gold" href="LINK">Weiter zur Bezahlung</a>`.

## 4. Inhalte und Platzhalter (gelb markiert, `class="todo"`)

**Schon eingebaut:** Hero-Text, Aironix-Beschreibung und Ausstattung, Hersteller Aironix = Phenoroots, alle 6 Auszeichnungen.

**Nicht auf die Seite:** Seedstarter, Rootmachine (Prototypen), alte Aktionen („10 Samen gratis“, „50 Stück/Monat“), Aironix-Leasing (am 08.12. entfernt).

**Bilder:** In `site/img/` liegen das Phenoroots-Logo (hell, freigestellt), das Phenoroots-Zeichen im Kopf, das Aironix-Zeichen und eine Aironix-Galerie (blau, grün, schwarz, Vorder- und Seitenansicht).
Bewusst nicht verwendet: das Foto mit Pflanzen im System (Cannabis-Bezug, Risiko bei KCanG § 6 und bei PayPal/Stripe) und die Unboxing-Grafik (Fremdmarke „Easy Growing“, Textgrafik).
Fehlt noch: Pokal-Fotos (Süddeutscher Cup, Kaliseeds Cup), GreenCut-Foto.

| Was | Wo | Von wem |
|---|---|---|
| Inhaber-Name, ladungsfähige Anschrift, Telefon | Impressum, Datenschutz, AGB, Widerruf | Kevin |
| USt-ID (oder Kleinunternehmer § 19 UStG, dann „inkl. MwSt.“ im Shop ändern) | Impressum, Shop | Kevin |
| Aironix: Varianten und Preise, Namen der 5 Farben (auf den Fotos: blau, grün, schwarz – welche 2 fehlen?) | Shop | Kevin |
| Download-Link LPA-Ratgeber (PDF in `site/` legen oder externer Link) | Shop | Kevin |
| GreenCut: Beschreibung, Preis, Foto, Hersteller | Shop | Kevin |
| Lieferzeit, Versandkosten, Lieferländer, Versanddienstleister | Shop, AGB, Datenschutz | Kevin |
| Rücksendekosten: wer trägt sie? | Widerruf | Kevin |
| Aufsichtsbehörde des Bundeslands | Datenschutz | ergibt sich aus der Anschrift |
| Log-Speicherdauer laut Cloudflare | Datenschutz | beim Einrichten |
| App-Funktionen, Beratungsthemen (vorerst „auf Anfrage“) | CSC-Service | später |

## 5. Vor dem Livegang klären

- **Widerrufsbutton:** Seit 19.06.2026 müssen Online-Shops eine Widerrufsfunktion anbieten, die direkt absendet und den Eingang bestätigt. Die Vorschau hat nur ein Formular, das das Mailprogramm öffnet. Es fehlt ein echtes Formular. Möglich sind eine Cloudflare Pages Function mit Mailversand oder ein DSGVO-tauglicher Formulardienst. Den Wortlaut der Muster-Belehrung gegen die seit 19.06.2026 gültige Fassung prüfen.
- **Rechtstexte prüfen lassen:** Die Texte sind ein sauberer Entwurf, aber keine Rechtsberatung. Für einen Shop lohnt sich ein Generator mit Update-Service (z. B. IT-Recht Kanzlei, Händlerbund) oder eine kurze anwaltliche Prüfung.
- **KCanG § 6 (Werbeverbot für Cannabis und Anbauvereinigungen):** Die Produkte als Technik beschreiben, ohne Cannabis zu bewerben.
- **Golden Keepers Cup:** Laut den Cup-Regeln soll Phenoroots im Cup unsichtbar bleiben. Die Gegenrichtung (Phenoroots verlinkt den Cup) ist nicht ausdrücklich geregelt. Mit PamGreen abstimmen, ob der Abschnitt so bleibt.

## 6. Hosting und Domain

**Vorschau (jetzt):** In Cloudflare: Workers & Pages → Erstellen → Pages → „Assets direkt hochladen“, Projektname `phenoroots`, den Ordner `site/` hochladen. Ergebnis: `https://phenoroots.pages.dev`. Die Vorschau ist mit `noindex` gesperrt.

**Livegang (erst nach Freigabe)**, zwei Wege:

A) **Nameserver zu Cloudflare** (Domain bleibt bei Strato registriert):
1. In Strato **alle** DNS-Einträge abschreiben bzw. als Screenshot sichern: MX, TXT (SPF, DKIM, DMARC), CNAMEs (z. B. autoconfig, autodiscover). Für .de **und** .com.
2. Domain in Cloudflare hinzufügen (Free-Plan) und prüfen, ob Cloudflare alle Einträge übernommen hat. Die Mail-Einträge 1:1 übernehmen, und zwar auf „DNS only“ (graue Wolke), nicht über den Proxy.
3. In Strato die Nameserver auf die beiden Cloudflare-Nameserver umstellen.
4. In Pages → Custom domains `phenoroots.de` und `www.phenoroots.de` hinzufügen. `.com` per Redirect-Regel auf `.de` leiten.
5. Danach eine Testmail senden und empfangen.

B) **DNS bleibt bei Strato** (weniger Risiko für die Mail):
1. In Strato einen CNAME `www` → `phenoroots.pages.dev` anlegen und in Pages `www.phenoroots.de` als Custom Domain eintragen.
2. Die Hauptdomain `phenoroots.de` per Strato-Weiterleitung auf `https://www.phenoroots.de` leiten. Prüfen, ob die Weiterleitung HTTPS kann.
3. Mail-Einträge bleiben unangetastet.

Die alte A-Record-IP 81.169.145.72 wird bei beiden Wegen ersetzt.

**Beim Livegang:** In allen HTML-Dateien `<meta name="robots" content="noindex, nofollow">` löschen, in `site/_headers` die Zeile `X-Robots-Tag: noindex` löschen und die Vorschau-Leiste (`preview-bar`) entfernen.
