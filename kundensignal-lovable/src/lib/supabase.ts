import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Supabase project → Settings → API. Either set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (.env, Vercel, Netlify)
// or paste the two values here. The anon key is public by design; the database is protected by row level security.
const SUPABASE_URL = "";
const SUPABASE_ANON_KEY = "";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || SUPABASE_URL;
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || SUPABASE_ANON_KEY;

/** null when Supabase is not configured yet: the site then falls back to e-mail. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

export interface Lead {
  id: string;
  created_at: string;
  name: string;
  branche: string;
  bundesland: string;
  ansprechpartner: string;
  strasse: string;
  plz_ort: string;
  telefon: string;
  website: string;
  quelle: string;
  score: number | null;
  befunde: string[];
  geprueft_am: string | null;
  slug: string | null;
  paket: "website" | "app" | "kombi";
  befund_brief: string;
  status: LeadStatus;
  notiz: string;
}

export const STATUSES = {
  neu: "Neu",
  geprueft: "Geprüft",
  entwurf: "Entwurf fertig",
  brief: "Brief verschickt",
  bestellt: "Bestellt",
  kein_interesse: "Kein Interesse",
  widerspruch: "Widerspruch – nie wieder anschreiben",
} as const;
export type LeadStatus = keyof typeof STATUSES;
