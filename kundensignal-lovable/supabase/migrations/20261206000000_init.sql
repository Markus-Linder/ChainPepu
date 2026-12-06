-- Kundensignal: database schema. Run in Supabase → SQL Editor (or `supabase db push`).

-- Who may use the admin area. Add your own login e-mail after creating the user:
--   insert into public.admins (email) values ('du@example.de');
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- Businesses we research, check and write to.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  branche text not null default '',
  bundesland text not null default '',        -- Baden-Württemberg | Bayern
  ansprechpartner text not null default '',
  strasse text not null default '',
  plz_ort text not null default '',
  telefon text not null default '',
  website text not null default '',
  quelle text not null default '',            -- where the public business data came from (DSGVO Art. 14)
  score int,                                   -- higher = needs a new website more
  befunde text[] not null default '{}',
  geprueft_am timestamptz,
  slug text unique,                            -- folder of the draft under /previews/<slug>/
  paket text not null default 'website' check (paket in ('website', 'app', 'kombi')),
  befund_brief text not null default '',       -- one sentence for the letter
  status text not null default 'neu'
    check (status in ('neu', 'geprueft', 'entwurf', 'brief', 'bestellt', 'kein_interesse', 'widerspruch')),
  notiz text not null default ''
);
alter table public.leads enable row level security;
create policy "admins manage leads" on public.leads for all using (public.is_admin()) with check (public.is_admin());

-- Requests from the contact form on the homepage.
create table if not exists public.anfragen (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  firma text not null check (char_length(firma) between 1 and 200),
  name text not null default '' check (char_length(name) <= 200),
  email text not null check (char_length(email) between 3 and 200),
  telefon text not null default '' check (char_length(telefon) <= 60),
  website text not null default '' check (char_length(website) <= 300),
  nachricht text not null default '' check (char_length(nachricht) <= 3000)
);
alter table public.anfragen enable row level security;
create policy "anyone can send a request" on public.anfragen for insert to anon, authenticated with check (true);
create policy "admins read requests" on public.anfragen for select using (public.is_admin());
create policy "admins delete requests" on public.anfragen for delete using (public.is_admin());

-- Orders from /bestellen (before payment via Stripe Payment Link).
create table if not exists public.bestellungen (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  paket text not null check (paket in ('website', 'app', 'kombi')),
  site text not null default '' check (char_length(site) <= 100),
  firma text not null check (char_length(firma) between 1 and 200),
  name text not null check (char_length(name) between 1 and 200),
  email text not null check (char_length(email) between 3 and 200),
  telefon text not null default '' check (char_length(telefon) <= 60),
  status text not null default 'neu' check (status in ('neu', 'bezahlt', 'in_arbeit', 'live', 'storniert'))
);
alter table public.bestellungen enable row level security;
create policy "anyone can order" on public.bestellungen for insert to anon, authenticated with check (status = 'neu');
create policy "admins manage orders" on public.bestellungen for all using (public.is_admin()) with check (public.is_admin());
