# phenoroots.de – Neustart (Stand 09.12.2026)

Statischer One-Pager in `site/` (Aironix, Projekte, Kontakt; kein Shop, Bestellung per Anfrage). Kein Build nötig: Cloudflare Pages nimmt den Ordner so, wie er ist.
Keine Cookies, kein Tracking, keine Google Fonts (Schriften lokal in `site/fonts/`), daher ist kein Cookie-Banner nötig.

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

## 3. Bezahlung (kein Shop mehr)

Seit 08.12.2026 gibt es keinen Shop und keine Bezahllinks. Kunden fragen per E-Mail an („Jetzt anfragen“ mit der gewählten Größe im Betreff), Phenoroots schickt ein Angebot per E-Mail (AGB § 2–5). Die Zahlungswege stehen im Angebot und müssen noch in AGB § 4 und Datenschutz eingetragen werden.

Falls später PayPal oder Stripe dazukommen: Beide schränken „Drug paraphernalia“ und Cannabis-Bezug ein (https://stripe.com/de/legal/restricted-businesses, https://www.paypal.com/de/legalhub/paypal/acceptableuse-full). Vorher **schriftlich** anfragen, sonst droht die Kontosperre samt Guthaben. Produkttexte und Bilder ohne Cannabis-Bezug halten.

## 4. Inhalte und Platzhalter (gepunktet unterstrichen, `class="todo"`)

**Startseite (`index.html`, frühere Version C):** keine Platzhalter mehr, keine Preise, kein GreenCut, kein LPA-Ratgeber. Modelle 2, 3 und 4 Pflanzplätze, Anfrage per Mail.

**Nicht auf die Seite:** Seedstarter, Rootmachine (Prototypen), alte Aktionen („10 Samen gratis“, „50 Stück/Monat“), Aironix-Leasing, GreenCut, Preise.

**Bilder:** `site/img/` enthält nur noch, was die Seiten nutzen. Nicht mehr genutzte Bilder und Schriften (GreenCut, Maskottchen, alte Logos, Inter, Space Grotesk) liegen in `archiv/ungenutzt/` (09.12.2026).
Bewusst nicht verwendet: das Foto mit Pflanzen im System (Cannabis-Bezug, KCanG § 6), die Unboxing-Grafik (Fremdmarke „Easy Growing“), Anleitungsgrafiken mit gezeichneten Cannabispflanzen, Urkunde Kaliseeds.

Offene Platzhalter (nur in den Rechtsseiten, `grep -n 'class="todo"' site/*.html`):

| Was | Wo | Von wem |
|---|---|---|
| Inhaber-Name, ladungsfähige Anschrift, Telefon | Impressum, Datenschutz, AGB, Widerruf | Kevin |
| USt-ID (oder Kleinunternehmer § 19 UStG, dann AGB § 3 „enthalten die Umsatzsteuer“ ändern) | Impressum, AGB | Kevin |
| Zahlungswege | AGB § 4, Datenschutz | Kevin |
| Versandkosten, Lieferländer, Versanddienstleister | AGB, Datenschutz | Kevin |
| Rücksendekosten: wer trägt sie? | Widerruf | Kevin |
| Datum der Freigabe („Stand“) | AGB, Datenschutz, Widerruf | beim Livegang |
| Aufsichtsbehörde des Bundeslands | Datenschutz | ergibt sich aus der Anschrift |
| Log-Speicherdauer laut Cloudflare | Datenschutz | beim Einrichten |

## 5. Vor dem Livegang klären

- **Widerrufsbutton (gebaut am 08.12.2026):** `functions/api/widerruf.js` nimmt das Formular auf `widerruf.html#widerrufen` an, schickt den Widerruf an info@ und dem Kunden sofort eine Eingangsbestätigung mit Inhalt, Datum, Uhrzeit und Vorgangsnummer. Mailversand über Brevo (EU, Paris, Gratis-Tarif reicht). Im Footer jeder Seite steht der Link „Vertrag widerrufen“. Ist der Dienst nicht erreichbar, öffnet das Formular als Rückfall das Mailprogramm. Einrichtung siehe Abschnitt 7. Den Wortlaut der Muster-Belehrung trotzdem gegen die seit 19.06.2026 gültige Fassung prüfen.
- **Rechtstexte prüfen lassen:** Die Texte sind ein sauberer Entwurf, aber keine Rechtsberatung. Dafür lohnt sich ein Generator mit Update-Service (z. B. IT-Recht Kanzlei, Händlerbund) oder eine kurze anwaltliche Prüfung.
- **KCanG § 6 (Werbeverbot für Cannabis und Anbauvereinigungen):** Die Produkte als Technik beschreiben, ohne Cannabis zu bewerben.
- **Golden Keepers Cup:** Laut den Cup-Regeln soll Phenoroots im Cup unsichtbar bleiben. Die Gegenrichtung (Phenoroots verlinkt den Cup) ist nicht ausdrücklich geregelt. Mit PamGreen abstimmen, ob der Abschnitt so bleibt.

## 6. Hosting und Domain

**Vorschau (jetzt):** Wegen der Widerrufsfunktion nicht per Drag-and-drop hochladen (dabei fällt der Ordner `functions/` weg), sondern mit Wrangler aus `projects/phenoroots/`:

```bash
npx wrangler login
npx wrangler pages project create phenoroots --production-branch main   # nur beim ersten Mal
npx wrangler pages deploy site --project-name phenoroots
```

Wrangler findet `functions/` automatisch im aktuellen Ordner. Ergebnis: `https://phenoroots.pages.dev`. Die Vorschau ist mit `noindex` gesperrt.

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

## 7. Widerrufsfunktion einrichten (Brevo)

1. Konto bei brevo.com anlegen (Gratis-Tarif). Im Konto den Auftragsverarbeitungsvertrag (DPA) annehmen.
2. Absender-Domain phenoroots.de authentifizieren: Brevo zeigt TXT- bzw. DKIM-Einträge, die bei Strato (oder Cloudflare, je nach Weg A/B) eingetragen werden. Bestehende SPF-Zeile **ergänzen**, nicht ersetzen (es darf nur eine SPF-Zeile geben).
3. Absender anlegen, z. B. `widerruf@phenoroots.de` (muss kein echtes Postfach sein, Antworten gehen per Reply-To an info@).
4. API-Schlüssel erzeugen (SMTP & API → API Keys).
5. In Cloudflare die Variablen setzen (aus `projects/phenoroots/`):
   ```bash
   npx wrangler pages secret put BREVO_API_KEY --project-name phenoroots
   npx wrangler pages secret put MAIL_FROM --project-name phenoroots   # widerruf@phenoroots.de
   npx wrangler pages secret put MAIL_TO --project-name phenoroots     # info@phenoroots.de
   ```
   Danach neu deployen.
6. Test: Auf `https://phenoroots.pages.dev/widerruf.html#widerrufen` einen Testwiderruf mit eigener Adresse absenden. Es müssen zwei Mails ankommen (an info@ und an die eigene Adresse). **Vorher den Strato-Mail-Speicher leeren**, sonst kommt die Mail an info@ nicht an.
7. Datenschutzerklärung: Brevo-Anschrift im Abschnitt „Widerruf über die Website“ mit dem DPA abgleichen.

Antworten der Funktion: 200 ok, 422 Eingabe unvollständig, 503 Variablen fehlen, 502 Brevo hat abgelehnt (Details im Cloudflare-Log unter Pages → Functions → Echtzeit-Logs).
