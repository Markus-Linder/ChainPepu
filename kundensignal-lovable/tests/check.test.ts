import { describe, expect, it } from "vitest";
import { analyze, isPrivateAddress } from "../supabase/functions/_shared/analyze";
import { parseCsv, slugify } from "../src/lib/csv";

const good = `<!doctype html><html><head><title>Elektro Maier – Elektriker in Ulm</title>
<meta name="viewport" content="width=device-width"><meta name="description" content="x">
<script type="application/ld+json">{"@type":"Electrician","name":"Elektro Maier"}</script></head>
<body><a href="/impressum">Impressum</a> <a href="/datenschutz">Datenschutz</a> © 2026</body></html>`;

describe("analyze", () => {
  it("scores a modern site low", () => {
    const r = analyze({ finalUrl: "https://maier.de/", html: good, ms: 800, robots: "", llms: true, httpsWorks: true }, new Date("2026-12-01"));
    expect(r.score).toBe(0);
  });
  it("finds the typical problems of an old site", () => {
    const html = "<html><body><font>Willkommen</font> &copy; 2015</body></html>";
    const robots = "User-agent: GPTBot\nDisallow: /\n";
    const r = analyze({ finalUrl: "http://maier.jimdosite.com/", html, ms: 4200, robots, llms: false, httpsWorks: false }, new Date("2026-12-01"));
    expect(r.findings.join(" ")).toMatch(/Handys.*langsam.*© 2015.*Impressum.*Datenschutz.*Baukasten.*Veraltete.*strukturierten.*GPTBot.*llms/s);
    expect(r.score).toBe(25 + 25 + 10 + 15 + 15 + 10 + 10 + 10 + 10 + 10 + 5 + 5 + 5);
  });
});

describe("helpers", () => {
  it("blocks private addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.0.1", "172.20.0.1", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1"]) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    expect(isPrivateAddress("93.184.216.34")).toBe(false);
  });
  it("parses CSV with semicolons, quotes and BOM", () => {
    expect(parseCsv('﻿name;website\n"Bäckerei ""Süß""";baeckerei.de\n')).toEqual([{ name: 'Bäckerei "Süß"', website: "baeckerei.de" }]);
  });
  it("makes slugs", () => {
    expect(slugify("Bäckerei Müller & Söhne GmbH")).toBe("baeckerei-mueller-soehne-gmbh");
  });
});
