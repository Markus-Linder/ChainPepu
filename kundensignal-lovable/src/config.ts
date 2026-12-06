// Central configuration: name, contact, regions, packages and prices.
// Change values here – the home page, order page, letters and admin all read from this file.

export type PackageId = "website" | "app" | "kombi";

export interface Package {
  id: PackageId;
  name: string;
  setupPrice: number;
  monthlyPrice: number;
  /** Stripe Payment Link (https://buy.stripe.com/...). Empty = order is sent by e-mail. */
  stripePaymentLink: string;
  includes: string[];
}

export const config = {
  agencyName: "Kundensignal",
  domain: "kundensignal.de",
  baseUrl: "https://kundensignal.de",
  tagline: "Websites und Apps mit Wow-Effekt – gefunden bei Google und in der KI.",
  regions: ["Baden-Württemberg", "Bayern"],
  owner: "Vorname Nachname",
  street: "Musterstraße 1",
  city: "12345 Musterstadt",
  phone: "+49 000 000000",
  email: "hallo@kundensignal.de",
  /** Days after which an unsold draft is deleted (mentioned in letters). */
  previewDays: 30,
  packages: [
    {
      id: "website",
      name: "Wow-Website",
      setupPrice: 1290,
      monthlyPrice: 49,
      stripePaymentLink: "",
      includes: [
        "Individuelles Design – keine Vorlage, exklusiv für Ihren Betrieb",
        "Animationen und Effekte, perfekt auf Handy, Tablet und PC",
        "KI-Sichtbarkeit: optimiert für ChatGPT, Gemini, Claude, Perplexity & Co.",
        "Google-Optimierung (SEO) und strukturierte Daten",
        "Anfrage-Formular, WhatsApp- und Anruf-Button",
        "Impressum, Datenschutz, SSL-Verschlüsselung",
        "Hosting, Updates, Sicherheit und kleine Änderungen jeden Monat",
      ],
    },
    {
      id: "app",
      name: "Eigene Betriebs-App",
      setupPrice: 2490,
      monthlyPrice: 79,
      stripePaymentLink: "",
      includes: [
        "App mit Ihrem Logo auf dem Handy-Startbildschirm Ihrer Kunden – ohne App-Store-Gebühren",
        "Zugeschnitten auf Ihren Betrieb: Terminbuchung, Bestellungen, Stempelkarte, Kundenkonto …",
        "Funktioniert auf iPhone und Android, auch mit schlechtem Netz",
        "Verwaltung für Sie und Ihr Team",
        "Hosting, Updates, Sicherheit und Support jeden Monat",
      ],
    },
    {
      id: "kombi",
      name: "Website + App",
      setupPrice: 3290,
      monthlyPrice: 109,
      stripePaymentLink: "",
      includes: [
        "Alles aus Wow-Website und Betriebs-App",
        "Ein Design, ein Ansprechpartner, eine Rechnung",
        "Sie sparen 490 € bei der Einrichtung",
      ],
    },
  ] as Package[],
};

export const eur = (n: number) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

export const findPackage = (id: string | null | undefined) =>
  config.packages.find((p) => p.id === id) ?? config.packages[0];
