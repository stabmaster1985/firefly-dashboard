# Firefly Dashboard

Ein modernes, schreibgeschütztes Web-Dashboard für [Firefly III](https://www.firefly-iii.org/) –
als frischere Alternative zur Standardoberfläche, wenn du deine Finanzen einfach nur **anschauen** willst.

[![Unterstützen per PayPal](https://img.shields.io/badge/Unterst%C3%BCtzen-PayPal.me-0070ba?logo=paypal&logoColor=white)](https://www.paypal.me/FrankTylinski)

![Übersicht: Nettovermögen, Einnahmen, Ausgaben, Saldo, Hinweise, Cashflow und Konten](docs/screenshots/uebersicht.png)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/kategorien.png" alt="Kategorien: Vergleich mit Vorperiode, Anteil, Veränderung und Verlauf je Kategorie"><br><b>Kategorien</b> – Vergleich, Anteile, Verlauf</td>
    <td width="50%"><img src="docs/screenshots/haendler.png" alt="Händler: Ausgaben je Händler mit Vorjahr, Häufigkeit und Ø Betrag"><br><b>Händler</b> – wo das Geld hingeht</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/fragen.png" alt="Fragen: Chat mit den eigenen Finanzdaten, z. B. Top-Händler und Monatsvergleich"><br><b>Fragen</b> – mit den eigenen Daten chatten</td>
    <td><img src="docs/screenshots/jahresrueckblick.png" alt="Jahresrückblick: Einnahmen, Ausgaben, Gespart, Monat für Monat, Highlights und Ausgaben-Kalender"><br><b>Jahresrückblick</b> – Monate, Highlights, Kalender</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/labor.png" alt="Kategorien-Labor: Probe-Kategorisierung mit Fortschritt je Kategorie"><br><b>Labor</b> – Regeln ausprobieren, ohne Firefly zu ändern</td>
    <td><img src="docs/screenshots/labor-ki.png" alt="Labor mit KI: vorgeschlagene Kategorien und die Händler dahinter"><br><b>KI im Labor</b> – Vorschläge prüfen und korrigieren</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/csv-abgleich.png" alt="CSV-Abgleich: Archiv nach Konto mit Abgleich gegen Firefly"><br><b>CSV-Abgleich</b> – Bank-CSVs nach Konto, fehlende Einträge markiert</td>
    <td><img src="docs/screenshots/aufraeumen.png" alt="Daten aufräumen: ähnliche Gegenkonten zusammenführen"><br><b>Aufräumen</b> – doppelte Gegenkonten zusammenführen</td>
  </tr>
</table>

<p align="center"><img src="docs/screenshots/monatsbericht.png" width="720" alt="Monatsbericht: Einnahmen, Ausgaben, Saldo, das Wichtigste und Kategorien gegen den Schnitt"><br><b>Monatsbericht</b> – ein Monat auf einer Seite, druckbar und als PDF</p>

<p align="center"><img src="docs/screenshots/zuordnen.png" width="720" alt="Zuordnen: automatische Kategorien aus Händlern – Abdeckung, offene Händler, Zuordnungen"><br><b>Zuordnen</b> – Kategorien automatisch aus den Händlern (Netto, Aldi, Lidl → Lebensmittel)</p>

<p align="center"><img src="docs/screenshots/aufgaben.png" width="720" alt="Aufgaben: offene Pflege-Punkte mit Anzahl und alle Werkzeuge"><br><b>Aufgaben</b> – was gerade zu tun ist, mit Sprung zur passenden Stelle</p>

<p align="center"><img src="docs/screenshots/nurdashboard.png" width="720" alt="Nur im Dashboard: was nicht in Firefly steht, mit Sicherung"><br><b>Nur im Dashboard</b> – was nicht in Firefly steht, Sicherung herunterladen und zurückspielen</p>

<p align="center"><img src="docs/screenshots/handy.png" width="600" alt="Am Handy: Übersicht hell und Labor dunkel"><br><b>Am Handy</b> – hell und dunkel, installierbar als App</p>

<sub>Alle Bilder zeigen die Demo-Daten (<code>npm run demo</code>), keine echten Finanzen.</sub>

- **Aufgaben** (Pflegen) – alles, was gerade zu tun ist, auf einen Blick: Händler ohne Kategorie,
  ungeprüfte automatische Zuordnungen, Zuordnungen nur im Dashboard, doppelte Buchungen, überfällige
  Importe, falsch zugeordnete und ähnliche Gegenkonten, Kündigungsfristen, laufende Übertragung – mit
  Anzahl und Sprung zur Karte; darunter alle Pflege-Werkzeuge an einer Stelle
- **Suche oben** (Taste `/` oder Strg+K) – findet auch **Funktionen**: „zusammenführen“, „verschieben“,
  „Kündigungsfrist“, „aufteilen“ … springt direkt zur passenden Karte (aufgeklappt und hervorgehoben);
  dazu Kategorien, Tags, Empfänger, Konten und Volltext in den Buchungen
- **Menü** – nach Aufgaben gruppiert (Überblick, Ausgaben verstehen, Buchungen & Fragen, Pflegen,
  Werkzeuge); Gruppen lassen sich auf- und zuklappen (merkt sich das Gerät, „Werkzeuge“ ist anfangs
  zu). Kleine Zahlen zeigen, wo etwas zu tun ist: offene Händler bei „Zuordnen“, Hinweise bei
  „Prüfen“, nahe Kündigungsfristen bei „Wiederkehrend“. Am Handy steht unten eine Leiste mit vier
  Seiten; „Mehr“ öffnet alle Seiten mit Suchfeld, dort legt „Untere Leiste anpassen“ fest, welche
  vier Seiten unten stehen
- **Übersicht** – Nettovermögen, Einnahmen und Ausgaben mit Vergleich zur Vorperiode, Saldo &
  Sparquote, Cashflow der letzten 12 Monate, **Ausgaben im Monatsverlauf** (Summe Tag für Tag gegen
  den Schnitt der 6 Monate davor – „am 15. sonst 48 % ausgegeben, diesen Monat 61 %“, mit Hochrechnung
  aufs Monatsende), **Geldfluss-Diagramm** (Einnahmen → Ausgaben →
  Gespart; Klick auf einen Block oder ein Band zeigt die Buchungen dazu, mit Sprung zur Analyse
  oder ins Labor), Ausgaben nach Kategorie, größte Veränderungen je Kategorie und letzte Buchungen
- **Kategorien** – die Analyse-Seite für Ausgaben und Einnahmen:
  - Vergleichstabelle (sortierbar) mit Betrag, Anteil, Vorperiode, Veränderung, Ø pro Monat und
    Mini-Verlauf je Kategorie
  - Top 5 im Monatsverlauf als gestapeltes Diagramm
  - Monatsmatrix (Kategorien × Monate) als Heatmap mit Summen und Durchschnitt
  - **Monate vergleichen**: 2–6 beliebige Monate nebeneinander als Matrix (z. B. die letzten 3, oder
    November ggü. dem Vorjahres-November), je Feld die Veränderung zum Vormonat, rechts letzter ggü. erstem
    Monat; oben in Klartext, wo du am meisten mehr bzw. weniger ausgegeben hast; Klick zeigt die Buchungen
  - Verteilung: Anteils-Leiste, Ausgaben nach Wochentag und nach Betragshöhe
  - Detailseite je Kategorie bzw. Tag mit **Kalender** der letzten 12 Monate (ein Feld pro Tag wie im
    Jahresrückblick – wann fällt „Restaurant“ an, werktags oder am Wochenende? Klick zeigt die Buchungen)
  - Hinweis, wie viel noch „Ohne Kategorie“ ist
- **Tags** – dieselbe Analyse (Vergleich, Matrix, Detailseite) nach Tags, z. B. „Urlaub 2026“
  quer über alle Kategorien; die Tag-Seite zeigt außerdem den Tag **als Projekt**: Kosten gesamt über
  die ganze Zeit (abzüglich Erstattungen), Zeitraum, Aufteilung nach Kategorie und größte Posten
- **Wiederkehrend** – erkennt regelmäßige Zahlungen (Abos, Versicherungen, Miete …) automatisch
  aus den Buchungen der letzten 24 Monate: Rhythmus, typischer Betrag, Kosten pro Jahr,
  nächste erwartete Zahlung, vermutlich beendete Verträge. Erkennt auch Abos, die über PayPal
  & Co. laufen; Empfindlichkeit Streng/Normal/Locker umschaltbar. **Filter nach Rhythmus**
  (wöchentlich, monatlich, vierteljährlich, jährlich … – mehrere wählbar), **„Demnächst fällig“**
  (alle erwarteten Termine bis zum nächsten Gehalt oder der nächsten 14/30/60/90 Tage mit Summe je Monat und laufender Summe –
  auch schon fällige, die noch nicht importiert sind: Termine nach der letzten Buchung des Kontos zählen ab heute mit, ebenso in
  der Kontostand-Vorschau samt den übrigen Ausgaben dieser Tage)
  und **Summen**: unter der Tabelle für alles Angezeigte (je Monat / je Jahr), per Häkchen für eine
  eigene Auswahl (z. B. alle Versicherungen). Außerdem:
  - **Kontostand-Vorschau**: aktueller Kontostand eines Kontos, dann Tag für Tag die erwarteten
    regelmäßigen Ein- und Ausgänge (bis zum Ende des Gehaltsmonats laut eingestelltem Gehaltstag, bis zum
    erkannten Gehaltseingang oder 30/60/90 Tage), auf Wunsch mit dem
    Tagesdurchschnitt der übrigen Ausgaben der letzten 90 Tage – mit Verlauf, tiefstem Stand und
    Warnung, wenn es knapp wird oder ins Minus geht
  - **Verträge & Kündigungsfristen**: je Eintrag (✎) Vertragsende, Kündigungsfrist, automatische
    Verlängerung und Notiz; 30 Tage vor Fristablauf erscheint ein Hinweis in der Übersicht, geht
    per Automation „Warnungen“ an n8n und als Sensor „Nächste Kündigungsfrist“ an Home Assistant
  - **Rücklage für seltene Zahlungen**: vierteljährliche bis jährliche Beträge – was dauerhaft je
    Monat zurückzulegen ist und was bis zum jeweils nächsten Termin noch fehlt
  - **Fest verplant vs. frei verfügbar**: Anteil der festen Zahlungen am Einkommen über 24 Monate
    (Jahreszahlungen ÷ 12, Einkommen geglättet) – wie viel bleibt nach den Fixkosten, und ist der
    Anteil ggü. dem Vorjahr gestiegen?
  - **Korrigieren**: Fehlerkennungen (z. B. regelmäßig Tanken) ausblenden – sie zählen dann nirgends
    mehr mit; Verträge, die (noch) nicht erkannt werden, von Hand anlegen. Gespeichert in
    `DATA_DIR/recurring.json`, gilt auf allen Geräten
- **Prognose** (Schalter oben rechts, standardmäßig aus) – Hochrechnung bis zum Ende des
  laufenden Zeitraums, auf der Übersicht zusätzlich **im Detail**: die einzelnen erwarteten
  Termine (aus den wiederkehrenden Zahlungen) und die geschätzten weiteren Ausgaben je Kategorie. Gerechnet wird mit dem, was in den Vormonaten im restlichen Teil des
  Monats typischerweise noch dazukam – bereits gebuchte Fixkosten wie die Miete werden also
  nicht doppelt hochgerechnet
- **Auffällige Monate** – in Matrix und Detailseite markiert, wenn ein Monat mindestens 50 %
  über dem üblichen Monat der Kategorie liegt
- **Filter überall** – Listen und Tabellen haben ein eigenes Filterfeld; auf den Analyse-Seiten
  zusätzlich eine Auswahl mit Häkchen, um gezielt einzelne Kategorien/Tags zu vergleichen
- **Klick auf einen Balken** (Top-5-Verlauf, Monatsverlauf der Detailseite) oder ein
  **Matrixfeld** klappt direkt darunter die Buchungen dieses Monats auf – sortierbar, filterbar,
  mit Link in Firefly. Im gestapelten Diagramm zeigt ein Segment nur diese Kategorie, ein Klick
  neben die Segmente alle Kategorien des Monats
- **Buchungsdetails überall** – jede Buchung in jeder Liste (Übersicht, Buchungen, Kategorien,
  Monats-Drilldown, Kategorisierungshilfe, Kontoseite, Labor, Jahresrückblick) klappt per Klick
  auf: Datum, Art, Betrag, Von/An mit IBAN, Kategorie, Budget, Rechnung, Tags, Notizen, Referenzen,
  SEPA-Angaben und ID – dazu **In Firefly öffnen** und **In Firefly bearbeiten**. Konten und
  Kategorien darin sind verlinkt
- **Kategorie und Tags direkt ändern** – in den Buchungsdetails Kategorie setzen sowie Tags
  hinzufügen/entfernen; das Dashboard startet dafür einen n8n-Workflow (Vorlage
  `n8n/firefly-buchung-bearbeiten.json`), der die Änderung über die Firefly-API speichert
- **Kategorie-Detail** – Monatsverlauf mit Durchschnittslinie, Spitzenmonat, Anzahl und Ø pro
  Buchung, Top-Empfänger und alle Buchungen der Kategorie (nach Datum oder Betrag)
- **Vorschläge zum Kategorisieren** (Detailseite „Ohne Kategorie“) – je Buchung eine Kategorie aus
  ähnlichen, schon kategorisierten Buchungen; übernehmen oder andere wählen, bei mehreren
  Buchungen desselben Händlers mit „alle … von“ für alle auf einmal (über n8n). Für künftige
  Buchungen eines Händlers: **Zuordnen**
- **Auswahlliste beim Tippen** – alle Felder für Kategorie, Tag oder Gegenkonto zeigen, was es
  schon gibt, warnen vor fast gleichen Namen („Meintest du? Lebensmittel“) und markieren, was neu
  angelegt würde – so entstehen keine doppelten Kategorien; funktioniert auch am Handy
- **Buchungen** – Liste mit Kategorie-Filter und Volltextsuche (inkl. Firefly-Suchoperatoren wie
  `category_is:"Lebensmittel"`, `amount_more:100`, `description_contains:`, `notes_contains:`),
  Filter nach Art, Details per Klick. Treffer lassen sich anhaken (auch alle auf einmal und über
  mehrere Suchen hinweg) und gesammelt bearbeiten: **Kategorie setzen**, **Tag hinzufügen** (über
  n8n), **Verschieben** (anderer Empfänger/Gegenkonto, als Auftrag auf dem Server, ohne IBAN) oder
  **Als Gruppe ins Labor** – das funktioniert auch für Buchungen, die älter als die
  24 Monate des Labors sind (die Gruppe merkt sich, wo sie in Firefly liegen)
- **Konten** – Kontostände und Verlauf als Liniendiagramm, **Vermögensverlauf** über 1–10 Jahre
  (Monatsendstände je Konto und gesamt, Veränderung, Ø pro Monat, Höchststand) samt **Veränderung je
  Monat** als Balken (Plus/Minus, bester und schwächster Monat, letzte 12 Monate), Verbindlichkeiten; Klick auf ein
  Konto öffnet die **Kontoseite** mit Saldo-Verlauf, Ein-/Ausgängen je Monat, Verteilung nach
  Kategorie und allen Buchungen (Details per Klick)
- **Ziele je Kategorie** – Monatsziel direkt im Dashboard festlegen (unabhängig von
  Firefly-Budgets): Fortschritt in der Übersicht, Spalte in der Kategorien-Tabelle, Markierung
  in der Matrix und Ziel-Linie im Monatsverlauf; mit Prognose auch „wird knapp“
- **Hinweise** – große Ausgaben, Abos mit neuem Betrag, ausgebliebene Zahlungen und Buchungen
  ohne Kategorie auf einen Blick
- **Kategorisierungshilfe** – für Buchungen „Ohne Kategorie“ ein Vorschlag aus ähnlichen
  früheren Buchungen; per Klick an n8n übergeben oder direkt in Firefly öffnen
- **KI-Analyse mit Ollama** (im Labor, optional) – ein lokales Sprachmodell bewertet jeden
  Händler: Kategorie, Tags, Bedarf (notwendig / sinnvoll / verzichtbar) und Sicherheit; schlägt
  auch neue Kategorien/Tags vor (als „neu“ markiert) und kann ein eigenes Kategoriesystem entwerfen
- **Fragen** – mit den eigenen Daten chatten: „Wie viel habe ich im letzten Monat bei Amazon
  ausgegeben?“, „Top 5 Händler der letzten 3 Monate“, „Lebensmittel dieses Jahr im Vergleich zum
  Vorjahr“, „Restaurant pro Monat“, „größte Ausgaben im September“, „wie oft bei REWE seit
  Januar“, „Was habe ich im Oktober mehr ausgegeben als im September?“ (Änderung je Händler
  oder Kategorie, gleich gebliebene Posten ausgeblendet). Die Frage wird in eine Abfrage übersetzt (Zeitraum inkl. Gehaltsmonat, Händler,
  Kategorie, Tag, Einnahmen/Ausgaben, Summe/Anzahl/Liste/Top/Verlauf/Vergleich) – häufige Fragen
  ohne KI, ungewöhnliche mit Ollama (Modell aus dem Labor; Einstellung „Verstehen“). **Die Zahlen
  rechnet immer das Dashboard exakt aus den Firefly-Buchungen**, die KI rechnet nichts. Jede
  Antwort zeigt, wie die Frage verstanden wurde, und die Buchungen dahinter; ohne Zeitangabe
  gelten die letzten 12 Monate. Der Verlauf bleibt im Browser
- **Händler** – Händler nach Ausgaben der letzten 12 Monate mit Vorjahresvergleich, Häufigkeit
  („2,3× pro Woche“), Ø Betrag, Kategorie; **Preise von Abos & Verträgen** (wann welche feste Zahlung
  teurer wurde – „Netflix 12,99 € → 13,99 € am 12.04.“ – und deine Teuerung bei festen Kosten: dieselben
  Zahlungen heute ggü. vor 12 Monaten, aufs Jahr gerechnet), Preisentwicklung beim Einkauf (Ø Betrag
  letzte 6 Monate ggü. den 6 davor), neue Händler (60 Tage) und – mit KI-Bewertung aus dem Labor – **Sparpotenzial**: je
  Monat notwendig / sinnvoll / verzichtbar und wo am meisten Verzichtbares anfällt. Händler werden
  wie im Labor erkannt (bei „Kartenzahlung“ ohne Empfänger aus Beschreibung bzw. Notizen)
- **Kategorien-Labor** – alle Buchungen (24 Monate) probeweise neu kategorisieren und taggen,
  ohne Firefly anzufassen: eigene Regeln („Empfänger enthält REWE → Lebensmittel“, Betrag
  zwischen …, Tags), automatische Tags (Abo, Online, Bargeld, Wochenende, große Ausgabe,
  Kleinbetrag) und Regel-Vorschläge aus deinen Daten (uneinheitlich kategorisierte Empfänger,
  Buchungen ohne Kategorie, bekannte Händler; Zahlungsdienste wie PayPal nach Buchungstext).
  Vorher/Nachher je Kategorie, Auswertung nach Tags, Export als **Firefly-Regeln** (JSON),
  CSV oder Übergabe an n8n. Mit **In Firefly anlegen** werden die Regeln per n8n als echte
  Firefly-Regeln in einer eigenen Regelgruppe angelegt und abgeglichen (geänderte Regeln
  aktualisiert, im Labor gelöschte entfernt) – auf Wunsch gleich auf alle vorhandenen Buchungen
  angewendet. Danach kategorisiert Firefly neue Buchungen beim Import selbst
  - **Tags & Kategorien-Struktur** (rein lokal, ohne KI): schlägt Tags für Themen vor, die im
    Verwendungszweck bei mehreren Empfängern auftauchen (z. B. „Kita“), erkennt Reisen (mehrere
    sonst unbekannte Händler in wenigen Tagen → „Reise Riva 2026“) und schlägt vor, Kategorien
    zusammenzufassen (ähnliche Namen wie „KFZ“/„Auto“, gemeinsame Empfänger, sehr kleine
    Kategorien) oder aufzuteilen (z. B. „Shopping“ in Elektronik, Kleidung, Wohnen …). Jeder
    Vorschlag zeigt die betroffenen Buchungen und wird per „Übernehmen“ zu Labor-Regeln;
    Regeln können dafür auch ein Datum (zwischen) enthalten
  - **Kategorie/Tag schnell setzen** – Buchungen anhaken, in der Leiste unten Kategorie „Setzen“
    bzw. Tag „Hinzufügen“: legt eine Gruppe mit diesem Namen an (oder ergänzt sie) und übernimmt
    sie gleich als Labor-Regel; nach Firefly geht es über „Nach Firefly übertragen“ in der Gruppe
  - **Gruppen** – Buchungen selbst zusammenstellen (Häkchen in allen Labor-Listen oder „Als Gruppe
    bearbeiten“ bei einem Vorschlag), Namen und Art (Kategorie/Tag) frei wählen und mit
    **„Ähnliche finden“** schrittweise erweitern: gleiche Empfänger, seltene gemeinsame Wörter im
    Verwendungszweck, ähnliche Beträge – jeweils mit Begründung, sehr ähnliche schon angehakt.
    Was nicht passt, als „gehört nicht dazu“ markieren; das verbessert die nächste Suche. Zum
    Schluss bildet das Labor daraus möglichst wenige Regeln, die keine Buchung außerhalb der
    Gruppe treffen (dauerhaft, auch für künftige Buchungen); der Rest wird einmalig gesetzt.
    Gruppen werden Schritt für Schritt auf dem Server gespeichert – über Tage, Geräte und
    Updates hinweg; gelöschte liegen 30 Tage im Papierkorb. **„Nach Firefly übertragen“** überträgt
    nur diese eine Gruppe: ihre Regeln landen in einer eigenen Firefly-Regelgruppe
    („Dashboard: <Name>“, auch nach Umbenennen wiedergefunden), werden auf Wunsch auf alle
    vorhandenen Buchungen bzw. die letzten 24 Monate angewendet, und die einzelnen Buchungen
    werden direkt gesetzt. Erneutes Übertragen aktualisiert die Regeln statt sie zu verdoppeln
  - **Einschränken** – Zeitraum, Konto, Kategorie, Suchtext und Betrag grenzen alles im Labor ein
    (Fortschritt, Vorschläge, Buchungen, „Ähnliche finden“, Übergabe an n8n); Regeln aus Gruppen
    werden trotzdem gegen alle Buchungen geprüft, damit sie außerhalb keine Fehltreffer erzeugen
  - **Fortschritt** – zeigt, was schon erledigt ist (in einer Gruppe, von einer Labor-Regel erfasst
    oder als **„passt so“** markiert) und was noch offen ist, aufgeteilt nach Kategorie oder
    Empfänger; Klick filtert die Buchungsliste auf genau diese offenen Buchungen. „Passt so“ geht
    einzeln in der Zeile oder gesammelt (Häkchen bzw. „Alle angezeigten auswählen“). Die
    Gruppenliste filtert nach „Offen“, „Nicht in Firefly“ und „Geändert seit Übertragung"
- **Zuordnen** – automatische Kategorien: Buchungen ohne Kategorie in Firefly bekommen im
  Dashboard eine, abgeleitet aus dem Händler – Netto, Aldi und Lidl laufen so unter „Lebensmittel“
  zusammen. Reihenfolge: deine Zuordnung (einzelne Buchung, dann Händler) → deine Regeln aus dem
  Labor → deine Import-Zuordnung (Übersetzungstabelle „Händler → Kategorie“ der Data-Importer-
  Konfiguration) → gelernt aus deinen schon kategorisierten Buchungen → eingebaute Händlerliste
  (Aldi, Rewe, Shell, Telekom …) → KI-Bewertung. Kategorien aus Firefly (z. B. beim Import gesetzt)
  bleiben immer, wie sie sind. Die Seite zeigt die Abdeckung (Kategorie aus Firefly / automatisch /
  offen), die offenen Händler nach Betrag und die automatischen Zuordnungen zum Prüfen – standardmäßig
  nur, was du noch nicht bestätigt („✓ Passt“) oder geändert hast, so wird die Liste kürzer
  (Bestätigtes unter „Von dir bestätigt“, mit Status „nur Dashboard“ / „in Firefly“); eine
  Zuordnung gilt für alle Buchungen des Händlers, auch künftige. **Aufteilen:** Stecken hinter einem Händler verschiedene
  Verträge (Versicherer mit Kfz- und Familienversicherung), bekommt er je nach Buchungstext oder Betrag
  eine andere Kategorie – „Notiz enthält Mandatsreferenz … → KFZ“ oder „Betrag 48,20 € → KFZ“ (genau
  oder Bereich wie 40–60), sonst eine Standard-Kategorie; mit Vorschlägen (Mandatsreferenzen, Wörter
  und gleichbleibende Beträge, die nur einen Teil der Buchungen betreffen) und Vorschau.
  Statt einer Standard-Kategorie geht auch „sonst: Kategorie beibehalten“ – dann ändern sich nur
  die Buchungen, die eine Unterscheidung trifft.
  In Firefly entstehen daraus eigene Regeln, die vor der allgemeinen laufen. „Buchungen ansehen“ klappt die
  einzelnen Buchungen eines Händlers auf (mit Herkunft der Kategorie und allen Details); einzelne
  lassen sich dort abweichend zuordnen („nur diese“). **PayPal & Co.:** Steht im Buchungstext, bei
  wem eingekauft wurde („PP.4711.PP . Spotify AB, Ihr Einkauf bei Spotify AB“, „PayPal \*Steam“),
  zählt dieser Händler – nicht PayPal; Zahlungen ohne Händlerangabe stehen gesammelt unter
  „PayPal – Händler nicht im Text“. **In Firefly übernehmen:** ausgewählte Zuordnungen werden per
  Automation „Firefly-Regeln anlegen“ zu Firefly-Regeln „Händler → Kategorie“ (Gruppe „Dashboard:
  Händler → Kategorie (Zuordnen)“) – nur für Ausgaben ohne Kategorie, auf Wunsch rückwirkend; so setzt
  Firefly die Kategorie künftig schon beim Import. Mit „auch vorhandene Kategorien umstellen“ stellt das
  Dashboard zusätzlich alte Buchungen dieser Händler um, die in Firefly schon eine andere Kategorie haben
  (einmalig, per Automation „Kategorie übernehmen“). Einzeln zugeordnete Buchungen setzt das Dashboard
  per Automation „Kategorie übernehmen“ direkt in Firefly. Wirkt in Übersicht, Kategorien,
  Jahresrückblick, Händler, Fragen, Berichten und MQTT; in den Buchungsdetails steht
  „automatisch“. Bis zum Übertragen bleibt Firefly unverändert (Zuordnungen in `DATA_DIR/autocat.json`;
  deine Zuordnungen sind für „In Firefly übernehmen“ vorgemerkt)
- **Prüfen** – Datenqualität auf einen Blick:
  - **Import-Status je Konto**: letzte Buchung und üblicher Abstand; „überfällig“, wenn ein Konto
    deutlich länger als sonst keine Buchung hat (CSV-Import vergessen?). Eine Automation mit
    Auslöser **Import starten** (z. B. dein n8n-Workflow für die Bank-CSV) erscheint dort als Knopf
  - **Mögliche doppelte Buchungen**: gleiche Art, Betrag und Konten höchstens 3 Tage auseinander,
    eingestuft als sicher / wahrscheinlich / möglich; „Kein Duplikat“ blendet ein Paar aus
  - **CSV-Abgleich**: fehlende Empfänger (z. B. „(no name)“ bei Kartenzahlungen) aus den
    Original-CSV-Dateien der Bank nachtragen – mit Vorschau, Kategorien bleiben unverändert
  - beides erscheint auch unter **Hinweise** in der Übersicht
  - **Ausgeblendete Buchungen**: durchlaufende Posten (z. B. Geld, das über ein Konto nur
    weitergereicht wird) zählen nicht mit – einzeln in den Buchungsdetails („Diese Buchung
    ausblenden“) oder alle mit einem Gegenkonto, wahlweise nur Ein- oder Ausgänge. Wirkt auf
    Übersicht, Kategorien, Tags, Händler, Jahresrückblick, Labor, Wiederkehrend, Fragen und
    Berichte; Firefly bleibt unverändert. Unter „Buchungen“, im CSV-Abgleich und beim Prüfen
    stehen sie weiter (in der Buchungsliste durchgestrichen). Regeln in `DATA_DIR/excluded.json`
- **Monatsbericht** – ein Monat auf einer Seite zum Lesen, **Drucken oder als PDF**: Einnahmen,
  Ausgaben, Saldo und Sparquote mit Vergleich zu Vormonat und Vorjahresmonat, „Das Wichtigste“ in
  Sätzen (gespart, Ausgaben ggü. Schnitt, auffällige Kategorien, Preisänderungen, neue feste Zahlungen),
  Kategorien gegen den Schnitt der 12 Monate davor und die größten Ausgaben; Kalender- oder Gehaltsmonat
- **Jahresrückblick** – Sparquote, Monat für Monat, Highlights, Kategorien im Vergleich zum
  Vorjahr, größte Ausgaben, Abo-Kosten pro Jahr und ein **Ausgaben-Kalender** (ein Feld pro
  Tag, je dunkler, desto mehr ausgegeben; Klick zeigt die Buchungen des Tages, dazu Ø pro Tag,
  Werktag vs. Wochenende und der teuerste Tag)
- **Empfänger-Seite** – alles zu einem Händler oder Zahler (z. B. „Amazon“): Ausgaben der letzten
  12 Monate im Vergleich zu davor, Monatsverlauf, Summe pro Jahr, Kategorien und alle Buchungen.
  Erreichbar über die Suche, „Top-Empfänger“ und die Buchungsdetails
- **Als App aufs Handy** – installierbar (Startbildschirm), startet sofort und zeigt ohne
  Verbindung die zuletzt geladenen Daten
- **Paperless Companion** (optional) – offene Rechnungen, Nach- und Vorauszahlungen aus dem
  [Paperless Companion](https://github.com/stabmaster1985/paperless-companion) erscheinen unter „Demnächst
  fällig“, in der Kontostand-Vorschau und in den Hinweisen der Übersicht. Gepflegt (und als bezahlt erkannt)
  wird nur im Companion; was das Dashboard schon als regelmäßige Zahlung erkennt, zählt nicht doppelt.
  Verbindung unter **Wiederkehrend → „Aus dem Paperless Companion“** (Adresse + `API_TOKEN` des Companions)
  oder per `COMPANION_URL` / `COMPANION_TOKEN` (siehe `.env.example`).
  **Verträge** kommen dann ebenfalls aus dem Companion (`/api/vertraege`): Kündigungsfrist und Laufzeit stehen bei
  den erkannten regelmäßigen Zahlungen (Zuordnung über den Empfänger), Verträge ohne erkannte Zahlung zählen wie
  von Hand angelegte mit. Die eigene Vertragspflege des Dashboards („Vertrag von Hand anlegen“, Vertragsende/
  Kündigungsfrist über ✎) tritt zurück – was dort noch steht, listet die Seite zum Übertragen auf – und die
  Warnung „Kündigungsfrist“ kommt nur noch vom Companion.
- **Automationen** – eigene Knöpfe für Webhooks, z. B. **n8n-Workflows**: in der Oberfläche
  anlegen (URL, Methode, Header, Body mit Platzhaltern wie `{{start}}`/`{{end}}`), testen und
  per Klick starten; Antwort und letzter Lauf werden angezeigt
- **Suche** (Taste `/` oder Strg+K) – findet Kategorien, Empfänger, Zahler und Konten; Enter
  springt direkt hin, sonst Volltextsuche in den Buchungen
- **Zeitraum** – Kalendermonate (Monat, Quartal, Jahr …), **Gehaltsmonate** oder ein **eigener
  Zeitraum** von–bis. Ein Gehaltsmonat beginnt am Gehaltstag (Standard: 24., änderbar über
  „Gehaltstag ändern …“ oder unter Einstellungen); fällt der aufs Wochenende, beginnt er am Freitag davor. Ist ein
  Gehaltsmonat gewählt, rechnen auch Matrix, Monatsverläufe, Vergleich und Prognose in
  Gehaltsmonaten – so lässt sich Gehaltsmonat mit Gehaltsmonat vergleichen
- **Vergleich** wahlweise mit der Vorperiode oder dem **Vorjahr**
- **Monatsmatrix** – Feld anklicken zeigt die Buchungen dieser Kategorie in diesem Monat;
  Kategorien lassen sich filtern (mehrere mit Komma, z. B. `lebens, restaurant`) und zusammen
  auswerten; Tabelle und Matrix als **CSV-Export** für Excel
- **Einstellungen** (Werkzeuge) – alles Einstellbare an einer Stelle: Dashboard-Version mit
  Update-Knopf, Gehaltstag und Schwelle für „große Ausgabe“, Sicherung, und der Stand aller
  Verbindungen (Firefly, n8n-Automationen, Paperless Companion, KI, MQTT) mit Sprung zur Einrichtung.
- **Was gerade läuft** – oben in der Kopfzeile, auf jeder Seite: ein Kringel, solange etwas
  arbeitet – die Übertragung auf dem Server (CSV-Abgleich, Gegenkonten), die Prüfung nach einem
  Import, oder Kategorien, die gerade in Paketen nach Firefly gehen. Ein Klick zeigt den Stand und
  führt zur passenden Seite; läuft etwas nur im Browser, fragt er vor dem Schließen nach.
- **Hilfe überall** – ein **?** an jeder Karte und oben rechts für die ganze Seite erklärt jeweils:
  wofür es da ist, was im Dashboard passiert und was (nicht) in Firefly passiert. Die Seite
  `#/hilfe` sammelt alle Themen mit Suche
- Hell-/Dunkelmodus, optimiert fürs Handy: kompakte Kopfzeile, die mitscrollt; Eingabefelder in 16 px
  (kein automatisches Hineinzoomen auf dem iPhone); große Tippflächen; in Buchungslisten steht das Datum
  unter der Beschreibung, damit der Betrag immer sichtbar bleibt; die Auswahlleiste im Labor liegt als
  schmales Fach über der Navigation

Der Vergleich mit der Vorperiode ist fair: Läuft der gewählte Zeitraum noch (z. B. „Dieser
Monat“ am 19.), wird mit demselben Abschnitt davor verglichen (1.–19. des Vormonats).

## Automationen (n8n)

1. In n8n einen Workflow mit einem **Webhook**-Knoten beginnen (Methode POST), die
   **Production URL** kopieren und den Workflow aktivieren.
2. Im Dashboard unter **Automationen → + Neue Automation** Name und URL eintragen.
3. Optional einen Header für die Absicherung setzen (in n8n: Webhook → Authentication →
   Header Auth) und den Body anpassen. Platzhalter: `{{start}}`, `{{end}}` (gewählter Zeitraum,
   JJJJ-MM-TT), `{{period}}` (Bezeichnung), `{{now}}`, `{{action}}`.
4. **Testen**, **Speichern** – danach startet der Knopf den Workflow.

**Auslöser** – jede Automation startet entweder per Knopf oder automatisch:

| Auslöser | Wann | Was n8n bekommt |
|---|---|---|
| Per Knopf | Klick auf „Ausführen“ | gewählter Zeitraum (`start`, `end`, `period`) |
| Monatsabschluss (Gehalts-/Kalendermonat) | sobald ein Monat abgeschlossen ist | Einnahmen, Ausgaben, Saldo, Sparquote, Vormonat, Vorjahresmonat, Ø Ausgaben der 12 Monate davor, Kategorien mit Veränderung, Ziele, größte Buchungen, Auffälliges, Preisänderungen fester Zahlungen (`preisaenderungen`), neue feste Zahlungen (`neue_feste_zahlungen`) und einen fertigen Text (`text`) – die ausführliche Fassung zum Drucken ist die Seite **Monatsbericht** |
| Wochenrückblick | sonntags ab 18 Uhr (Serverzeit, ggf. `TZ=Europe/Berlin` setzen) für die Woche Mo–So | Ausgaben, Einnahmen, Vergleich mit dem Ø der letzten 8 Wochen, Kategorien, größte Ausgaben, Auffälliges, Buchungen ohne Kategorie, Stand der Ziele und einen fertigen mehrzeiligen Text (`text`) |
| Warnungen | bei jeder neuen Warnung (einmalig) | `art` (grosse_buchung, preisaenderung, ausgeblieben), `titel`, `text`, `details` |
| Kategorie übernehmen | Kategorie in den Buchungsdetails, „Übernehmen“ bei einem Vorschlag, Labor „Änderungen an n8n übergeben“ | `kategorie_setzen` bzw. `kategorien_uebernehmen` – siehe unten |
| Tags setzen | Tag in den Buchungsdetails hinzufügen/entfernen | `tags_setzen` mit kompletter neuer Tag-Liste |
| Firefly-Regeln anlegen | Labor „In Firefly anlegen“ | `regeln_anlegen`: Gruppe, Regeln im Firefly-Format, optional Zeitraum zum Anwenden |
| Import starten | Knopf auf der Seite „Prüfen“ | `konten_ueberfaellig` |
| Dashboard aktualisieren | Knopf „Jetzt aktualisieren“ unter Dashboard-Version | `von`, `auf` (Commits) |
| Firefly-Backup | Knopf „Jetzt sichern“ / Stand auf der Seite „Prüfen“ | `typ`: `backup` oder `status` – Antwort mit letzter Sicherung, Größe, Anzahl |

Body leer lassen = alle Daten als JSON; im Body-Text fügt `{{daten}}` sie ebenfalls ein. Mit
„Jetzt senden“ bzw. „Testen“ lässt sich das Ergebnis vorab ansehen. Gehaltstag und die Schwelle
für „große Ausgabe“ stehen unter **Einstellungen**. Der erste Monatsabschluss wird zum
nächsten Monatswechsel verschickt, bestehende Warnungen beim Einrichten nicht nachträglich.

Die Konfiguration speichert der Server in `DATA_DIR` (im Container `/data`): Automationen,
Ziele, Einstellungen und was bereits verschickt wurde.
Der Aufruf geht vom Dashboard-Server aus, nicht vom Browser – die n8n-Adresse muss also vom
Server aus erreichbar sein (im selben Docker-Netz z. B. `http://n8n:5678/webhook/…`).

### Deine Daten im Dashboard

Alles, was du im Dashboard selbst anlegst, liegt in `DATA_DIR` (Docker: Volume
`firefly-dashboard-data` → `/data`) und übersteht damit jedes Update. Die Seite **Nur im Dashboard**
(Werkzeuge) zeigt, was davon nicht in Firefly steht und nach einer Neuinstallation mit leerem
Datenordner fehlen würde – getrennt nach „verändert die Auswertungen“ (mit Weg nach Firefly),
„neu einzurichten“ und „käme als Hinweis wieder“. Dort lässt sich alles als **eine Sicherungsdatei**
herunterladen (auch CSV-Archiv und Automationen – vertraulich aufbewahren) und wieder zurückspielen;
der bisherige Stand bleibt dabei unter `DATA_DIR/backups/vor-wiederherstellung-…`, danach startet
das Dashboard neu (Docker startet es wieder).

| Datei | Inhalt |
|---|---|
| `groups.json` | Gruppen aus dem Kategorien-Labor (inkl. Papierkorb) |
| `rules.json` | Labor-Regeln und Auto-Tags |
| `dismissed.json` | ausgeblendete Vorschläge („Ignorieren“, „Kein Duplikat“) und „passt so“ |
| `actions.json` | Automationen |
| `goals.json`, `settings.json`, `state.json` | Ziele, Gehaltstag/Schwelle, was schon verschickt wurde |

Geschrieben wird immer über eine temporäre Datei; `<datei>.bak` enthält den zuletzt
geschriebenen Stand. Für Gruppen und Regeln legt der Server zusätzlich einen Schnappschuss pro
Tag in `DATA_DIR/backups` an (14 Tage). Ist eine Datei unlesbar, wird sie nicht überschrieben:
Der Server nutzt die Sicherung und bewahrt die kaputte Datei als `<datei>.broken-…` auf.
Gleichzeitiges Arbeiten auf mehreren Geräten überschreibt nichts: Gruppen werden in einzelnen
Schritten gespeichert, Regeln mit Versionsnummer (bei einem Konflikt lädt das Labor den neuen
Stand). Gruppen merken sich Buchungen über ihre feste Firefly-ID.

## KI-Analyse mit Ollama

Im **Labor** kann ein lokales Sprachmodell über [Ollama](https://ollama.com) die Buchungen
einordnen – z. B. dieselbe Ollama-Instanz, die schon der Paperless Companion nutzt.

- Bewertet wird pro **Händler**, nicht pro Buchung: Die Buchungen der letzten 24 Monate werden
  nach Empfänger gruppiert, das Modell bekommt Name, bis zu 4 Texte aus **Beschreibung und
  Notizen**, Anzahl, Betrag, bisherige Kategorien und Tags. Das hält die Laufzeit klein.
  „Was die KI sieht“ in der Karte zeigt genau diese Zeilen.
- **Kartenzahlungen & Co.:** Bank-Standardtexte („Kartenzahlung girocard“, „Basislastschrift“,
  Datum, Folgenummer, Verfallsdatum, SEPA-Kennungen …) werden entfernt. Fehlt ein echter
  Empfänger (leer, „(no name)“, „Kartenzahlung“) oder ist es ein Zahlungsdienst wie PayPal,
  wird der Händler aus der Beschreibung bzw. den **Notizen** erkannt. Das gilt im ganzen Labor
  (Vorschläge, Gruppen, „Ähnliche finden“); Regeln dafür nutzen das neue Feld **Notizen**
  (in Firefly `notes_contains`). Sind viele Buchungen betroffen, weist die KI-Karte darauf hin.
- **Händler bewerten** – ordnet in deine Kategorien ein (je nach Einstellung auch in neue),
  vergibt Tags und eine **Bedarf**-Einschätzung samt Begründung und Sicherheit.
- **Kategoriesystem neu entwerfen** – das Modell schlägt aus deinen Händlern 8–16 Kategorien vor
  und ordnet danach alles neu ein.
- **Neue Kategorien und Tags**: Die KI darf außer deinen vorhandenen auch neue vorschlagen
  (Einstellung „möglichst vorhandene“, „vorschlagen, wenn sinnvoll“ oder „frei vorschlagen“).
  Ob ein Vorschlag neu ist, entscheidet der Abgleich mit dem Bestand in Firefly: vorhandene
  erscheinen als normale Marke, neue gestrichelt mit ✦. Schreibvarianten wie „Versicherungen“
  werden automatisch der vorhandenen „Versicherung“ zugeordnet.
- **Vorschläge prüfen**: Jeden neuen Namen kannst du übernehmen, **umbenennen bzw. mit einer
  vorhandenen Kategorie oder einem vorhandenen Tag zusammenlegen** oder ignorieren. Je Händler
  lässt sich ein Ergebnis annehmen (gilt dann auch unter der Mindest-Sicherheit) oder ablehnen.
- Die Ergebnisse sind eine eigene Ebene: **KI-Ergebnisse anwenden** mit Mindest-Sicherheit;
  eigene Regeln haben immer Vorrang. Danach wie gewohnt Vorher/Nachher ansehen.
- **Alles bleibt erst einmal im Dashboard** (gespeichert auf dem Server, also auch nach
  Neustarts und auf anderen Geräten). Nach Firefly geht erst etwas, wenn du – gern viel später –
  „In Firefly anlegen“ (je Händler eine Regel in der Labor-Regelgruppe), „Änderungen an n8n
  übergeben“ oder „Als Firefly-Regeln ↓“ nutzt. Neue Kategorien und Tags legt Firefly
  dabei selbst an; n8n bekommt sie zusätzlich als `neue_kategorien` / `neue_tags`.
- Der Lauf geht im Hintergrund weiter, wenn du die Seite verlässt; „Händler bewerten“ bewertet
  danach nur neue Händler. Gespeichert wird in `DATA_DIR/ai-labels.json` und `ai-settings.json` (mit Sicherung und Tages-Schnappschuss).

Einrichtung: Ollama-Adresse und Modell direkt im Labor eintragen („Speichern & testen“) oder
per `OLLAMA_URL` / `OLLAMA_MODEL` vorgeben. Die Adresse muss vom Dashboard-Server aus
erreichbar sein (im selben Docker-Netz z. B. `http://ollama:11434`). Gut geeignet sind
Modelle ab etwa 7–8 B Parametern mit gutem Deutsch, z. B. `qwen2.5:7b`, `llama3.1:8b` oder
`gemma2:9b`; kleinere Modelle sind schneller, ordnen aber unzuverlässiger ein. Die Daten
verlassen dein Netz nicht.

**Wenn es zu lange dauert:** „Speichern & testen“ schickt eine kleine Probe-Anfrage und zeigt,
wie lange das Laden des Modells dauert, wie viele Token pro Sekunde es liest und schreibt und
grob, wie lange ein Paket mit 8 Händlern braucht. Unter etwa 3 Token/s läuft das Modell
vermutlich ohne GPU – dann ein kleineres Modell wählen (z. B. `qwen2.5:3b`, `llama3.2:3b`)
und/oder die **Wartezeit aufs Modell** erhöhen (5–30 Minuten bis zum ersten Wort; danach wird
abgebrochen, wenn 2 Minuten lang nichts mehr kommt). Antworten werden gestreamt, es gibt also
kein festes Gesamt-Zeitlimit. Braucht ein Paket zu lange, wird es automatisch halbiert und die
kleinere Größe für den Rest beibehalten; das Kategoriesystem wird dann aus den 40 größten
Händlern entworfen. Das Modell bleibt zwischen den Paketen 30 Minuten geladen. Läuft auf
demselben Ollama noch etwas anderes (z. B. der Paperless Companion mit anderem Modell),
muss Ollama ggf. zwischen den Modellen wechseln – das kostet jedes Mal Ladezeit.

## Home Assistant (MQTT)

Optional sendet das Dashboard **zusammengefasste** Kennzahlen per MQTT an einen Broker im Heimnetz
(z. B. das Mosquitto-Add-on). Über die **Home-Assistant-Discovery** legt HA das Gerät
**„Firefly Finanzen“** mit seinen Sensoren selbst an – ohne YAML, ohne Neustart und ohne Firefly-Token
in Home Assistant. Standardmäßig ist das aus.

```ini
MQTT_ENABLED=true
MQTT_URL=mqtt://homeassistant.local:1883
MQTT_USER=firefly
MQTT_PASSWORD=…
# optional: Konten einzeln als Sensor (Firefly-Konto-IDs, z. B. Girokonto und Tagesgeld)
MQTT_ACCOUNTS=1,4
# optional: Link „Gerät besuchen“ in HA
PUBLIC_URL=http://dashboard.local:8080
```

**Was gesendet wird** – alles in `firefly_dashboard/state` (retained, JSON, Euro mit Punkt), alle
`MQTT_PUBLISH_INTERVAL` Sekunden (Standard 30 min), beim Verbinden und rund 20 Sekunden nach einer
Änderung durch eine Automation oder einen CSV-Abgleich bzw. nach dem Aus-/Einblenden von Buchungen:

| Feld | Sensor | Gruppe |
|---|---|---|
| `nettovermoegen` | Nettovermögen | `MQTT_SEND_BALANCES` |
| `konten.<name>` | Konto <Name> (je Eintrag in `MQTT_ACCOUNTS`) | `MQTT_SEND_BALANCES` |
| `monat_ausgaben`, `monat_einnahmen`, `monat_saldo` | Ausgaben / Einnahmen / Saldo diesen Monat | `MQTT_SEND_MONTH` |
| `vormonat_ausgaben_bis_heute`, `monat_ausgaben_vs_vormonat_pct` | Attribute von „Ausgaben diesen Monat“ (Vormonat bis zum gleichen Tag) | `MQTT_SEND_MONTH` |
| `prognose_monatsende_saldo` | Prognose Monatsende | `MQTT_SEND_MONTH` |
| `unkategorisiert` | Unkategorisierte Buchungen (Ausgaben im Monat ohne Kategorie) | `MQTT_SEND_MONTH` |
| `budget_max_auslastung_pct`, `budget_max_name`, `budgets_ueberschritten` | Budget-Auslastung (max.), Budgets überschritten | `MQTT_SEND_BUDGETS` |
| `naechste_wiederkehrende` (+ `_titel`, `_betrag`), `wiederkehrende_7_tage_summe` | Nächste wiederkehrende Zahlung, Wiederkehrende Zahlungen 7 Tage | `MQTT_SEND_RECURRING` |
| `naechste_kuendigungsfrist` (+ `_titel`) | Nächste Kündigungsfrist (Vertragsdaten von der Seite „Wiederkehrend“) | `MQTT_SEND_RECURRING` |
| `letzte_buchung`, `stand` | Letzte Buchung, Datenstand (Diagnose) | immer |

Die Werte sind dieselben wie im Dashboard: gleiche Summen (ausgeblendete Buchungen zählen nicht),
gleicher Vergleich mit dem Vormonat, dieselbe Prognose wie mit dem Prognose-Schalter der Übersicht,
dieselbe Erkennung wiederkehrender Zahlungen. **„Budgets“ sind die Ziele je Kategorie** aus dem
Dashboard (Kategorien → Ziel setzen); ohne Ziele entfallen die Budget-Sensoren. „Monat“ ist der
Kalendermonat, mit `MQTT_MONTH=gehalt` der Gehaltsmonat (Gehaltstag aus den Einstellungen).

`firefly_dashboard/status` meldet `online`/`offline` (retained, Last Will) – ist das Dashboard aus,
zeigt HA die Sensoren als „nicht verfügbar“. Startet Home Assistant neu (`homeassistant/status` =
`online`), sendet das Dashboard die Discovery erneut. Wird eine Gruppe abgeschaltet oder ein Konto
aus `MQTT_ACCOUNTS` entfernt, verschwinden die zugehörigen Sensoren in HA. Ein nicht erreichbarer
Broker stört das Dashboard nicht: Es versucht es mit wachsendem Abstand erneut (bis 5 min) und
schreibt nur einen Hinweis ins Log.

Prüfen ohne Broker: `GET /local/mqtt?vorschau=1` zeigt das State-JSON und alle Discovery-Nachrichten,
so wie sie gesendet würden (auch bei `MQTT_ENABLED=false`, ohne Zugangsdaten). Mit Broker: in
MQTT Explorer die Topics `firefly_dashboard/#` und `homeassistant/sensor/firefly_dashboard/#` ansehen.

> **Datenschutz:** Gesendet werden nur Summen und Kennzahlen – keine einzelnen Buchungen,
> Verwendungszwecke oder IBANs (Ausnahme: der Name der nächsten wiederkehrenden Zahlung, z. B.
> „Miete“; abschaltbar mit `MQTT_SEND_RECURRING=false`). Retained-Nachrichten bleiben auf dem Broker
> liegen und **kann jeder lesen, der Zugang zum Broker hat**. Den Broker daher nur mit Benutzer und
> Passwort betreiben (kein anonymer Zugriff) und nicht ins Internet freigeben.

## Wie es funktioniert

Ein kleiner Node.js-Server (ohne Framework) liefert die Oberfläche aus und reicht API-Anfragen an
Firefly III weiter. Dadurch

- bleibt dein **Access Token auf dem Server** und landet nie im Browser,
- gibt es keine CORS-Probleme,
- ist der Zugriff auf Firefly **nur lesend**: Der Server lässt ausschließlich `GET`-Anfragen auf
  eine feste Liste von Endpunkten durch – das Dashboard kann nichts in Firefly verändern.
  Geschrieben wird nur die eigene Automationen-Datei.

## Einrichtung

Voraussetzung: Node.js ≥ 20.12 oder Docker.

1. In Firefly III einen Token erstellen: **Optionen → Profil → OAuth → Persönliche Zugangs-Tokens → Neuen Token erstellen**.
2. Konfiguration anlegen:
   ```bash
   cp .env.example .env
   # FIREFLY_URL und FIREFLY_TOKEN eintragen, am besten auch DASHBOARD_PASSWORD
   ```
3. Starten:
   ```bash
   npm install
   npm start
   ```
4. <http://localhost:8080> öffnen.

### Mit Docker

```bash
docker build -t firefly-dashboard .
docker run -d --name firefly-dashboard -p 8080:8080 --env-file .env \
  -v firefly-dashboard-data:/data firefly-dashboard
```

Oder in deiner bestehenden `docker-compose.yml` neben Firefly:

```yaml
  firefly-dashboard:
    build: ./firefly-dashboard
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      FIREFLY_URL: http://app:8080            # interner Name des Firefly-Containers
      FIREFLY_PUBLIC_URL: https://firefly.example.com
      FIREFLY_TOKEN: ${FIREFLY_TOKEN}
      DASHBOARD_USER: ich
      DASHBOARD_PASSWORD: ${DASHBOARD_PASSWORD}
    volumes:
      - firefly-dashboard-data:/data   # gespeicherte Automationen

volumes:
  firefly-dashboard-data:
```

### Aktualisieren per n8n

`n8n/firefly-dashboard-update.json` ist ein fertiger n8n-Workflow, der das Dashboard auf dem
Docker-Host per SSH aktualisiert: Repository nach `~/firefly-diy` holen (beim ersten Lauf
klonen, danach `git pull`), neu bauen und starten (`docker compose up -d --build`), alte Images
aufräumen und prüfen, ob der Container läuft. Lokale Änderungen, z. B. Token und Passwort in der
`docker-compose.yml`, bleiben erhalten (`git pull --autostash`). Hat sich dieselbe Stelle auch im
Repository geändert, behält das Update die lokale Fassung der Datei und meldet das im Protokoll
(„Konflikt in …: lokale Fassung bleibt“), statt hängen zu bleiben.

1. In n8n **Import from File** → `n8n/firefly-dashboard-update.json`.
2. Im Knoten **Update auf CT 114** eine SSH-Zugangsdaten anlegen (Host = IP des LXC 114,
   Benutzer, privater Schlüssel). Der Benutzer braucht Docker-Rechte (root oder Gruppe `docker`)
   sowie `git` auf dem Host.
3. Im Knoten **Webhook** eine Header-Auth-Zugangsdaten anlegen (z. B. Name `X-Update-Key`,
   langer Zufallswert) und den Workflow aktivieren.

**Update-Knopf im Dashboard:** Lege unter Automationen eine Automation mit Auslöser
**Dashboard aktualisieren** und der Webhook-URL dieses Workflows an. Auf der Seite
**Einstellungen** zeigt die Karte **Dashboard-Version** den laufenden Commit und – sobald es auf
GitHub Neues gibt – die neuen Commits und den Knopf zum Aktualisieren; die Seite lädt nach dem
Neustart von selbst neu. In der Seitenleiste erscheint dann „Update verfügbar“ (und ein ↑ bei Einstellungen). Die Prüfung
fragt höchstens einmal pro Stunde bei GitHub nach (`UPDATE_CHECK=0` schaltet sie ab,
`UPDATE_REPO` wählt ein anderes Repository). Die Version schreibt der Docker-Build aus dem
`.git`-Verzeichnis in die Datei `version.json`.

Gestartet wird per **Test workflow**, per `POST` auf den Webhook (z. B. als Knopf unter
Automationen im Dashboard – mit dem Header von oben) oder, wenn aktiviert, täglich um 4 Uhr.
Der Webhook antwortet sofort mit 202, weil sich das Dashboard beim Neustart selbst beendet;
das Ergebnis steht in den n8n-Ausführungen, ein Fehler bricht den Workflow mit der Ausgabe ab
(und löst einen eingestellten Error-Workflow aus).

### Buchungen bearbeiten und Regeln anlegen per n8n

Das Dashboard selbst schreibt nie in Firefly. Kategorie und Tags lassen sich trotzdem aus den
Buchungsdetails ändern und Labor-Regeln in Firefly anlegen – über einen n8n-Workflow:

1. In n8n `n8n/firefly-buchung-bearbeiten.json` importieren.
2. Im Knoten **Einstellungen** die Firefly-Adresse eintragen (ohne `/api`).
3. Im Knoten **In Firefly speichern** Header-Auth-Zugangsdaten anlegen: Name `Authorization`,
   Wert `Bearer <Firefly-Token>`.
4. Workflow aktivieren und die **Production URL** kopieren.
5. Im Dashboard unter **Automationen** drei Automationen mit dieser URL anlegen: Auslöser
   **Kategorie übernehmen**, **Tags setzen** und **Firefly-Regeln anlegen** (Body jeweils leer
   lassen) – jeweils „Testen“.

Der Workflow bekommt `typ` (`kategorie_setzen` / `tags_setzen`), `transaction_group_id`,
`transaction_journal_id` und `kategorie` bzw. die komplette neue Liste `tags`; aus dem Labor
kommen Sammeländerungen (`kategorien_uebernehmen`) und Regeln (`regeln_anlegen`). Die Regeln
landen in der Gruppe „Firefly Dashboard (Labor)“; zugeordnet werden sie über `id:…` in ihrer
Beschreibung – Regeln, die du in dieser Gruppe von Hand anlegst, bleiben unberührt. Weil Firefly
alle passenden Regeln ausführt (die letzte Kategorie gewinnt) und im Labor die erste Regel
gewinnt, stehen sie in Firefly in umgekehrter Reihenfolge. Eine noch
unbekannte Kategorie legt Firefly dabei an. Nach einer erfolgreichen Änderung verwirft das
Dashboard seinen Zwischenspeicher, damit alle Seiten die neuen Daten laden.

### Fehlende Empfänger aus der Bank-CSV nachtragen (CSV-Abgleich)

War beim CSV-Import die Spalte mit dem Namen des Zahlungsbeteiligten keinem Gegenkonto
zugeordnet, steht in Firefly als Empfänger nur „(no name)“ o. ä. – Händler lassen sich dann
kaum auswerten. Unter **Prüfen → CSV abgleichen** (`#/abgleich`) die Original-CSV-Dateien
wählen (gern alle auf einmal, überlappende Zeilen zählen nur einmal):

- **Übertragung im Hintergrund** läuft als Auftrag auf dem Server (`DATA_DIR/sync-job.json`):
  Das Gerät darf danach aus sein, Stand und Anhalten/Fortsetzen/Verwerfen gibt es auf jedem
  Gerät. Verbindungsabbrüche zu n8n oder Firefly überbrückt der Server mit neuen Versuchen
  (1, 2, 5, 10, 15, dann alle 30 Minuten, bis zu 12 Stunden), nach Neustart/Update geht es
  weiter; am Ende wird jede Buchung frisch in Firefly geprüft, Fehlendes bis zu dreimal geschickt.
- **CSV-Archiv**: Alle Bank-CSV-Dateien einmal hochladen (auch einen ganzen Ordner); sie bleiben
  auf dem Server (`DATA_DIR/csv-archive`, gleiche Dateien nur einmal) und werden nach Konto
  sortiert – mit Zeitraum, Lücken ohne CSV und auf Knopfdruck dem Stand in Firefly (wie viele
  Zeilen dort sind, wie viele ohne Empfänger, welche fehlen). Ausgewählte Konten oder Dateien
  gehen per „Ausgewählte abgleichen“ in den Abgleich.
- **Kontostand laut Bank**: Hat die CSV die Spalte „Saldo nach Buchung“ (VR-Banken u. a.),
  vergleicht die Prüfung eines Kontos den Kontostand laut Bank Tag für Tag mit Firefly. Weicht er
  ab, steht dort, seit wann (zwischen welchen Tagen die Ursache liegt) und welche Buchungen in
  Frage kommen: bei der Bank, aber nicht auf diesem Konto in Firefly (fehlt oder auf einem anderen
  Konto gebucht – mit vermuteter Ursache: „zweimal bei der Bank – als Duplikat abgelehnt“ (zwei gleiche
  Zeilen, der Data Importer nimmt nur eine), „noch nicht importiert“ (nach der letzten Firefly-Buchung,
  z. B. abgebrochener Import) oder „Umbuchung von/zu …“ (steht auf dem anderen eigenen Konto falsch);
  **„In Firefly nachtragen“** legt fehlende Zeilen über n8n an, ohne Duplikat-Prüfung, mit Regeln und
  Tag `aus-bank-csv-nachgetragen`), in Firefly zusätzlich (doppelt, falsches Konto) oder mit falscher Richtung –
  eine vertauschte Umbuchung zählt doppelt. Buchungen, deren Betrag genau zur Differenz passt,
  sind markiert; „vermutlich doppelt“ heißt, dieselbe Bewegung steht schon einmal in Firefly (typisch:
  einmal aus der CSV dieses Kontos als Ausgabe, einmal aus der des anderen eigenen Kontos als
  Umbuchung). Außerdem erkannt: **vorgemerkte Umsätze** (Zeilen ohne Saldo), die schon in Firefly
  stehen – kommt die gebuchte Fassung später mit anderem Text dazu, zählen sie doppelt –, und Tage,
  an denen sich der Bank-Saldo anders ändert, als die CSV-Zeilen ergeben (Zeile fehlt im Export).
  Das Anfangsguthaben aus Firefly gilt nicht als zusätzliche Buchung.
  Firefly-Buchungen zählen dabei am Buchungstag ihrer CSV-Zeile, ein abweichendes
  Valutadatum führt also nicht zu Fehlalarmen. Zu finden unter **CSV-Abgleich → CSV-Archiv**, je
  Konto nach „Mit Firefly abgleichen“ bzw. „Neu prüfen“. Die Dateien werden dem Firefly-Konto über
  dessen IBAN zugeordnet; ist in Firefly keine IBAN hinterlegt, das Konto unter „Firefly-Konto“
  einmal auswählen (gilt auf allen Geräten).

- Die Dateien werden **nur im Browser** gelesen (UTF-8 oder Windows-1252, `;` oder `,`), Spalten
  an der Kopfzeile erkannt (VR-Banken: „Name Zahlungsbeteiligter“, „IBAN Zahlungsbeteiligter“,
  „Buchungstext“, „Verwendungszweck“ …; Sparkassen u. a. ähnlich).
- Jede Zeile wird der vorhandenen Firefly-Buchung zugeordnet: gleicher Betrag, gleiches Datum
  (Valuta oder Buchungstag), gleicher Verwendungszweck/Buchungstext; gleichartige Zeilen der
  Reihe nach, Umbuchungen bleiben unberührt.
- Die Vorschau zeigt je Zeile, was passiert: **Empfänger fehlt – wird ergänzt** (vorgewählt),
  **anderer Empfänger in Firefly** (nur wenn ausdrücklich angekreuzt), schon richtig,
  mehrdeutig, nicht gefunden.
- **Empfänger nach Firefly übertragen**, Art **im Hintergrund** (Standard): Das Dashboard schickt
  ein Paket (`hintergrund: true`); n8n antwortet sofort („angenommen“) und speichert danach in
  Portionen (Knoten „In Portionen“; wie viele Buchungen gleichzeitig, gibt das Dashboard mit
  `portion` vor – Einstellung „Firefly je Paket gleichzeitig“, 5–40, Standard 10), ohne
  Firefly-Webhooks je Buchung. Die Fortschrittsanzeige zeigt Buchungen pro Minute – so lässt sich
  ausprobieren, was Firefly verträgt. Nachgeprüft wird schonend: je Runde die letzte Buchung des
  Pakets (angekommen = Paket durch, dann einmal alle) und die ältesten offenen. Das Dashboard verfolgt in Firefly, wann das Paket angekommen ist (alle 10 s), und
  schickt erst dann das nächste. Jedes Paket ist eine eigene n8n-Ausführung und so bemessen,
  dass sie rund 3 Minuten dauert (Start mit 40, danach nach gemessener Geschwindigkeit) – so
  stört auch ein Ausführungs-Zeitlimit in n8n (`EXECUTIONS_TIMEOUT`, oft 5 Minuten) nicht. Wird
  ein Paket abgeschnitten, gehen die fehlenden mit kleinerem Paket noch einmal raus. „gleichzeitig“
  lässt mehrere Pakete parallel laufen; „Anhalten“ stoppt nach den laufenden Paketen. Die Vorlage
  setzt außerdem das Zeitlimit des Workflows auf 60 Minuten (Workflow-Einstellungen). Braucht die aktuelle Vorlage
  `n8n/firefly-buchung-bearbeiten.json` (Zweig „Hintergrund?“ – neu importieren bzw. die fünf
  neuen Knoten übernehmen und in „In Firefly speichern (Hintergrund)“ die Zugangsdaten wählen).
- Art **in Paketen** (wie bisher) schickt die Auswahl in kleinen Paketen an die
  Automation „Kategorie übernehmen“ (Start mit 20, danach so bemessen, dass ein Paket rund eine
  Minute dauert – n8n antwortet erst am Ende, nach 5 Minuten bricht die Verbindung ab). Kommt
  keine Antwort, sieht das Dashboard in Firefly nach, was trotzdem gespeichert wurde, und schickt
  nur den Rest erneut, mit kleineren Paketen. **Paketgröße** (automatisch oder 10–200) und
  **gleichzeitig** (1–4 Pakete parallel) sind neben dem Knopf einstellbar und werden im Browser
  gemerkt – mehrere Pakete parallel bringen meist am meisten, weil n8n die Buchungen eines
  Pakets nacheinander speichert. „Anhalten“ stoppt nach den laufenden Paketen
  (`typ: gegenkonto_setzen`, je Änderung `name`, ggf. `iban`/`bic`,
  `art`). Der Workflow `n8n/firefly-buchung-bearbeiten.json` setzt Name/IBAN des Gegenkontos;
  Firefly ordnet das Konto zu oder legt es an. **Kategorien, Tags, Notizen und Beschreibung
  bleiben unverändert.** Wer den Workflow schon importiert hat: neu importieren (bzw. den
  Code-Knoten „Änderung bauen“ übernehmen).
- **Noch nicht umgestellt** (eigene Karte, auch ohne CSV): liest Ausgaben und Einnahmen frisch
  aus Firefly (24 Monate, 5 Jahre oder alles) und zeigt den Stand: „x von y Buchungen haben einen
  Empfänger“ mit Fortschrittsbalken, je Monat „mit Empfänger / gesamt“, offene Anzahl, Summe und
  Konten (wahlweise nur Monate mit offenen), aufklappbar bis zur Buchung (mit Link nach Firefly),
  offene als CSV exportierbar. Ist eine CSV eingelesen, steht dabei, wie viele davon sie abdeckt; nach dem
  Übertragen wird die Prüfung automatisch wiederholt.
- **Neue Zeilen importieren:** Zeilen, zu denen der Abgleich in Firefly keine Buchung findet,
  schickt das Dashboard – und nur diese – als CSV (Original-Kopfzeile) samt Import-Konfiguration
  an die Automation „CSV importieren (Data Importer)“ (`typ: csv_import`, `csv_base64`,
  `konfiguration`, in Teilen zu 150 Zeilen). Der Workflow `n8n/firefly-csv-import.json` reicht
  beides an `/autoupload` des Firefly Data Importers weiter (im Importer `CAN_POST_AUTOIMPORT=true`,
  `CAN_POST_FILES=true` und `AUTO_IMPORT_SECRET` setzen; im Workflow Adresse und Secret eintragen).
  Die Import-Konfiguration lädst du einmal im Dashboard hoch (liegt auf dem Server,
  `DATA_DIR/import-config.json`); fehlt darin der Gegenkonto-Name, gibt es einen Hinweis. So ist
  ein doppelter Import ausgeschlossen – auch wenn eine Datei sich mit früheren überschneidet.
- **Optionen** neben „IBAN/BIC mitgeben“ (je Browser gemerkt): **nichtssagende Beschreibung
  ersetzen** – wo in Firefly nur „Kartenzahlung girocard“, „Basislastschrift“ o. ä. steht, kommt der
  bereinigte Verwendungszweck hinein, bei Kartenzahlungen „Kartenzahlung <Händler>“; **Zahlungsart
  als Tag** – Buchungstext der Bank als Tag (Kartenzahlung, Lastschrift, Dauerauftrag, Überweisung,
  Gutschrift, Bargeld, Bankentgelt, Rückbuchung; Unbekanntes wird nicht getaggt). Beides gilt auch
  für „schon synchrone“ Buchungen; die Vorschau zeigt je Zeile, was sich ändert. Kategorien und
  Notizen bleiben unverändert.
- Übertragene Zeilen merkt sich das Dashboard (`DATA_DIR/csv-sync.json`, je Zeile nur ein
  Fingerabdruck plus Buchungsnummer und Name), ebenso Zeilen, die beim Einlesen schon synchron
  sind (Firefly hat den Namen bereits – z. B. nach einem abgebrochenen Lauf, den n8n im
  Hintergrund zu Ende gebracht hat; dafür liest der Abgleich Firefly frisch, nicht aus dem
  Zwischenspeicher). Wird dieselbe Datei erneut eingelesen, werden sie als „schon erledigt“
  übersprungen; **Gedächtnis leeren** setzt das zurück.

Für künftige Importe im Data Importer „Name Zahlungsbeteiligter“ als **Name des Gegenkontos**
(`opposing-name`) und „IBAN Zahlungsbeteiligter“ als **IBAN des Gegenkontos** (`opposing-iban`)
zuordnen. Achtung: Mit geänderter Zuordnung erkennt die „klassische“ Dublettenprüfung schon
importierte Zeilen nicht mehr – alte Dateien also nicht erneut importieren, und die erste neue
Datei erst ab dem Tag nach dem letzten Import beginnen lassen.

### Import-Bericht: nach jedem Import automatisch prüfen

Die meisten Fehler entstehen beim Import (doppelte Umbuchungen aus beiden Konten, falsche Gegenkonten über die
IBAN eines Zahlungsdienstleisters, fehlende Tage im CSV-Archiv). Der Import-Bericht prüft direkt danach – ohne
dass jemand das Dashboard öffnet:

- **Kontostand je Konto** mit CSV im Archiv gegen die Bank („Saldo nach Buchung“) – inkl. „für Tag X–Y fehlt
  eine CSV-Datei“ und „vermutlich doppelt“
- **doppelte Buchungen** der letzten Wochen (auch dieselbe Umbuchung aus der CSV beider eigenen Konten)
- **falsch zugeordnete Gegenkonten** und **neue Händler ohne Kategorie**

**Einrichtung mit der Vorlage** `n8n/firefly-import-bericht.json` (Zusatz-Workflow, wird aus deinem
Import-Workflow aufgerufen):

1. In n8n *Import from File* → `n8n/firefly-import-bericht.json`. Im Knoten **Einstellungen + Dateien** die
   Adresse des Dashboards eintragen; bei den beiden HTTP-Knoten Zugangsdaten **Basic Auth** mit
   `DASHBOARD_USER` / `DASHBOARD_PASSWORD` anlegen (ohne Passwort: Authentication *None*). Speichern –
   aktivieren ist nicht nötig.
2. Im **eigenen Import-Workflow** an den Knoten, der die Bank-CSV als Datei (Binary) hat – meist der direkt
   vor dem Upload zum Data Importer –, zusätzlich einen Knoten **Execute Workflow** hängen (*Source: Database*,
   *Workflow: Firefly: Import-Bericht (Dashboard)*). Jede CSV geht ins Archiv; geprüft wird spätestens
   5 Minuten danach.
3. Optional am **Ende** des Import-Workflows denselben Execute-Workflow-Knoten noch einmal – ohne Datei. Dann
   prüft das Dashboard 10 Sekunden nach dem Import statt nach 5 Minuten.

**Kategorien fehlen nach dem Import?** Neuere Versionen des Data Importers schicken Buchungen „im Stapel“
(`batch_submission`); Firefly soll die Regeln dann am Ende anwenden. Klappt das nicht, wendet die Vorlage
`n8n/firefly-regeln-nach-import.json` danach alle aktiven Regelgruppen auf die letzten Tage an: importieren,
Firefly-Adresse und Zugangsdaten (Header Auth `Bearer <Token>`) eintragen und am Ende des Import-Workflows per
**Execute Workflow** aufrufen.

Ohne Vorlage geht es auch direkt mit einem Knoten **HTTP Request**:

| Einstellung | Wert |
|---|---|
| Method | `POST` |
| URL | `http://<dashboard>:8080/local/importbericht?name={{ $binary.data.fileName }}` |
| Authentication | bei gesetztem `DASHBOARD_PASSWORD`: *Basic Auth* mit `DASHBOARD_USER` / `DASHBOARD_PASSWORD` |
| Header | `X-Requested-With: firefly-dashboard` |
| Body | *n8n Binary File*, Feld `data` |

Die Datei landet im **CSV-Archiv** (gleiche Dateien nur einmal) – so hat das Archiv keine Lücken mehr. Gut eine
Minute nach der letzten Datei prüft der Server (`&warten=Sekunden` ändert die Wartezeit, `&pruefen=0`
verschiebt sie auf eine spätere Datei). Ohne CSV: `POST /local/importbericht` mit `{"pruefen": true}`.
**Duplikate löschen:** Unter **Prüfen → Mögliche doppelte Buchungen** und im Kontostand-Vergleich („vermutlich
doppelt“) löscht **„diese löschen“** die überzählige Buchung in Firefly – über die Automation „Kategorie
übernehmen“ (`typ: buchungen_loeschen`, Zweig „Konten?“). Dafür die aktuelle Vorlage
`n8n/firefly-buchung-bearbeiten.json` in n8n importieren; ältere Workflows melden einen Fehler, den das
Dashboard als „Workflow aktualisieren“ anzeigt.

Das Ergebnis steht unter **Aufgaben → Letzter Import-Bericht** (dort auch „Jetzt prüfen“), geht an
Automationen mit dem Auslöser **„Import-Bericht“** (Felder `status` = ok/warnung, `titel`, `text`, `konten` …)
und – gibt es keine solche Automation – bei Problemen an die Automation **„Warnungen“**.
`GET /local/importbericht` liefert den letzten Bericht (z. B. für Home Assistant).

### Daten aufräumen (Prüfen → Aufräumen)

Alles wird erst im Dashboard vorbereitet und angepasst; gespeichert auf dem Server
(`DATA_DIR/cleanup-import.json`, `cleanup-merge.json`, mit Sicherung) – gilt also auf allen
Geräten und nach Updates. Nach Firefly geht erst etwas per Knopf.
Ausgewertet werden die Buchungen der letzten 24 Monate; oben lässt sich der Zeitraum für alle Karten
auf 12 Monate bis 10 Jahre ändern („Buchungen auswerten“, je Gerät gemerkt).

- **Regeln aus der Import-Konfiguration:** Die JSON-Datei des Firefly Data Importers hochladen.
  Das Dashboard zeigt die Spaltenzuordnung (bei VR-Bank-Exporten mit Spaltennamen) samt Hinweisen
  (z. B. „Name Zahlungsbeteiligter ist als Kategorie zugeordnet“) und macht aus der
  Übersetzungstabelle „Händler → Kategorie“ Regelvorschläge: Kategorie-Nummern werden über
  Firefly in Namen übersetzt, gleichartige Namen (Filialnummern, „sagt Danke“, Schreibweisen) zu
  „Empfänger enthält …“ zusammengefasst, Einnahmen (z. B. Arbeitgeber) als „Zahler“ erkannt.
  Jede Regel lässt sich ein-/ausschalten und in Richtung, Vergleich, Name und Kategorie ändern;
  Treffer und „würden geändert“ gelten für die letzten 24 Monate. Eine erneut hochgeladene Datei
  ersetzt nur die Vorschläge, deine Anpassungen bleiben. **Regeln in Firefly anlegen** nutzt die
  Automation „Firefly-Regeln anlegen“ (Regelgruppe „Dashboard: Händler → Kategorie (Import)“,
  gleicht ab, ausgeschaltete werden entfernt), auf Wunsch auch auf vorhandene Buchungen.
- **Ähnliche Gegenkonten zusammenführen:** Ausgaben- und Einnahmenkonten mit ähnlichem Namen
  (Filialnummern, Rechtsformen, „sagt Danke“, Groß/klein) oder gleicher IBAN werden gruppiert.
  Je Gruppe Zielkonto, Mitglieder und neuen Namen wählen, ignorieren oder für die
  Sammelübertragung auswählen. **Zusammenführen** schickt `typ: konten_zusammenfuehren` an die
  Automation „Kategorie übernehmen“; der Workflow (Zweig „Konten?“) lässt Firefly mit
  `/api/v1/data/bulk/transactions` alle Buchungen eines Kontos auf das Zielkonto verschieben
  (Kategorien, Tags, Beträge bleiben) und benennt das Ziel ggf. um. Danach prüft das Dashboard,
  welche Konten leer sind; **leere Konten löschen** (`typ: konten_loeschen`) erst auf
  ausdrücklichen Klick und nur, was gerade als leer bestätigt wurde.
- **Falsch zugeordnete Gegenkonten:** findet Kartenzahlungen, bei denen der Händler im
  Buchungstext nicht zum Gegenkonto passt (z. B. „Kartenzahlung girocard - ARAL Tankstelle …“ beim
  Konto der Werkstatt) – meist, weil die Bank die IBAN des Zahlungsdienstleisters liefert und
  Firefly alles mit dieser IBAN einem Konto zuordnet (das Dashboard zeigt die IBAN am Konto an).
  Je Konto gruppiert nach dem Händler aus dem Text, mit Vorschlag für den richtigen Empfänger
  (vorhandenes Konto mit gleichem Namen, sonst der Name aus dem Text); „kein Fehler – ausblenden“
  blendet Fehlalarme aus, ohne zu korrigieren (`dismissed.json`). ELV/OLV-Lastschriften über Zahlungsdienstleister
  (z. B. „JET OLV … im Namen und auf Rechnung der PAYONE GmbH“) werden erkannt; stehen dort nur Nummern
  und die IBAN des Dienstleisters, meldet die Prüfung Buchungen, deren Kategorie nicht zur üblichen des
  Kontos passt („Kein Händler im Text“, nicht vorab angehakt). **Empfänger in Firefly korrigieren** übergibt einen Auftrag an den Server
  (wie der CSV-Abgleich: `typ: gegenkonto_setzen` im Hintergrund, ohne IBAN, danach Prüfung in
  Firefly) – nur der Empfänger ändert sich.
  **Ursache beheben:** Aus dem CSV-Archiv erkennt das Dashboard IBANs von Zahlungsdienstleistern (dieselbe IBAN
  bei mehreren Händlern oder „im Namen und auf Rechnung der …“, z. B. PAYONE bei ELV-Lastschriften) und nennt
  die Gegenkonten, die so eine IBAN in Firefly tragen – mit Link zum Bearbeiten. IBAN dort entfernen, sonst
  landen neue Importe wieder beim falschen Konto. Auch unter **Aufgaben** und im Import-Bericht.
- **Kategorien zusammenführen:** Kategorien ankreuzen (mit Buchungen und Summen der letzten 24
  Monate, Vorschläge bei fast gleichen Namen) und ein Ziel wählen – vorhanden oder neu. **Nur im
  Dashboard** wirkt sofort in allen Auswertungen und lässt sich aufheben (gespeichert in
  `DATA_DIR/autocat.json`, Firefly unverändert) – und lässt sich später unter „Zusammengeführt“ mit
  **nach Firefly übertragen** (einzeln oder alle) nachziehen. **In Firefly zusammenführen** schickt über die
  Automation „Firefly-Regeln anlegen“ je Kategorie eine Regel „Kategorie ist A → Kategorie B“
  (Regelgruppe „Dashboard: Kategorien zusammengeführt“) und wendet sie auf alle Buchungen an – so
  landen auch künftige Importe mit der alten Kategorie im Ziel. Aufheben entfernt die Regel wieder;
  schon umgestellte Buchungen behalten die neue Kategorie. Unten in der Karte: Liste „Zusammengeführt“
  (zuklappbar, Filter „nur im Dashboard“ / „übertragen“) und **Leere Kategorien** – fragt Firefly je
  Kategorie, ob es überhaupt eine Buchung gibt (alle Jahre), und löscht ausgewählte leere über die
  Automation „Kategorie übernehmen“ (`typ: kategorien_loeschen`, Zweig „Konten?“ – aktuelle Vorlage
  `n8n/firefly-buchung-bearbeiten.json` nötig). Je Zusammenführung zeigt die Liste den **Stand in
  Firefly** (noch Buchungen unter dem alten Namen? – dann „erneut übertragen“, auch für alle auf einmal).
- **Wer setzt welche Kategorie?** (Aufräumen) – alle Firefly-Regeln an einer Stelle: Herkunft (Zuordnen,
  Import-Konfiguration, Labor, Zusammenführen oder eigene), Ausführungsreihenfolge, Suche nach Händler/Text/Kategorie
  mit Link zur Stelle, wo man die Regel ändert, und **Widersprüche** (gleicher Empfänger, verschiedene Kategorien –
  mit dem Ergebnis, das am Ende herauskommt). Regeln aus der Import-Konfiguration greifen immer und überschreiben
  darum oft die eigenen Zuordnungen; sie lassen sich hier einzeln oder alle auf einmal abschalten. In den
  Buchungsdetails zeigt **„Welche Regeln setzen hier die Kategorie?“** Schritt für Schritt, was Firefly beim Import
  mit dieser Buchung macht.
- **Alte Kategorien in Regeln und Import** (Aufräumen) – findet Firefly-Regeln, die noch eine zusammengeführte
  oder gelöschte Kategorie setzen (und stellt sie per n8n um, `typ: regeln_aendern`), dieselben Fälle in den
  eigenen Zuordnungen, Labor-Regeln und im Import-Plan („Im Dashboard umstellen“) und in der Import-Konfiguration
  des Data Importers (korrigierte Datei zum Herunterladen; weitere Konten per Dateiauswahl). Sonst legt Firefly
  die alten Kategorien beim nächsten Import neu an.
- **Leere Gegenkonten und Tags** (Aufräumen) – Gegenkonten und Tags ohne eine einzige Buchung (alle Jahre,
  frisch bei Firefly), ausgewählte löschen (`typ: konten_loeschen` / `tags_loeschen`).

Empfohlene Reihenfolge: CSV-Abgleich (Empfänger nachtragen) → Gegenkonten zusammenführen →
Regeln aus der Import-Konfiguration übertragen.

### Datensicherung von Firefly per n8n

Die Firefly-API kann keine Datenbank-Sicherung auslösen (sie kennt nur CSV-Exporte, die sich
nicht zurückspielen lassen). `n8n/firefly-backup.json` sichert deshalb direkt auf dem
Docker-Host von Firefly per SSH:

- **Datenbank** – MariaDB/MySQL (`mariadb-dump`) oder Postgres (`pg_dump`); Container und
  Zugangsdaten werden automatisch erkannt (aus den Umgebungsvariablen des DB-Containers)
- **Anhänge** (`storage/upload`) und **APP_KEY** – Firefly verschlüsselt Anhänge damit
- Prüfung, dass der Dump wirklich Tabellen enthält; alte Sicherungen nach 14 Tagen löschen
- je Sicherung ein Ordner `~/firefly-backups/firefly-<datum>` mit `LIESMICH.txt` zum Wiederherstellen

Einrichten: Workflow importieren, im Knoten **Sicherung auf dem Firefly-Host** SSH-Zugangsdaten
für den Firefly-Host anlegen (Benutzer mit Docker-Rechten), im Knoten **Einstellungen** bei Bedarf
Ordner, Aufbewahrung oder Container-Namen setzen (leer = automatisch), aktivieren. Er läuft
täglich um 3:17 Uhr. Im Dashboard eine Automation mit Auslöser **Firefly-Backup** und der
Webhook-URL anlegen – dann zeigt die Seite **Prüfen** den Stand der letzten Sicherung und hat
einen Knopf „Jetzt sichern“. Tipp: die Sicherungen zusätzlich auf ein anderes Gerät kopieren.

## Demo ohne eigene Firefly-Instanz

```bash
npm install
npm run demo
```

Startet eine simulierte Firefly-API mit erfundenen Beispieldaten (Port 8090) plus das Dashboard
auf <http://localhost:8080>.

## Konfiguration

| Variable | Pflicht | Bedeutung |
|---|---|---|
| `FIREFLY_URL` | ja | Adresse der Firefly-III-Instanz |
| `FIREFLY_TOKEN` | ja | Personal Access Token |
| `PORT` / `HOST` | nein | Adresse des Dashboards (Standard `0.0.0.0:8080`) |
| `DASHBOARD_USER` / `DASHBOARD_PASSWORD` | nein | Passwortschutz mit Anmeldeseite – **empfohlen**, sobald das Dashboard nicht nur lokal läuft. „Angemeldet bleiben“ hält 180 Tage je Gerät und verlängert sich bei Benutzung; Neustarts und Updates melden niemanden ab (Schlüssel in `DATA_DIR/session-secret`). Passwort ändern meldet alle Geräte ab. Für Skripte geht weiterhin HTTP Basic Auth. |
| `FIREFLY_PUBLIC_URL` | nein | Basis für „In Firefly öffnen“-Links |
| `CACHE_SECONDS` | nein | Gültigkeit für Daten des laufenden Zeitraums (Standard 60 s; danach wird sofort die letzte Antwort gezeigt und im Hintergrund erneuert) |
| `CACHE_HISTORY_HOURS` | nein | Gültigkeit für abgeschlossene Zeiträume (Standard 12 h). Buchungslisten über mehrere Monate werden je Kalendermonat abgefragt; der Zwischenspeicher liegt zusätzlich in `DATA_DIR/cache` und übersteht Neustarts und Updates |
| `WARM_MINUTES` | nein | Vorwärmen alle N Minuten (Standard 10, `0` = aus) |
| `LEDGER` | nein | `0` schaltet das Monatsbuch (eigene Summen, automatische Kategorien) ab – dann fragt jede Summe wieder Firefly (Standard an) |
| `FIREFLY_CONCURRENCY` | nein | Höchstzahl gleichzeitiger Anfragen an Firefly (Standard 4) |
| `OLLAMA_URL` / `OLLAMA_MODEL` | nein | Vorgabe für die KI-Analyse im Labor (Standard `http://ollama:11434`, Modell im Labor wählbar) |
| `OLLAMA_WAIT_MINUTES` | nein | Vorgabe für die Wartezeit aufs erste Wort (5, 10, 20 oder 30; Standard 10, im Labor änderbar) |
| `DATA_DIR` | nein | Ablage für Automationen (Standard `./data`, im Docker-Image `/data`) |
| `MQTT_ENABLED` | nein | Kennzahlen an Home Assistant senden (Standard `false`, siehe [Home Assistant (MQTT)](#home-assistant-mqtt)) |
| `MQTT_URL` / `MQTT_USER` / `MQTT_PASSWORD` | nein | Broker, z. B. `mqtt://homeassistant.local:1883` (auch `mqtts://`) |
| `MQTT_BASE_TOPIC` / `MQTT_DISCOVERY_PREFIX` | nein | Topics (Standard `firefly_dashboard` / `homeassistant`) |
| `MQTT_PUBLISH_INTERVAL` | nein | Sekunden zwischen zwei Sendungen (Standard 1800, mindestens 60) |
| `MQTT_ACCOUNTS` | nein | Firefly-Konto-IDs (kommagetrennt), die einzeln als Sensor erscheinen |
| `MQTT_SEND_BALANCES` / `_MONTH` / `_BUDGETS` / `_RECURRING` | nein | Gruppen einzeln abschalten (Standard jeweils `true`) |
| `MQTT_MONTH` | nein | `kalender` (Standard) oder `gehalt` |
| `PUBLIC_URL` | nein | Adresse des Dashboards für den Link „Gerät besuchen“ in Home Assistant |

## Geschwindigkeit

Firefly III braucht pro Abfrage oft mehrere hundert Millisekunden – auf kleinen Servern auch
Sekunden – und bearbeitet nur wenige gleichzeitig. Das Dashboard gleicht das aus:

- **Monatsbuch statt Einzelabfragen:** Der Server lädt die Ein- und Ausgänge je Kalendermonat
  einmal (zwei Abfragen) und rechnet alle Summen selbst – Einnahmen, Ausgaben, je Kategorie, je
  Tag – statt Firefly für jede Summe einzeln zu fragen. Jeder Zeitraum (Gehaltsmonat, Vorjahr,
  eigener Zeitraum) ist damit sofort da, sobald seine Monate geladen sind. Eine **Selbstprüfung**
  vergleicht die eigenen Summen täglich mit Firefly (Seite „Zuordnen“, unten; im Log
  „Selbstprüfung: …“). `LEDGER=0` schaltet auf Einzelabfragen zurück.
- **Zwischenspeicher mit Gedächtnis:** Abgeschlossene Monate bleiben 12 h gültig, der laufende
  60 s. Ist ein Eintrag abgelaufen, wird sofort die letzte Antwort gezeigt und im Hintergrund
  erneuert. Der Zwischenspeicher liegt auch auf der Platte (`DATA_DIR/cache`) und übersteht
  Neustarts und Updates. Nach einer Änderung per n8n wird nichts gelöscht: Die letzten Wochen
  werden frisch geholt, Älteres wird sofort gezeigt und im Hintergrund erneuert.
- **Vorladen:** Beim Start und alle 10 Minuten lädt der Server die letzten 37 Monate, Konten,
  Kategorien und Tags selbst vor.
- **Weniger und leichtere Abfragen:** gleiche Anfragen laufen nur einmal, große Listen in
  250er-Paketen, Antworten komprimiert, im Browser 3 Minuten gemerkt.
- Unten in der Seitenleiste steht die Antwortzeit von Firefly und die Trefferquote des
  Zwischenspeichers (Maus darüber zeigt die langsamsten Abfragen).

**Neu laden** (Pfeil oben rechts) holt alles frisch aus Firefly – z. B. nachdem du in Firefly
alte Buchungen umkategorisiert hast, denn abgeschlossene Monate werden sonst bis zu 12 h aus
dem Zwischenspeicher gezeigt.

## Als App installieren

Im Browser des Handys „Zum Startbildschirm hinzufügen“ wählen. Für die vollständige
App-Installation (Android/Chrome) und den Offline-Modus muss das Dashboard über **HTTPS**
erreichbar sein, z. B. über denselben Reverse Proxy wie Firefly – über `http://IP:8080`
funktioniert es nur als normales Lesezeichen.

## Hinweise

- Der Kontostand-Verlauf nutzt Fireflys Diagramm-Endpunkt; er zeigt die Konten, die in Firefly
  für die Startseite ausgewählt sind (*Optionen → Einstellungen → Konten auf der Startseite*).
- Bei mehreren Währungen werden Summen in der jeweils häufigsten Währung angezeigt.
- Getestet mit der Firefly-III-API v6.

## Unterstützen

Das Dashboard ist kostenlos und entsteht in meiner Freizeit. Wenn es dir hilft und du meine Arbeit
unterstützen möchtest, freue ich mich über einen Beitrag per
**[PayPal.me/FrankTylinski](https://www.paypal.me/FrankTylinski)** – danke!
