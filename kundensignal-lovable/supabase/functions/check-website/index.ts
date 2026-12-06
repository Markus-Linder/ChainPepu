// Supabase Edge Function: checks one business website and returns score + findings.
// Called from the admin area with the logged-in admin's token. Deploy:
//   supabase functions deploy check-website
import { createClient } from "npm:@supabase/supabase-js@2";
import { analyze, isPrivateAddress } from "../_shared/analyze.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** Only public http(s) hosts: blocks localhost, IP literals in private ranges and hosts resolving to them. */
async function assertPublic(url: URL) {
  if (!/^https?:$/.test(url.protocol)) throw new Error("Nur http/https erlaubt");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Interne Adresse");
  }
  if (isPrivateAddress(host)) throw new Error("Interne Adresse");
  if (!/^[\d.:]+$/.test(host)) {
    const ips = [
      ...(await Deno.resolveDns(host, "A").catch(() => [] as string[])),
      ...(await Deno.resolveDns(host, "AAAA").catch(() => [] as string[])),
    ];
    if (!ips.length) throw new Error("Domain nicht gefunden");
    if (ips.some(isPrivateAddress)) throw new Error("Interne Adresse");
  }
}

/** fetch with manual redirects so every hop is checked. */
async function get(start: string, timeoutMs = 15000) {
  const began = Date.now();
  let url = new URL(start);
  for (let hop = 0; hop < 6; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; website-check/1.0)" },
    });
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      await res.body?.cancel();
      url = new URL(loc, url);
      continue;
    }
    // Cap the body at 2 MB.
    const body = (await res.text()).slice(0, 2_000_000);
    return { status: res.status, url: url.toString(), body, ms: Date.now() - began };
  }
  throw new Error("Zu viele Weiterleitungen");
}

async function check(website: string) {
  let site = website.trim();
  if (!site) return { score: 100, findings: ["Keine Website – bester Kandidat"], finalUrl: "", ms: null };
  if (!/^https?:\/\//i.test(site)) site = `https://${site}`;
  let page;
  let httpsWorks = true;
  try {
    page = await get(site.replace(/^http:/i, "https:"));
    // A server error on https (or a proxy answering 503 for a failed TLS connection) → try plain http.
    if (page.status >= 500) throw new Error(`https ${page.status}`);
  } catch (e) {
    if ((e as Error).message === "Interne Adresse") throw e;
    httpsWorks = false;
    try {
      page = await get(site.replace(/^https:/i, "http:"));
    } catch (err) {
      return { score: 90, findings: [`Website nicht erreichbar (${(err as Error).message || (err as Error).name})`], finalUrl: site, ms: null };
    }
  }
  if (page.status >= 400) return { score: 90, findings: [`Website defekt (Fehler ${page.status})`], finalUrl: page.url, ms: page.ms };
  if (!page.url.startsWith("https:")) httpsWorks = false;
  const origin = new URL(page.url).origin;
  const robots = await get(`${origin}/robots.txt`, 8000).then((r) => (r.status < 400 ? r.body : "")).catch(() => "");
  const llms = await get(`${origin}/llms.txt`, 8000).then((r) => r.status < 400 && !/<html/i.test(r.body)).catch(() => false);
  const result = analyze({ finalUrl: page.url, html: page.body, ms: page.ms, robots, llms, httpsWorks });
  if (!result.findings.length) result.findings.push("Website in gutem Zustand");
  return { ...result, finalUrl: page.url, ms: page.ms };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST erwartet" }, 405);

  // Only admins (table public.admins) may use the checker.
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: isAdmin, error } = await supabase.rpc("is_admin");
  if (error || !isAdmin) return json({ error: "Nicht berechtigt" }, 403);

  const { website } = await req.json().catch(() => ({ website: undefined }));
  if (typeof website !== "string") return json({ error: "Feld 'website' fehlt" }, 400);
  try {
    return json(await check(website));
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
