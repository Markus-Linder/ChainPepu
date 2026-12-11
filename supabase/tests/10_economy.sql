\set ON_ERROR_STOP on
\set A '''00000000-0000-0000-0000-00000000000a'''
\set B '''00000000-0000-0000-0000-00000000000b'''
\set C '''00000000-0000-0000-0000-00000000000c'''
insert into auth.users values (:A), (:B), (:C);

create function pg_temp.fails(p_sql text, p_expect text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like '%' || p_expect || '%' then raise exception 'falscher Fehler: % (erwartet %)', sqlerrm, p_expect; end if;
    return;
  end;
  raise exception 'hätte fehlschlagen müssen: %', p_sql;
end $$;
create function pg_temp.eq(p_got numeric, p_want numeric, p_what text) returns void language plpgsql as $$
begin if p_got is distinct from p_want then raise exception '%: % statt %', p_what, p_got, p_want; end if; end $$;

set role authenticated;

-- A meldet sich als Fan an, B (Creator) und C (Fan) mit A's Code.
set request.jwt.claim.sub = :A; select onboard('alice', 'fan');
select invite_code as code from profiles \gset
set request.jwt.claim.sub = :B; select onboard('bob', 'creator', :'code');
set request.jwt.claim.sub = :C; select onboard('cleo', 'fan', lower(:'code'));
select pg_temp.fails($$select onboard('cleo2', 'fan')$$, 'already_onboarded');
select pg_temp.eq((select bonus_sparks from profiles), 150, 'Startbonus mit Einladung');
select pg_temp.eq((select count(*) from profiles), 1, 'RLS: nur eigenes Profil sichtbar');
select id as bob from creators where handle = 'bob' \gset

-- Clients dürfen Guthaben nicht direkt anfassen.
select pg_temp.fails($$update profiles set paid_sparks = 99999$$, 'permission denied');
select pg_temp.fails($$insert into earnings (user_id, source, cents) values (auth.uid(), 'scout', 999)$$, 'permission denied');
select pg_temp.fails($$select credit_purchase(auth.uid(), 99999, 'stripe', 'fake')$$, 'permission denied');
select pg_temp.fails($$update creators set followers = 5000000, verified = true$$, 'permission denied');

-- Gratis-Hypes erzeugen Anteile (Rookie = 3-fach).
select hype(:'bob');
set request.jwt.claim.sub = :A; select hype(:'bob');
select pg_temp.eq((select bonus_sparks from profiles), 50 + 50 + 25, 'Einlader-Bonus: 50 + 25');
select pg_temp.eq((select weight from stakes), 3, 'Rookie-Anteil');
-- Der Creator selbst bekommt für Eigen-Hypes keinen Anteil.
set request.jwt.claim.sub = :B; select hype(:'bob');
select pg_temp.eq((select count(*) from stakes), 0, 'kein Anteil am eigenen Profil');

-- C bucht mit reinem Bonus-Guthaben: keine Ausschüttung.
set request.jwt.claim.sub = :C;
select boost(:'bob', 1);
reset role; select pg_temp.eq((select count(*) from earnings), 0, 'Bonus-Sparks schütten nicht aus');

-- Kauf wird gutgeschrieben, aber nur einmal pro Transaktion.
set role service_role;
select pg_temp.eq(credit_purchase(:C, 600, 'stripe', 'pi_1')::int, 1, 'Kauf verbucht');
select pg_temp.eq(credit_purchase(:C, 600, 'stripe', 'pi_1')::int, 0, 'Doppelte Transaktion ignoriert');
set role authenticated;
select pg_temp.eq((select paid_sparks from profiles), 600, 'gekaufte Sparks');
select pg_temp.fails(format('select boost(%L, 24)', :'bob'), 'insufficient_sparks');

-- 60 Sparks: 90 Bonus sind übrig -> 0 gekaufte verbraucht. Nochmal: 30 Bonus + 30 gekauft.
select boost(:'bob', 1);
select boost(:'bob', 1);
select pg_temp.eq((select bonus_sparks from profiles), 0, 'Bonus zuerst verbraucht');
select pg_temp.eq((select paid_sparks from profiles), 570, '30 gekaufte Sparks verbraucht');
select pg_temp.eq((select sum(cents) from earnings), 3, 'RLS: C sieht nur eigenen Scout-Anteil (20 % von 30, halbiert)');
reset role;
select pg_temp.eq((select sum(cents) from earnings), 30, 'Split verteilt exakt 100 %');
select pg_temp.eq((select sum(cents) from earnings where user_id = :B and source = 'creator'), 15, 'Creator 50 %');
select pg_temp.eq((select sum(cents) from earnings where source = 'scout'), 6, 'Scouts 20 %');
select pg_temp.eq((select sum(cents) from earnings where user_id = :A and source = 'circle'), 3, 'Einlader 10 %');
select pg_temp.eq((select sum(cents) from earnings where source = 'platform'), 6, 'Plattform 20 %');

-- Gratis-Hypes sind begrenzt, danach kostet ein Hype 5 Sparks und erzeugt keinen Anteil.
set role authenticated;
select hype(:'bob'), hype(:'bob'), hype(:'bob'), hype(:'bob');
select pg_temp.eq((select weight from stakes), 15, '5 Gratis-Hypes = Gewicht 15');
select pg_temp.eq((hype(:'bob') ->> 'paid')::boolean::int, 1, '6. Hype ist bezahlt');
select pg_temp.eq((select weight from stakes), 15, 'bezahlter Hype erzeugt keinen Anteil');
select pg_temp.eq((select paid_sparks from profiles), 565, 'bezahlter Hype kostet 5');
select pg_temp.eq(((my_wallet() -> 'earnings' ->> 'scout')::numeric > 3)::int, 1, 'Wallet zeigt Scout-Einnahmen');

-- Eigenes Spotlight ist Werbung: der Creator-Anteil geht an die Plattform, nicht zurück an ihn.
set role service_role; select credit_purchase(:B, 1000, 'apple', 't1');
set role authenticated; set request.jwt.claim.sub = :B;
select boost(:'bob', 24);
reset role;
select pg_temp.eq((select sum(cents) from earnings where user_id = :B and source = 'creator'), 17.5, 'kein Eigenverdienst (15 + 2,5 aus bezahltem Hype)');

-- Drops: nur im Zeitfenster, einmal pro Nutzer, maximal 5.
select pg_temp.fails(format('select onyx_private.claim_drop(%L, %L, %L)', :A, :'bob', '2027-01-10 12:00+01'), 'drop_closed');
select onyx_private.claim_drop(:A, :'bob', '2027-01-10 18:05+01');
select pg_temp.fails(format('select onyx_private.claim_drop(%L, %L, %L)', :A, :'bob', '2027-01-10 18:06+01'), 'already_claimed');
insert into auth.users select gen_random_uuid() from generate_series(1, 5);
insert into profiles (id, handle, role, invite_code) select id, 'usr' || row_number() over (), 'fan', id::text from auth.users where id not in (:A, :B, :C);
select onyx_private.claim_drop(id, :'bob', '2027-01-10 18:07+01') from profiles where handle in ('usr1', 'usr2', 'usr3', 'usr4');
select pg_temp.fails(format('select onyx_private.claim_drop(%L, %L, %L)', (select id from profiles where handle = 'usr5'), :'bob', '2027-01-10 18:08+01'), 'drop_sold_out');

-- Anonyme Besucher sehen das Book, aber keine Profile.
set role anon; set request.jwt.claim.sub = '';
select pg_temp.eq((select count(*) from book() where hype_24h = 8 and boosted_until is not null), 1, 'Book zeigt Hypes und Spotlight');
select pg_temp.eq((select count(*) from profiles), 0, 'anon sieht keine Profile');
select pg_temp.fails(format('select hype(%L)', :'bob'), 'permission denied');
reset role;
\echo ALLE TESTS BESTANDEN
