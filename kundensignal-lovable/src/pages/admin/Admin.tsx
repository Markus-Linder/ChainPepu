import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { config } from "@/config";
import { parseCsv, slugify, toCsv } from "@/lib/csv";
import { STATUSES, supabase, type Lead, type LeadStatus } from "@/lib/supabase";
import Login from "./Login";
import { useAdmin } from "./useAdmin";

const Setup = () => (
  <main className="legal">
    <h1>Admin</h1>
    <div className="todo">
      Supabase ist noch nicht verbunden. In Lovable: <b>Supabase verbinden</b>, oder lokal die Datei <code>.env</code> mit
      <code> VITE_SUPABASE_URL</code> und <code>VITE_SUPABASE_ANON_KEY</code> anlegen. Anleitung in der README.
    </div>
  </main>
);

const scoreColor = (s: number | null) => (s == null ? "bg-line" : s >= 60 ? "bg-signal text-white" : s >= 30 ? "bg-signal-2" : "bg-green-200");

export default function Admin() {
  const { session, isAdmin } = useAdmin();
  if (!supabase) return <Setup />;
  if (!session) return <Login />;
  if (isAdmin === null) return <p className="p-10">Lade …</p>;
  if (!isAdmin) {
    return (
      <main className="legal">
        <h1>Kein Zugriff</h1>
        <p>Das Konto {session.user.email} ist kein Admin. Im Supabase SQL Editor ausführen:</p>
        <pre className="bg-white p-4 rounded-xl border border-line overflow-auto">insert into public.admins (email) values ('{session.user.email}');</pre>
        <button className="btn btn-line mt-4" onClick={() => supabase!.auth.signOut()}>Abmelden</button>
      </main>
    );
  }
  return <Dashboard />;
}

function Dashboard() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [filter, setFilter] = useState<"alle" | LeadStatus>("alle");
  const [land, setLand] = useState("alle");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [counts, setCounts] = useState({ anfragen: 0, bestellungen: 0 });

  const load = useCallback(async () => {
    const { data, error } = await supabase!.from("leads").select("*").order("score", { ascending: false, nullsFirst: false }).order("created_at");
    if (error) alert(error.message);
    setLeads((data as Lead[]) ?? []);
    const [a, b] = await Promise.all([
      supabase!.from("anfragen").select("id", { count: "exact", head: true }),
      supabase!.from("bestellungen").select("id", { count: "exact", head: true }),
    ]);
    setCounts({ anfragen: a.count ?? 0, bestellungen: b.count ?? 0 });
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => leads.filter((l) =>
    (filter === "alle" || l.status === filter) &&
    (land === "alle" || l.bundesland === land) &&
    (!q || `${l.name} ${l.branche} ${l.plz_ort}`.toLowerCase().includes(q.toLowerCase()))), [leads, filter, land, q]);

  async function importCsv(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const rows = parseCsv(await file.text());
    const known = new Set(leads.map((l) => `${l.name}|${l.plz_ort}`.toLowerCase()));
    const fresh = rows
      .filter((r) => r.name || r.firma)
      .map((r) => ({
        name: r.name || r.firma,
        branche: r.branche ?? "",
        bundesland: r.bundesland ?? "",
        ansprechpartner: r.ansprechpartner ?? "",
        strasse: r.strasse ?? "",
        plz_ort: r.plz_ort ?? r.ort ?? "",
        telefon: r.telefon ?? "",
        website: r.website ?? "",
        quelle: r.quelle ?? "",
      }))
      .filter((r) => !known.has(`${r.name}|${r.plz_ort}`.toLowerCase()));
    if (!fresh.length) return alert("Keine neuen Betriebe in der Datei (Duplikate werden übersprungen).");
    const { error } = await supabase!.from("leads").insert(fresh);
    if (error) alert(error.message);
    else alert(`${fresh.length} Betriebe importiert.`);
    load();
  }

  async function check(ids: string[]) {
    const todo = leads.filter((l) => ids.includes(l.id));
    let done = 0;
    const queue = [...todo];
    await Promise.all(Array.from({ length: 3 }, async () => {
      while (queue.length) {
        const l = queue.shift()!;
        setBusy(`Prüfe ${++done}/${todo.length}: ${l.name}`);
        const { data, error } = await supabase!.functions.invoke("check-website", { body: { website: l.website } });
        const patch = error || data?.error
          ? { befunde: [`Prüfung fehlgeschlagen: ${data?.error ?? error?.message}`], geprueft_am: new Date().toISOString() }
          : {
              score: data.score,
              befunde: data.findings,
              website: data.finalUrl || l.website,
              geprueft_am: new Date().toISOString(),
              status: l.status === "neu" ? "geprueft" : l.status,
            };
        await supabase!.from("leads").update(patch).eq("id", l.id);
      }
    }));
    setBusy("");
    load();
  }

  async function update(l: Lead, patch: Partial<Lead>) {
    setLeads((all) => all.map((x) => (x.id === l.id ? { ...x, ...patch } : x)));
    const { error } = await supabase!.from("leads").update(patch).eq("id", l.id);
    if (error) {
      alert(error.message);
      load();
    }
  }

  async function remove(ids: string[]) {
    if (!confirm(`${ids.length} Betrieb(e) endgültig löschen?`)) return;
    await supabase!.from("leads").delete().in("id", ids);
    setSelected(new Set());
    load();
  }

  function exportCsv() {
    const cols = ["score", "status", "name", "branche", "bundesland", "ansprechpartner", "strasse", "plz_ort", "telefon", "website", "slug", "paket", "befund_brief", "befunde", "quelle"];
    const rows = shown.map((l) => ({ ...l, befunde: l.befunde.join(" | ") }));
    const blob = new Blob([`﻿${toCsv(rows, cols)}`], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kundensignal-betriebe-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });
  const sel = [...selected];
  const cell = "px-3 py-2 align-top";
  return (
    <div className="min-h-screen p-4 md:p-8">
      <header className="flex flex-wrap gap-3 items-center justify-between mb-6">
        <div>
          <Link to="/" className="logo text-ink">{config.agencyName}<span className="dot" /></Link>
          <span className="ml-3 text-muted">Admin · {config.regions.join(" & ")}</span>
        </div>
        <div className="flex flex-wrap gap-2 items-center text-sm">
          <span className="rounded-full bg-white border border-line px-3 py-1">Anfragen: {counts.anfragen}</span>
          <span className="rounded-full bg-white border border-line px-3 py-1">Bestellungen: {counts.bestellungen}</span>
          <button className="btn btn-line btn-sm" onClick={() => supabase!.auth.signOut()}>Abmelden</button>
        </div>
      </header>

      <div className="bg-white border border-line rounded-3xl p-4 mb-4 flex flex-wrap gap-2 items-center">
        <label className="btn btn-signal btn-sm">
          CSV importieren
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={importCsv} />
        </label>
        <button className="btn btn-line btn-sm" disabled={!!busy || !shown.length} onClick={() => check(shown.filter((l) => !l.geprueft_am).map((l) => l.id))}>Ungeprüfte prüfen</button>
        <button className="btn btn-line btn-sm" disabled={!!busy || !sel.length} onClick={() => check(sel)}>Auswahl prüfen ({sel.length})</button>
        <Link className={`btn btn-line btn-sm ${sel.length ? "" : "pointer-events-none opacity-50"}`} to={`/admin/briefe?ids=${sel.join(",")}`}>Briefe für Auswahl</Link>
        <button className="btn btn-line btn-sm" onClick={exportCsv}>Export CSV</button>
        <button className="btn btn-line btn-sm" disabled={!sel.length} onClick={() => remove(sel)}>Löschen</button>
        <span className="flex-1" />
        <input className="border border-line rounded-full px-4 py-2" placeholder="Suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="border border-line rounded-full px-3 py-2" value={land} onChange={(e) => setLand(e.target.value)}>
          <option value="alle">Alle Länder</option>
          {config.regions.map((r) => <option key={r}>{r}</option>)}
        </select>
        <select className="border border-line rounded-full px-3 py-2" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="alle">Alle Status</option>
          {Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {busy && <p className="mb-3 text-signal font-bold">{busy}</p>}
      <p className="text-sm text-muted mb-3">
        CSV-Spalten: <code>name,branche,bundesland,ansprechpartner,strasse,plz_ort,telefon,website,quelle</code>. Nur öffentlich zugängliche Firmendaten.
        Punktzahl: je höher, desto dringender braucht der Betrieb eine neue Website.
      </p>

      <div className="bg-white border border-line rounded-3xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-muted border-b border-line">
            <tr>
              <th className={cell}><input type="checkbox" checked={shown.length > 0 && shown.every((l) => selected.has(l.id))}
                onChange={(e) => setSelected(e.target.checked ? new Set(shown.map((l) => l.id)) : new Set())} /></th>
              <th className={cell}>Punkte</th><th className={cell}>Betrieb</th><th className={cell}>Befunde</th>
              <th className={cell}>Entwurf</th><th className={cell}>Status</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => (
              <tr key={l.id} className="border-b border-line last:border-0">
                <td className={cell}><input type="checkbox" checked={selected.has(l.id)} onChange={() => toggle(l.id)} /></td>
                <td className={cell}><span className={`inline-block min-w-10 text-center rounded-full px-2 py-1 font-bold ${scoreColor(l.score)}`}>{l.score ?? "–"}</span></td>
                <td className={`${cell} min-w-56`}>
                  <b>{l.name}</b><div className="text-muted">{l.branche} · {l.plz_ort}{l.bundesland ? ` · ${l.bundesland}` : ""}</div>
                  {l.website ? <a className="underline break-all" href={l.website} target="_blank" rel="noopener noreferrer">{l.website.replace(/^https?:\/\//, "")}</a> : <i className="text-muted">keine Website</i>}
                  {l.telefon && <div>{l.telefon}</div>}
                </td>
                <td className={`${cell} min-w-72`}>
                  <ul className="list-disc pl-4 text-muted">{l.befunde.map((b) => <li key={b}>{b}</li>)}</ul>
                  <input className="mt-1 w-full border border-line rounded-lg px-2 py-1" placeholder="Satz für den Brief …" defaultValue={l.befund_brief}
                    onBlur={(e) => e.target.value !== l.befund_brief && update(l, { befund_brief: e.target.value })} />
                </td>
                <td className={`${cell} min-w-44`}>
                  <div className="flex gap-1">
                    <input className="w-full border border-line rounded-lg px-2 py-1" placeholder={slugify(l.name)} defaultValue={l.slug ?? ""}
                      onBlur={(e) => {
                        const v = e.target.value ? slugify(e.target.value) : null;
                        if (v !== l.slug) update(l, { slug: v });
                      }} />
                  </div>
                  <select className="mt-1 w-full border border-line rounded-lg px-2 py-1" value={l.paket} onChange={(e) => update(l, { paket: e.target.value as Lead["paket"] })}>
                    {config.packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  {l.slug && <a className="underline text-xs" href={`/previews/${l.slug}/`} target="_blank" rel="noopener">Entwurf öffnen</a>}
                </td>
                <td className={cell}>
                  <select className="border border-line rounded-lg px-2 py-1" value={l.status} onChange={(e) => update(l, { status: e.target.value as LeadStatus })}>
                    {Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </td>
              </tr>
            ))}
            {!shown.length && <tr><td className="p-8 text-center text-muted" colSpan={6}>Noch keine Betriebe. CSV importieren.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
