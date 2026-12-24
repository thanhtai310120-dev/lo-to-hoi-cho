-- TRÒ CHƠI TẾT: bàn chơi chung cho Tiến Lên, Xì Dzách, Bài Cào, Bầu cua, Ô ăn quan, Cờ cá ngựa.
-- Vào bàn, rời bàn, thêm máy chạy ở đây. Nước đi và luật chạy ở Edge Function "games", cũng khóa dòng bàn chơi như dưới đây.

create table public.game_tables (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  game text not null check (game in ('tienlen', 'xidach', 'baicao', 'baucua', 'oanquan', 'cangua')),
  name text not null check (char_length(name) between 1 and 40),
  host_id uuid not null references public.users (id) on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'closed')),
  settings jsonb not null default '{}',
  version bigint not null default 1,
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.table_seats (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.game_tables (id) on delete cascade,
  user_id uuid references public.users (id) on delete cascade,
  is_bot boolean not null default false,
  name text not null,
  seat_no int not null,
  chips int not null default 1000,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at timestamptz,
  kicked boolean not null default false,
  unique (table_id, user_id),
  check (is_bot = (user_id is null))
);
create index on public.table_seats (user_id);
create index on public.game_tables (host_id);
create table loto.table_state (table_id uuid primary key references public.game_tables (id) on delete cascade, state jsonb not null);
create table loto.table_views (
  table_id uuid not null references public.game_tables (id) on delete cascade,
  seat_key text not null,
  view jsonb not null,
  primary key (table_id, seat_key)
);
revoke all on loto.table_state, loto.table_views from public, anon, authenticated;

create function loto.game_max(g text) returns int language sql immutable set search_path = '' as $$
  select case g when 'tienlen' then 4 when 'xidach' then 7 when 'baicao' then 8 when 'baucua' then 10 when 'oanquan' then 2 when 'cangua' then 4 else 0 end
$$;
create function loto.table_member(p_table uuid) returns public.table_seats language plpgsql stable set search_path = '' as $$
declare m public.table_seats;
begin
  select * into m from public.table_seats where table_id = p_table and user_id = loto.uid();
  if m.kicked then raise exception 'KICKED'; end if;
  if m.id is null or m.left_at is not null then raise exception 'NOT_MEMBER'; end if;
  return m;
end $$;
create function loto.lock_table(p_table uuid) returns public.game_tables language plpgsql volatile set search_path = '' as $$
declare t public.game_tables;
begin
  select * into t from public.game_tables where id = p_table for update;
  if t.id is null then raise exception 'TABLE_NOT_FOUND'; end if;
  if t.status = 'closed' then raise exception 'TABLE_CLOSED'; end if;
  return t;
end $$;
create function loto.table_bump(p_table uuid) returns void language sql volatile set search_path = '' as $$
  update public.game_tables set version = version + 1, updated_at = clock_timestamp() where id = p_table
$$;
/* Ghế trống nhỏ nhất. */
create function loto.free_seat(p_table uuid) returns int language sql stable set search_path = '' as $$
  select min(n) from generate_series(0, 20) n where not exists (select 1 from public.table_seats s where s.table_id = p_table and s.left_at is null and s.seat_no = n)
$$;
/* Đang ở giữa ván: ghế rời bàn được máy chơi thay, ghế quay lại thì lấy lại quyền. */
create function loto.table_seat_bot(p_table uuid, p_seat uuid, p_bot boolean) returns void language sql volatile set search_path = '' as $$
  update loto.table_state x set state = jsonb_set(x.state, array['seats', (q.i - 1)::text, 'bot'], to_jsonb(p_bot))
    from (select i from loto.table_state y, jsonb_array_elements(y.state -> 'seats') with ordinality e(v, i)
           where y.table_id = p_table and e.v ->> 'id' = p_seat::text) q
   where x.table_id = p_table
$$;
create function loto.table_pass_host(p_table uuid, p_from uuid) returns void language plpgsql volatile set search_path = '' as $$
declare heir uuid;
begin
  select user_id into heir from public.table_seats where table_id = p_table and left_at is null and not is_bot and user_id <> p_from
   order by (last_seen_at > clock_timestamp() - interval '30 seconds') desc, joined_at limit 1;
  if heir is not null then update public.game_tables set host_id = heir where id = p_table; end if;
end $$;

create function loto.table_snapshot(p_table uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare t public.game_tables; m public.table_seats;
begin
  m := loto.table_member(p_table);
  select * into t from public.game_tables where id = p_table;
  return jsonb_build_object(
    'serverNow', extract(epoch from clock_timestamp()) * 1000,
    'table', jsonb_build_object('id', t.id, 'code', t.code, 'game', t.game, 'name', t.name, 'status', t.status, 'settings', t.settings,
       'version', t.version, 'dueAt', extract(epoch from t.due_at) * 1000, 'maxSeats', loto.game_max(t.game)),
    'me', jsonb_build_object('seatId', m.id, 'isHost', t.host_id = m.user_id),
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'bot', s.is_bot, 'chips', s.chips, 'seatNo', s.seat_no,
        'isHost', s.user_id is not distinct from t.host_id, 'online', s.is_bot or s.last_seen_at > clock_timestamp() - interval '30 seconds') order by s.seat_no), '[]')
      from public.table_seats s where s.table_id = p_table and s.left_at is null),
    'view', coalesce((select v.view from loto.table_views v where v.table_id = p_table and v.seat_key = m.id::text),
                     (select v.view from loto.table_views v where v.table_id = p_table and v.seat_key = 'public')));
end $$;

create function public.create_table(p_game text, p_name text, p_display_name text, p_settings jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := loto.uid(); t public.game_tables; v_code text; who text := loto.clean_text(p_display_name, 24, 'NAME_REQUIRED');
  words text[] := '{TET,PHAO,QUAT,DEN,BANH,MUT,LIXI,CHUC,PHUC,LOC,THO,XUAN,HOI,DINH,KEO,TAO,NEP,GIO,VUI,HEN}'; -- khác hẳn từ của phòng lô tô
begin
  if loto.game_max(p_game) = 0 then raise exception 'UNKNOWN_GAME'; end if;
  insert into public.users (id, display_name) values (me, who) on conflict (id) do update set display_name = excluded.display_name;
  if (select count(*) from public.game_tables where host_id = me and created_at > now() - interval '1 hour') >= 30 then raise exception 'TOO_MANY_ROOMS'; end if;
  delete from public.game_tables where id in (select id from public.game_tables where updated_at < now() - interval '30 days' limit 50);
  for i in 1..20 loop
    v_code := words[1 + floor(random() * cardinality(words))::int] || '-' || lpad(floor(random() * 10000)::int::text, 4, '0');
    exit when not exists (select 1 from public.rooms where room_code = v_code) and not exists (select 1 from public.game_tables g where g.code = v_code);
  end loop;
  insert into public.game_tables (code, game, name, host_id, settings)
  values (v_code, p_game, loto.clean_text(p_name, 40, 'ROOM_NAME_REQUIRED'), me, case when jsonb_typeof(p_settings) = 'object' then p_settings else '{}' end)
  on conflict do nothing returning * into t;
  if t.id is null then raise exception 'TRY_AGAIN'; end if;
  insert into public.table_seats (table_id, user_id, name, seat_no) values (t.id, me, who, 0);
  return loto.table_snapshot(t.id);
end $$;

create function public.join_table(p_code text, p_display_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := loto.uid(); t public.game_tables; s public.table_seats; who text := loto.clean_text(p_display_name, 24, 'NAME_REQUIRED'); base text; k int := 1;
  v_code text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
begin
  select * into t from public.game_tables where game_tables.code = regexp_replace(v_code, '^([A-Z]+)([0-9]{4})$', '\1-\2');
  if t.id is null then raise exception 'ROOM_NOT_FOUND'; end if;
  t := loto.lock_table(t.id);
  select * into s from public.table_seats where table_id = t.id and user_id = me;
  if s.kicked then raise exception 'KICKED'; end if;
  if (s.id is null or s.left_at is not null)
     and (select count(*) from public.table_seats where table_id = t.id and left_at is null) >= loto.game_max(t.game) then raise exception 'ROOM_FULL'; end if;
  base := who;
  while exists (select 1 from public.table_seats x where x.table_id = t.id and x.left_at is null and x.user_id is distinct from me and lower(x.name) = lower(who)) loop
    k := k + 1; who := left(base, 20) || ' ' || k;
  end loop;
  insert into public.users (id, display_name) values (me, base) on conflict (id) do update set display_name = excluded.display_name;
  if s.id is null then
    insert into public.table_seats (table_id, user_id, name, seat_no) values (t.id, me, who, loto.free_seat(t.id)) returning * into s;
  elsif s.left_at is not null then
    update public.table_seats set left_at = null, name = who, last_seen_at = clock_timestamp(), seat_no = loto.free_seat(t.id) where id = s.id returning * into s;
  end if;
  perform loto.table_seat_bot(t.id, s.id, false);
  perform loto.table_bump(t.id);
  return loto.table_snapshot(t.id);
end $$;

create function public.leave_table(p_table uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare t public.game_tables := loto.lock_table(p_table); m public.table_seats := loto.table_member(p_table);
begin
  update public.table_seats set left_at = clock_timestamp() where id = m.id;
  perform loto.table_seat_bot(p_table, m.id, true);
  if not exists (select 1 from public.table_seats where table_id = p_table and left_at is null and not is_bot) then
    update public.game_tables set status = 'closed', due_at = null where id = p_table;
  elsif t.host_id = m.user_id then
    perform loto.table_pass_host(p_table, m.user_id);
  end if;
  perform loto.table_bump(p_table);
end $$;

create function public.add_table_bot(p_table uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.game_tables := loto.lock_table(p_table); m public.table_seats := loto.table_member(p_table); bot_name text;
begin
  if t.host_id <> m.user_id then raise exception 'NOT_HOST'; end if;
  if (select count(*) from public.table_seats where table_id = p_table and left_at is null) >= loto.game_max(t.game) then raise exception 'ROOM_FULL'; end if;
  select x into bot_name from unnest('{Máy Tí,Máy Sửu,Máy Dần,Máy Mão,Máy Thìn,Máy Tỵ,Máy Ngọ,Máy Mùi,Máy Thân}'::text[]) with ordinality q(x, i)
   where not exists (select 1 from public.table_seats where table_id = p_table and left_at is null and name = x) order by i limit 1;
  insert into public.table_seats (table_id, is_bot, name, seat_no) values (p_table, true, coalesce(bot_name, 'Máy'), loto.free_seat(p_table));
  perform loto.table_bump(p_table);
  return loto.table_snapshot(p_table);
end $$;

create function public.kick_seat(p_table uuid, p_seat uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.game_tables := loto.lock_table(p_table); m public.table_seats := loto.table_member(p_table); x public.table_seats;
begin
  if t.host_id <> m.user_id then raise exception 'NOT_HOST'; end if;
  select * into x from public.table_seats where id = p_seat and table_id = p_table and left_at is null;
  if x.id is null or x.id = m.id then raise exception 'PLAYER_NOT_FOUND'; end if;
  if exists (select 1 from loto.table_state y, jsonb_array_elements(y.state -> 'seats') e(v)
              where y.table_id = p_table and not coalesce((y.state ->> 'over')::boolean, true) and e.v ->> 'id' = p_seat::text) then raise exception 'BAD_STATUS'; end if;
  update public.table_seats set left_at = clock_timestamp(), kicked = not x.is_bot where id = x.id;
  perform loto.table_bump(p_table);
  return loto.table_snapshot(p_table);
end $$;

create function public.update_table(p_table uuid, p_name text, p_settings jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.game_tables := loto.lock_table(p_table); m public.table_seats := loto.table_member(p_table);
begin
  if t.host_id <> m.user_id then raise exception 'NOT_HOST'; end if;
  update public.game_tables set name = loto.clean_text(p_name, 40, 'ROOM_NAME_REQUIRED'),
    settings = case when jsonb_typeof(p_settings) = 'object' then p_settings else settings end where id = p_table;
  perform loto.table_bump(p_table);
  return loto.table_snapshot(p_table);
end $$;

/* Nhịp tim: ghi nhận còn ở bàn, chuyển quyền chủ bàn nếu chủ bàn mất kết nối quá 45 giây, trả ảnh chụp. */
create function public.table_snapshot(p_table uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare m public.table_seats := loto.table_member(p_table); t public.game_tables;
begin
  if m.last_seen_at < clock_timestamp() - interval '5 seconds' then update public.table_seats set last_seen_at = clock_timestamp() where id = m.id; end if;
  select * into t from public.game_tables where id = p_table;
  if t.host_id <> m.user_id and t.status <> 'closed' and exists (select 1 from public.table_seats h where h.table_id = p_table and h.user_id = t.host_id
       and (h.left_at is not null or h.last_seen_at < clock_timestamp() - interval '45 seconds')) then
    perform loto.lock_table(p_table); perform loto.table_pass_host(p_table, t.host_id); perform loto.table_bump(p_table);
  end if;
  return loto.table_snapshot(p_table);
end $$;

create function loto.in_table(p_table uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.table_seats where table_id = p_table and user_id = auth.uid() and left_at is null)
$$;
alter table public.game_tables enable row level security;
alter table public.table_seats enable row level security;
create policy "người trong bàn" on public.game_tables for select to authenticated using (loto.in_table(id));
create policy "người trong bàn" on public.table_seats for select to authenticated using (loto.in_table(table_id));
revoke all on public.game_tables, public.table_seats from anon, authenticated;
grant select on public.game_tables, public.table_seats to authenticated;
revoke all on function loto.game_max(text), loto.table_member(uuid), loto.lock_table(uuid), loto.table_bump(uuid), loto.free_seat(uuid),
  loto.table_seat_bot(uuid, uuid, boolean), loto.table_pass_host(uuid, uuid), loto.table_snapshot(uuid) from public, anon, authenticated;
grant execute on function loto.in_table(uuid) to authenticated;
do $$ declare f regprocedure; begin
  foreach f in array array['public.create_table(text,text,text,jsonb)', 'public.join_table(text,text)', 'public.leave_table(uuid)', 'public.add_table_bot(uuid)',
    'public.kick_seat(uuid,uuid)', 'public.update_table(uuid,text,jsonb)', 'public.table_snapshot(uuid)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then alter publication supabase_realtime add table public.game_tables; end if;
end $$;
