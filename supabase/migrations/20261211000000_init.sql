-- ONYX – Grundschema.
-- Grundsatz: Clients lesen über RLS, schreiben aber NIE direkt in Tabellen.
-- Alles, was Guthaben, Ranking oder Einnahmen verändert, läuft über die Funktionen unten.

create schema if not exists onyx_private; -- nicht über die API erreichbar

-- ---------------------------------------------------------------- Tabellen

create sequence public.founder_seq;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text not null check (handle ~ '^[A-Za-z0-9_]{3,18}$'), -- eindeutig ohne Groß-/Kleinschreibung, siehe Index
  role text not null check (role in ('fan', 'creator')),
  founder_no int unique not null default nextval('public.founder_seq'),
  invite_code text unique not null,
  invited_by uuid references public.profiles,
  bonus_sparks int not null default 0 check (bonus_sparks >= 0), -- geschenkt, schüttet nie aus
  paid_sparks int not null default 0 check (paid_sparks >= 0),   -- gekauft, löst den Split aus
  created_at timestamptz not null default now()
);
create index on public.profiles (invited_by);
create unique index profiles_handle_key on public.profiles (lower(handle));

create table public.creators (
  id uuid primary key default gen_random_uuid(),
  owner uuid unique references public.profiles on delete set null, -- null = noch nicht beansprucht
  name text not null,
  handle text not null,
  platform text not null default 'Twitch' check (platform in ('Twitch', 'YouTube', 'Kick', 'TikTok')),
  category text not null default 'Just Chatting',
  lang text not null default 'DE',
  followers int not null default 0 check (followers >= 0),
  live boolean not null default false,
  viewers int not null default 0,
  streak_days int not null default 0,
  verified boolean not null default false,
  bio text not null default '' check (char_length(bio) <= 160),
  created_at timestamptz not null default now()
);

create unique index creators_handle_key on public.creators (lower(handle));

create table public.hypes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  creator_id uuid not null references public.creators on delete cascade,
  paid boolean not null,
  created_at timestamptz not null default now()
);
create index on public.hypes (creator_id, created_at);
create index on public.hypes (user_id, created_at);

-- Scout-Anteile: entstehen nur durch Gratis-Hypes.
create table public.stakes (
  user_id uuid not null references public.profiles on delete cascade,
  creator_id uuid not null references public.creators on delete cascade,
  weight numeric(12, 2) not null check (weight > 0),
  first_hype_at timestamptz not null default now(),
  primary key (user_id, creator_id)
);
create index on public.stakes (creator_id);

create table public.boosts (
  id bigint generated always as identity primary key,
  creator_id uuid not null references public.creators on delete cascade,
  bought_by uuid references public.profiles on delete set null,
  source text not null check (source in ('paid', 'drop')),
  starts_at timestamptz not null,
  ends_at timestamptz not null
);
create index on public.boosts (creator_id, ends_at);

-- Einnahmen-Journal in Cent. user_id null = Plattform oder noch nicht beanspruchter Creator.
create table public.earnings (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles on delete set null,
  source text not null check (source in ('creator', 'scout', 'circle', 'platform', 'unclaimed')),
  cents numeric(14, 4) not null check (cents >= 0),
  creator_id uuid references public.creators on delete set null,
  created_at timestamptz not null default now()
);
create index on public.earnings (user_id);
create index on public.earnings (creator_id) where source = 'unclaimed';

create table public.spark_purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  sparks int not null check (sparks > 0),
  provider text not null,       -- 'apple' | 'google' | 'stripe'
  provider_ref text not null,   -- Transaktions-ID des Anbieters
  created_at timestamptz not null default now(),
  unique (provider, provider_ref)
);

create table public.drop_claims (
  drop_no int not null, -- JJJJMMTT (Europe/Berlin)
  user_id uuid not null references public.profiles on delete cascade,
  creator_id uuid not null references public.creators on delete cascade,
  created_at timestamptz not null default now(),
  primary key (drop_no, user_id)
);

-- ---------------------------------------------------------------- Regeln

create function public.league(p_followers int) returns text language sql immutable as $$
  select case when p_followers < 10000 then 'Rookie' when p_followers < 100000 then 'Rising'
              when p_followers < 1000000 then 'Pro' else 'Icon' end
$$;

create function onyx_private.league_weight(p_league text) returns numeric language sql immutable as $$
  select case p_league when 'Rookie' then 3 when 'Rising' then 2 when 'Pro' then 1.5 else 1 end
$$;

create function onyx_private.uid() returns uuid language plpgsql stable as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return auth.uid();
end $$;

-- Bonus-Guthaben zuerst verbrauchen. Gibt zurück, wie viele GEKAUFTE Sparks verbraucht wurden.
create function onyx_private.spend(p_user uuid, p_cost int) returns int
language plpgsql set search_path = '' as $$
declare v_bonus int; v_paid int; v_from_bonus int;
begin
  select bonus_sparks, paid_sparks into v_bonus, v_paid from public.profiles where id = p_user for update;
  if not found then raise exception 'no_profile'; end if;
  if v_bonus + v_paid < p_cost then raise exception 'insufficient_sparks'; end if;
  v_from_bonus := least(v_bonus, p_cost);
  update public.profiles
     set bonus_sparks = v_bonus - v_from_bonus, paid_sparks = v_paid - (p_cost - v_from_bonus)
   where id = p_user;
  return p_cost - v_from_bonus;
end $$;

-- Der ONYX Split: 50 % Creator, 20 % Scouts, 10 % Einlader, 20 % Plattform. 1 gekaufter Spark = 1 Cent.
create function onyx_private.distribute(p_spender uuid, p_creator uuid, p_paid int) returns void
language plpgsql set search_path = '' as $$
declare
  v_total numeric := p_paid;
  v_owner uuid; v_inviter uuid; v_weight numeric;
  v_platform numeric := v_total * 0.2;
begin
  if p_paid <= 0 then return; end if;
  select owner into v_owner from public.creators where id = p_creator;
  select invited_by into v_inviter from public.profiles where id = p_spender;

  if v_owner is null then
    -- Wird gutgeschrieben, sobald der Creator sein Profil beansprucht.
    insert into public.earnings (user_id, source, cents, creator_id) values (null, 'unclaimed', v_total * 0.5, p_creator);
  elsif v_owner = p_spender then
    v_platform := v_platform + v_total * 0.5; -- eigenes Spotlight ist Werbung, kein Verdienst
  else
    insert into public.earnings (user_id, source, cents, creator_id) values (v_owner, 'creator', v_total * 0.5, p_creator);
  end if;

  select coalesce(sum(weight), 0) into v_weight from public.stakes where creator_id = p_creator;
  if v_weight > 0 then
    insert into public.earnings (user_id, source, cents, creator_id)
    select user_id, 'scout', v_total * 0.2 * weight / v_weight, p_creator from public.stakes where creator_id = p_creator;
  else
    v_platform := v_platform + v_total * 0.2;
  end if;

  if v_inviter is not null then
    insert into public.earnings (user_id, source, cents, creator_id) values (v_inviter, 'circle', v_total * 0.1, p_creator);
  else
    v_platform := v_platform + v_total * 0.1;
  end if;

  insert into public.earnings (user_id, source, cents, creator_id) values (null, 'platform', v_platform, p_creator);
end $$;

create function onyx_private.berlin_day_start() returns timestamptz language sql stable as $$
  select date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin'
$$;

create function onyx_private.hypes_left(p_user uuid) returns int language sql stable set search_path = '' as $$
  select greatest(0,
    5 + case when (select count(*) from public.profiles where invited_by = p_user) >= 3 then 2 else 0 end
      - (select count(*)::int from public.hypes where user_id = p_user and not paid and created_at >= onyx_private.berlin_day_start()))
$$;

-- ---------------------------------------------------------------- API (für angemeldete Nutzer)

create function public.onboard(p_handle text, p_role text, p_invite_code text default null) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := onyx_private.uid(); v_inviter uuid; v_count int; v_profile public.profiles;
begin
  if exists (select 1 from public.profiles where id = v_uid) then raise exception 'already_onboarded'; end if;
  if exists (select 1 from public.creators where lower(handle) = lower(p_handle)) then raise exception 'handle_taken'; end if;
  if nullif(trim(p_invite_code), '') is not null then
    select id into v_inviter from public.profiles where invite_code = upper(trim(p_invite_code));
    if v_inviter is null then raise exception 'invalid_invite_code'; end if;
  end if;

  begin
    insert into public.profiles (id, handle, role, invite_code, invited_by, bonus_sparks)
    values (v_uid, p_handle, p_role, 'ONYX-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)), v_inviter,
            case when v_inviter is null then 50 else 150 end)
    returning * into v_profile;
  exception when unique_violation then raise exception 'handle_taken';
  end;

  if v_inviter is not null then
    select count(*) into v_count from public.profiles where invited_by = v_inviter;
    update public.profiles set bonus_sparks = bonus_sparks + case when v_count = 1 then 50 else 25 end where id = v_inviter;
  end if;

  if p_role = 'creator' then
    insert into public.creators (owner, name, handle, bio) values (v_uid, p_handle, p_handle, 'Neu im Book. Founding Member.');
  end if;
  return v_profile;
end $$;

create function public.hype(p_creator uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := onyx_private.uid(); v_owner uuid; v_followers int; v_paid boolean;
begin
  perform 1 from public.profiles where id = v_uid for update; -- serialisiert pro Nutzer
  if not found then raise exception 'no_profile'; end if;
  select owner, followers into v_owner, v_followers from public.creators where id = p_creator;
  if not found then raise exception 'creator_not_found'; end if;

  v_paid := onyx_private.hypes_left(v_uid) = 0;
  if v_paid then
    perform onyx_private.distribute(v_uid, p_creator, onyx_private.spend(v_uid, 5));
  elsif v_owner is distinct from v_uid then
    insert into public.stakes (user_id, creator_id, weight)
    values (v_uid, p_creator, onyx_private.league_weight(public.league(v_followers)))
    on conflict (user_id, creator_id) do update set weight = public.stakes.weight + excluded.weight;
  end if;

  insert into public.hypes (user_id, creator_id, paid) values (v_uid, p_creator, v_paid);
  return jsonb_build_object('paid', v_paid, 'hypes_left', onyx_private.hypes_left(v_uid));
end $$;

create function public.boost(p_creator uuid, p_hours int) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := onyx_private.uid(); v_cost int; v_start timestamptz; v_end timestamptz;
begin
  v_cost := case p_hours when 1 then 60 when 24 then 900 else null end;
  if v_cost is null then raise exception 'invalid_duration'; end if;
  if not exists (select 1 from public.creators where id = p_creator) then raise exception 'creator_not_found'; end if;
  perform onyx_private.distribute(v_uid, p_creator, onyx_private.spend(v_uid, v_cost));
  select greatest(now(), coalesce(max(ends_at), now())) into v_start from public.boosts where creator_id = p_creator;
  v_end := v_start + make_interval(hours => p_hours);
  insert into public.boosts (creator_id, bought_by, source, starts_at, ends_at) values (p_creator, v_uid, 'paid', v_start, v_end);
  return v_end;
end $$;

-- Drop: täglich 18:00–19:00 Uhr (Berlin), 5 Gratis-Spotlights, wer zuerst kommt.
create function onyx_private.claim_drop(p_user uuid, p_creator uuid, p_now timestamptz) returns timestamptz
language plpgsql set search_path = '' as $$
declare v_local timestamp := p_now at time zone 'Europe/Berlin'; v_drop int;
begin
  if extract(hour from v_local) <> 18 then raise exception 'drop_closed'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'no_profile'; end if;
  v_drop := to_char(v_local, 'YYYYMMDD')::int;
  perform pg_advisory_xact_lock(v_drop);
  if (select count(*) from public.drop_claims where drop_no = v_drop) >= 5 then raise exception 'drop_sold_out'; end if;
  begin
    insert into public.drop_claims (drop_no, user_id, creator_id) values (v_drop, p_user, p_creator);
  exception when unique_violation then raise exception 'already_claimed';
  end;
  insert into public.boosts (creator_id, bought_by, source, starts_at, ends_at)
  values (p_creator, p_user, 'drop', p_now, p_now + interval '1 hour');
  return p_now + interval '1 hour';
end $$;

create function public.claim_drop(p_creator uuid) returns timestamptz
language sql security definer set search_path = '' as $$
  select onyx_private.claim_drop(onyx_private.uid(), p_creator, now())
$$;

-- Das Book: alle Creator mit den Zahlen, aus denen die App das Momentum berechnet.
create function public.book() returns table (
  id uuid, name text, handle text, platform text, category text, lang text, followers int, live boolean,
  viewers int, streak_days int, verified boolean, bio text, founder_no int, claimed boolean,
  hype_24h int, hype_prev_24h int, boosted_until timestamptz
) language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.handle, c.platform, c.category, c.lang, c.followers, c.live, c.viewers,
         c.streak_days, c.verified, c.bio, p.founder_no, c.owner is not null,
         (select count(*)::int from public.hypes h where h.creator_id = c.id and h.created_at > now() - interval '24 hours'),
         (select count(*)::int from public.hypes h where h.creator_id = c.id
            and h.created_at > now() - interval '48 hours' and h.created_at <= now() - interval '24 hours'),
         (select max(b.ends_at) from public.boosts b where b.creator_id = c.id and b.starts_at <= now() and b.ends_at > now())
    from public.creators c left join public.profiles p on p.id = c.owner
$$;

create function public.my_wallet() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'bonus_sparks', p.bonus_sparks,
    'paid_sparks', p.paid_sparks,
    'hypes_left', onyx_private.hypes_left(p.id),
    'invites', (select count(*) from public.profiles i where i.invited_by = p.id),
    'earnings', (select coalesce(jsonb_object_agg(source, cents), '{}'::jsonb)
                   from (select source, sum(cents) as cents from public.earnings where user_id = p.id group by source) e),
    'stakes', (select coalesce(jsonb_agg(jsonb_build_object('creator_id', s.creator_id, 'weight', s.weight,
                  'share', s.weight / (select sum(weight) from public.stakes t where t.creator_id = s.creator_id))), '[]'::jsonb)
                 from public.stakes s where s.user_id = p.id))
    from public.profiles p where p.id = onyx_private.uid()
$$;

-- ---------------------------------------------------------------- Nur für den Server

-- Wird vom Zahlungs-Webhook (Apple / Google / Stripe) mit dem service_role-Schlüssel aufgerufen.
-- Idempotent: dieselbe Transaktion wird nie doppelt gutgeschrieben.
create function public.credit_purchase(p_user uuid, p_sparks int, p_provider text, p_ref text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.spark_purchases (user_id, sparks, provider, provider_ref)
  values (p_user, p_sparks, p_provider, p_ref) on conflict (provider, provider_ref) do nothing;
  if not found then return false; end if;
  update public.profiles set paid_sparks = paid_sparks + p_sparks where id = p_user;
  return true;
end $$;

-- ---------------------------------------------------------------- Rechte

revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema onyx_private from public, anon, authenticated;
grant execute on function public.league(int), public.book() to anon, authenticated;
grant execute on function public.onboard(text, text, text), public.hype(uuid), public.boost(uuid, int),
  public.claim_drop(uuid), public.my_wallet() to authenticated;
grant execute on function public.credit_purchase(uuid, int, text, text) to service_role;

alter table public.profiles enable row level security;
alter table public.creators enable row level security;
alter table public.hypes enable row level security;
alter table public.stakes enable row level security;
alter table public.boosts enable row level security;
alter table public.earnings enable row level security;
alter table public.spark_purchases enable row level security;
alter table public.drop_claims enable row level security;

-- Schreibrechte komplett entziehen; nur einzelne Profilfelder darf der Besitzer selbst pflegen.
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant update (bio, platform, category, lang) on public.creators to authenticated;

create policy "eigenes profil" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "creator sind oeffentlich" on public.creators for select to anon, authenticated using (true);
create policy "eigenes creator-profil pflegen" on public.creators for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "eigene hypes" on public.hypes for select to authenticated using (user_id = (select auth.uid()));
create policy "eigene anteile" on public.stakes for select to authenticated using (user_id = (select auth.uid()));
create policy "spotlights sind oeffentlich" on public.boosts for select to anon, authenticated using (true);
create policy "eigene einnahmen" on public.earnings for select to authenticated using (user_id = (select auth.uid()));
create policy "eigene kaeufe" on public.spark_purchases for select to authenticated using (user_id = (select auth.uid()));
create policy "eigene drops" on public.drop_claims for select to authenticated using (user_id = (select auth.uid()));
