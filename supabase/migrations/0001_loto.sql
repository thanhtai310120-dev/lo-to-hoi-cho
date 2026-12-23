-- LÔ TÔ – HỘI CHỢ VIỆT NAM: cơ sở dữ liệu cho chế độ online.
-- Nguyên tắc: trình duyệt chỉ được ĐỌC bảng (qua RLS) và gọi các hàm trong schema public.
-- Chia vé, bốc số và xác nhận thắng đều chạy trong Postgres, mỗi phòng khóa một dòng nên không có hai lượt gọi cùng lúc.

create schema if not exists loto;            -- hàm nội bộ, không lộ ra API
revoke all on schema loto from public;

------------------------------------------------------------------ BẢNG
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  created_at timestamptz not null default now()
);
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  name text not null check (char_length(name) between 1 and 40),
  host_id uuid not null references public.users (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'closed')),
  settings jsonb not null,
  version bigint not null default 1,         -- tăng mỗi khi có thay đổi; client nghe cột này qua Realtime
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.room_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid references public.users (id) on delete cascade,
  is_bot boolean not null default false,    -- người chơi do máy chủ điều khiển
  display_name text not null,
  card_count int not null check (card_count between 1 and 10),
  is_ready boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at timestamptz,
  kicked boolean not null default false,
  unique (room_id, user_id),
  check (is_bot = (user_id is null))
);
create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  round_no int not null,
  status text not null default 'waiting' check (status in ('waiting', 'ready', 'playing', 'paused', 'finished', 'cancelled')),
  settings jsonb not null,
  current_number smallint check (current_number between 1 and 60),
  called_numbers smallint[] not null default '{}' check (cardinality(called_numbers) <= 60),
  next_draw_at timestamptz,
  claim_until timestamptz,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  unique (room_id, round_no)
);
create table public.player_cards (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions (id) on delete cascade,
  player_id uuid not null references public.room_players (id) on delete cascade,
  card_no int not null,
  card_data jsonb not null,
  unique (session_id, player_id, card_no)
);
create table public.player_marks (
  id bigint generated always as identity primary key,
  card_id uuid not null references public.player_cards (id) on delete cascade,
  number smallint not null check (number between 1 and 60),
  marked_at timestamptz not null default now(),
  unique (card_id, number)
);
create table public.winners (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions (id) on delete cascade,
  player_id uuid not null references public.room_players (id) on delete cascade,
  card_id uuid not null references public.player_cards (id) on delete cascade,
  display_name text not null,
  win_type text not null,
  called_number smallint not null,
  call_index int not null,
  called_at timestamptz not null default clock_timestamp(),
  unique (session_id, card_id)
);
create index on public.room_players (user_id);
create index on public.player_cards (player_id);
create index on public.winners (player_id);
create index on public.winners (card_id);
create index on public.rooms (host_id);
create index on public.rooms (updated_at);

------------------------------------------------------------------ HÀM NỘI BỘ
create function loto.clamp_int(v jsonb, lo int, hi int, def int) returns int language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' then least(hi, greatest(lo, round(v::text::numeric)))::int else def end
$$;
create function loto.one_of(v jsonb, allowed text[], def text) returns text language sql immutable set search_path = '' as $$
  select case when (v #>> '{}') = any (allowed) then v #>> '{}' else def end
$$;

/* Chỉ giữ các khóa đã biết và ép về khoảng cho phép. */
create function loto.clean_settings(s jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(s) is distinct from 'object' then s := '{}'; end if;
  return jsonb_build_object(
    'maxPlayers', loto.clamp_int(s -> 'maxPlayers', 2, 50, 50),
    'cardsPerPlayer', loto.clamp_int(s -> 'cardsPerPlayer', 1, 10, 10),
    'allowChoose', coalesce((s -> 'allowChoose') = 'true', false),
    'winRule', loto.one_of(s -> 'winRule', '{one_row,two_rows,three_rows,custom}', 'one_row'),
    'customRows', loto.clamp_int(s -> 'customRows', 1, 11, 4),
    'drawSpeed', loto.one_of(s -> 'drawSpeed', '{slow,normal,fast}', 'normal'),
    'restSeconds', loto.clamp_int(s -> 'restSeconds', 1, 20, 3),
    'mcMode', loto.one_of(s -> 'mcMode', '{ai,host}', 'ai'),
    'persona', loto.one_of(s -> 'persona', '{coba,maikim,utron}', 'coba'),
    'sound', coalesce((s -> 'sound') <> 'false', true),
    'markMode', loto.one_of(s -> 'markMode', '{auto,manual}', 'manual'),
    'afterWin', loto.one_of(s -> 'afterWin', '{stop,continue}', 'stop'));
end $$;

create function loto.clean_text(t text, max_len int, err text) returns text language plpgsql immutable set search_path = '' as $$
begin
  t := btrim(regexp_replace(coalesce(t, ''), '[[:cntrl:][:space:]]+', ' ', 'g'));
  if t = '' then raise exception '%', err; end if;
  return btrim(left(t, max_len));
end $$;

/* Vé đủ 60 số kiểu vé giấy: 12 hàng, 6 cột theo chục, mỗi hàng 5 số và 1 ô trống (null), mỗi cột 2 ô trống.
   Xáo bằng gen_random_uuid() (nguồn ngẫu nhiên mật mã), không dùng random(). */
create function loto.new_grid() returns jsonb language sql volatile set search_path = '' as $$
  with blank as (select g.r, (row_number() over (order by gen_random_uuid()) - 1) / 2 as c from generate_series(1, 12) g(r)),
  slots as (select k.c, g.r, row_number() over (partition by k.c order by g.r) as i
              from generate_series(0, 5) k(c) cross join generate_series(1, 12) g(r)
             where not exists (select 1 from blank b where b.r = g.r and b.c = k.c)),
  nums as (select k.c, x.n, row_number() over (partition by k.c order by gen_random_uuid()) as i
             from generate_series(0, 5) k(c) cross join lateral generate_series(k.c * 10 + 1, k.c * 10 + 10) x(n)),
  cells as (select g.r, k.c, n.n from generate_series(1, 12) g(r) cross join generate_series(0, 5) k(c)
              left join slots s on s.r = g.r and s.c = k.c left join nums n on n.c = k.c and n.i = s.i)
  select jsonb_agg(line order by r) from (select r, jsonb_agg(to_jsonb(n) order by c) as line from cells group by r) z
$$;

/* Đủ bao nhiêu hàng thì thắng. */
create function loto.rows_needed(s jsonb) returns int language sql immutable set search_path = '' as $$
  select case s ->> 'winRule' when 'one_row' then 1 when 'two_rows' then 2 when 'three_rows' then 3 else (s ->> 'customRows')::int end
$$;
/* Vé có thắng với tập số `hits` không. */
create function loto.is_win(grid jsonb, hits smallint[], s jsonb) returns boolean language sql immutable set search_path = '' as $$
  select count(*) filter (where (select bool_and((c #>> '{}')::smallint = any (hits)) from jsonb_array_elements(r) c where jsonb_typeof(c) = 'number')) >= loto.rows_needed(s)
    from jsonb_array_elements(grid) r
$$;
create function loto.win_index(grid jsonb, called smallint[], s jsonb) returns int language sql immutable set search_path = '' as $$
  select min(k) from generate_series(1, cardinality(called)) k where loto.is_win(grid, called[1:k], s)
$$;

create function loto.uid() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  return auth.uid();
end $$;
create function loto.member(p_room uuid) returns public.room_players language plpgsql stable set search_path = '' as $$
declare m public.room_players;
begin
  select * into m from public.room_players where room_id = p_room and user_id = loto.uid();
  if m.kicked then raise exception 'KICKED'; end if;
  if m.id is null or m.left_at is not null then raise exception 'NOT_MEMBER'; end if;
  return m;
end $$;
create function loto.lock_room(p_room uuid) returns public.rooms language plpgsql volatile set search_path = '' as $$
declare r public.rooms;
begin
  select * into r from public.rooms where id = p_room for update;
  if r.id is null then raise exception 'ROOM_NOT_FOUND'; end if;
  return r;
end $$;
create function loto.lock_as_host(p_room uuid) returns public.rooms language plpgsql volatile set search_path = '' as $$
declare r public.rooms; m public.room_players;
begin
  r := loto.lock_room(p_room); m := loto.member(p_room);
  if r.status <> 'open' then raise exception 'ROOM_CLOSED'; end if;
  if r.host_id <> m.user_id then raise exception 'NOT_HOST'; end if;
  return r;
end $$;
create function loto.session(p_room uuid) returns public.game_sessions language sql stable set search_path = '' as $$
  select * from public.game_sessions where room_id = p_room order by round_no desc limit 1
$$;
create function loto.bump(p_room uuid) returns void language sql volatile set search_path = '' as $$
  update public.rooms set version = version + 1, updated_at = clock_timestamp() where id = p_room
$$;
/* Chia vé. Trong một ván không có hai vé nào trùng dù chỉ một hàng, nên không có cặp vé nào luôn thắng cùng nhau. */
create function loto.deal(p_session uuid, p_player public.room_players) returns void language plpgsql volatile set search_path = '' as $$
declare g jsonb;
begin
  delete from public.player_cards where session_id = p_session and player_id = p_player.id;
  for i in 1..p_player.card_count loop
    loop
      g := loto.new_grid();
      exit when not exists (select 1 from public.player_cards c cross join lateral jsonb_array_elements(c.card_data) a
                              join jsonb_array_elements(g) b on a.value = b.value where c.session_id = p_session);
    end loop;
    insert into public.player_cards (session_id, player_id, card_no, card_data) values (p_session, p_player.id, i, g);
  end loop;
end $$;
/* WAITING <-> READY: sẵn sàng khi có từ 2 người và mọi người trừ chủ phòng đã bấm sẵn sàng. */
create function loto.refresh_ready(p_room uuid) returns void language sql volatile set search_path = '' as $$
  update public.game_sessions g set status = case when (
      select count(*) >= 2 and bool_and(p.is_ready or p.is_bot or p.user_id = r.host_id)
        from public.room_players p join public.rooms r on r.id = p.room_id where p.room_id = p_room and p.left_at is null
    ) then 'ready' else 'waiting' end
  where g.room_id = p_room and g.status in ('waiting', 'ready')
$$;
/* Chủ phòng rời đi: trao quyền cho người vào sớm nhất còn đang kết nối. */
create function loto.pass_host(p_room uuid, p_from uuid) returns void language plpgsql volatile set search_path = '' as $$
declare heir uuid;
begin
  select user_id into heir from public.room_players
   where room_id = p_room and left_at is null and not is_bot and user_id <> p_from
   order by (last_seen_at > clock_timestamp() - interval '30 seconds') desc, joined_at limit 1;
  if heir is not null then update public.rooms set host_id = heir where id = p_room; end if;
end $$;
create function loto.draw_gap(s jsonb) returns interval language sql immutable set search_path = '' as $$
  select make_interval(secs => case s ->> 'drawSpeed' when 'slow' then 9 when 'fast' then 3.5 else 6.5 end + (s ->> 'restSeconds')::int)
$$;
/* Vé chưa thắng của những người còn trong phòng. */
create function loto.open_cards(p_session uuid) returns setof public.player_cards language sql stable set search_path = '' as $$
  select c.* from public.player_cards c join public.room_players p on p.id = c.player_id
   where c.session_id = p_session and p.left_at is null
     and not exists (select 1 from public.winners w where w.card_id = c.id)
$$;
create function loto.finish(p_session uuid) returns void language sql volatile set search_path = '' as $$
  update public.game_sessions set status = 'finished', ended_at = clock_timestamp(), next_draw_at = null, claim_until = null where id = p_session
$$;

/* Bốc một số. Chỉ được gọi khi đang giữ khóa phòng. */
create function loto.do_draw(g public.game_sessions) returns void language plpgsql volatile set search_path = '' as $$
declare n smallint; called smallint[]; won int := 0;
begin
  if g.status <> 'playing' then raise exception 'BAD_STATUS'; end if;
  if g.claim_until is not null then raise exception 'CLAIM_OPEN'; end if;
  select x into n from generate_series(1, 60) x where not (x::smallint = any (g.called_numbers)) order by gen_random_uuid() limit 1;
  if n is null then raise exception 'NO_NUMBERS_LEFT'; end if;
  called := g.called_numbers || n;
  update public.game_sessions set current_number = n, called_numbers = called,
         next_draw_at = case when settings ->> 'mcMode' = 'ai' then clock_timestamp() + loto.draw_gap(settings) end where id = g.id;
  -- Ván máy đánh dấu: xét mọi vé. Ván tự đánh dấu: chỉ xét vé của máy, người chơi phải tự báo.
  insert into public.winners (session_id, player_id, card_id, display_name, win_type, called_number, call_index)
  select g.id, c.player_id, c.id, p.display_name, g.settings ->> 'winRule', n, cardinality(called)
    from loto.open_cards(g.id) c join public.room_players p on p.id = c.player_id
   where (p.is_bot or g.settings ->> 'markMode' = 'auto') and loto.is_win(c.card_data, called, g.settings);
  get diagnostics won = row_count;
  if not exists (select 1 from loto.open_cards(g.id)) then
    perform loto.finish(g.id);
  elsif g.settings ->> 'markMode' = 'auto' then
    if (won > 0 and g.settings ->> 'afterWin' = 'stop') or cardinality(called) = 60 then perform loto.finish(g.id); end if;
  elsif cardinality(called) = 60 then
    update public.game_sessions set claim_until = clock_timestamp() + interval '60 seconds', next_draw_at = null where id = g.id;
  elsif won > 0 and g.settings ->> 'afterWin' = 'stop' then
    -- Máy báo thắng ngay lúc bốc số: thời gian quay lồng và hô số, cộng 5 giây để dò và cùng báo.
    update public.game_sessions set claim_until = clock_timestamp()
      + make_interval(secs => 5 + case g.settings ->> 'drawSpeed' when 'slow' then 9 when 'fast' then 3.5 else 7 end) where id = g.id;
  end if;
  perform loto.bump(g.room_id);
end $$;

create function loto.new_session(r public.rooms) returns void language plpgsql volatile set search_path = '' as $$
declare sid uuid; p public.room_players;
begin
  insert into public.game_sessions (room_id, round_no, settings)
  select r.id, coalesce(max(round_no), 0) + 1, r.settings from public.game_sessions where room_id = r.id returning id into sid;
  update public.room_players set is_ready = is_bot where room_id = r.id;
  for p in select * from public.room_players where room_id = r.id and left_at is null loop perform loto.deal(sid, p); end loop;
end $$;

/* Số vé được cầm: theo luật phòng và không để cả ván vượt quá 50 vé. */
create function loto.card_limit(p_room uuid, p_user uuid, s jsonb, want int) returns int language plpgsql stable set search_path = '' as $$
declare cap int := (s ->> 'cardsPerPlayer')::int; room_left int; choose boolean := (s ->> 'allowChoose')::boolean;
begin
  select 50 - coalesce(sum(card_count), 0) into room_left from public.room_players where room_id = p_room and left_at is null and user_id is distinct from p_user;
  if choose then cap := least(cap, greatest(1, coalesce(want, cap)), greatest(room_left, 1)); end if;
  if cap > room_left then raise exception 'NO_CARDS_LEFT'; end if;
  return cap;
end $$;

/* Ảnh chụp toàn bộ trạng thái mà MỘT người chơi được phép thấy. Không bao giờ gửi vé của người khác, trừ vé thắng. */
create function loto.snapshot(p_room uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare r public.rooms; m public.room_players; g public.game_sessions;
begin
  m := loto.member(p_room);
  select * into r from public.rooms where id = p_room;
  g := loto.session(p_room);
  return jsonb_build_object(
    'serverNow', extract(epoch from clock_timestamp()) * 1000,
    'room', jsonb_build_object('id', r.id, 'code', r.room_code, 'name', r.name, 'status', r.status, 'settings', r.settings, 'version', r.version),
    'me', jsonb_build_object('playerId', m.id, 'isHost', r.host_id = m.user_id),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'ready', p.is_ready, 'bot', p.is_bot, 'cardCount', p.card_count,
        'isHost', p.user_id is not distinct from r.host_id, 'online', p.is_bot or p.last_seen_at > clock_timestamp() - interval '30 seconds',
        -- Vé của máy ai cũng xem được; vé của người khác thì không bao giờ gửi đi.
        'cards', case when p.is_bot then (select jsonb_agg(jsonb_build_object('id', c.id, 'no', c.card_no, 'grid', c.card_data)) from public.player_cards c where c.session_id = g.id and c.player_id = p.id) end,
        'playing', exists (select 1 from public.player_cards c where c.session_id = g.id and c.player_id = p.id)) order by p.joined_at), '[]')
      from public.room_players p where p.room_id = r.id and p.left_at is null),
    'session', jsonb_build_object('id', g.id, 'round', g.round_no, 'status', g.status, 'settings', g.settings, 'called', to_jsonb(g.called_numbers),
      'nextDrawAt', extract(epoch from g.next_draw_at) * 1000, 'claimUntil', extract(epoch from g.claim_until) * 1000,
      'startedAt', extract(epoch from g.started_at) * 1000, 'endedAt', extract(epoch from g.ended_at) * 1000),
    'cards', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'no', c.card_no, 'grid', c.card_data,
        'marks', (select coalesce(jsonb_agg(k.number order by k.id), '[]') from public.player_marks k where k.card_id = c.id)) order by c.card_no), '[]')
      from public.player_cards c where c.session_id = g.id and c.player_id = m.id),
    'winners', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'playerId', w.player_id, 'name', w.display_name, 'cardId', w.card_id, 'grid', c.card_data,
        'winType', w.win_type, 'number', w.called_number, 'index', w.call_index, 'at', extract(epoch from w.called_at) * 1000) order by w.call_index, w.called_at), '[]')
      from public.winners w join public.player_cards c on c.id = w.card_id where w.session_id = g.id));
end $$;

------------------------------------------------------------------ HÀM API (trình duyệt gọi qua supabase.rpc)
create function public.create_room(p_name text, p_display_name text, p_settings jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := loto.uid(); r public.rooms; code text; who text := loto.clean_text(p_display_name, 24, 'NAME_REQUIRED');
  words text[] := '{SEN,MAI,DAO,LAN,CUC,TRUC,TRE,DUA,CAM,XOAI,MIT,OI,BUOI,NON,DIEU,TRONG,KEN,SAO,TRANG,LUA,COM,CHE,HOA,CHIM}';
begin
  insert into public.users (id, display_name) values (me, who) on conflict (id) do update set display_name = excluded.display_name;
  if (select count(*) from public.rooms where host_id = me and created_at > now() - interval '1 hour') >= 20 then raise exception 'TOO_MANY_ROOMS'; end if;
  delete from public.rooms where id in (select id from public.rooms where updated_at < now() - interval '30 days' limit 50);
  for i in 1..20 loop
    code := words[1 + floor(random() * cardinality(words))::int] || '-' || lpad(floor(random() * 10000)::int::text, 4, '0');
    insert into public.rooms (room_code, name, host_id, settings)
    values (code, loto.clean_text(p_name, 40, 'ROOM_NAME_REQUIRED'), me, loto.clean_settings(p_settings)) on conflict (room_code) do nothing returning * into r;
    exit when r.id is not null;
  end loop;
  if r.id is null then raise exception 'TRY_AGAIN'; end if;
  insert into public.room_players (room_id, user_id, display_name, card_count) values (r.id, me, who, (r.settings ->> 'cardsPerPlayer')::int);
  perform loto.new_session(r);
  return loto.snapshot(r.id);
end $$;

create function public.join_room(p_code text, p_display_name text, p_cards int default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := loto.uid(); r public.rooms; g public.game_sessions; p public.room_players; was boolean;
  who text := loto.clean_text(p_display_name, 24, 'NAME_REQUIRED'); base text; k int := 1;
  code text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
begin
  select * into r from public.rooms where room_code = regexp_replace(code, '^([A-Z]+)([0-9]{4})$', '\1-\2');
  if r.id is null then raise exception 'ROOM_NOT_FOUND'; end if;
  r := loto.lock_room(r.id);
  select * into p from public.room_players where room_id = r.id and user_id = me;
  if p.kicked then raise exception 'KICKED'; end if;
  if r.status <> 'open' then raise exception 'ROOM_CLOSED'; end if;
  was := p.id is not null and p.left_at is null;
  if not was and (select count(*) from public.room_players where room_id = r.id and left_at is null) >= (r.settings ->> 'maxPlayers')::int then raise exception 'ROOM_FULL'; end if;
  base := who;
  while exists (select 1 from public.room_players x where x.room_id = r.id and x.left_at is null and x.user_id is distinct from me and lower(x.display_name) = lower(who)) loop
    k := k + 1; who := left(base, 20) || ' ' || k;
  end loop;
  insert into public.users (id, display_name) values (me, base) on conflict (id) do update set display_name = excluded.display_name;
  g := loto.session(r.id);
  if p.id is null then
    insert into public.room_players (room_id, user_id, display_name, card_count) values (r.id, me, who, loto.card_limit(r.id, me, r.settings, p_cards)) returning * into p;
  else
    update public.room_players set display_name = who, left_at = null, last_seen_at = clock_timestamp(),
      card_count = case when g.status in ('waiting', 'ready') then loto.card_limit(r.id, me, r.settings, p_cards) else card_count end where id = p.id returning * into p;
  end if;
  -- Vào giữa ván thì xem ván đang chơi, ván sau mới được chia vé.
  if g.status in ('waiting', 'ready') and (select count(*) from public.player_cards where session_id = g.id and player_id = p.id) <> p.card_count then perform loto.deal(g.id, p); end if;
  perform loto.refresh_ready(r.id); perform loto.bump(r.id);
  return loto.snapshot(r.id);
end $$;

create function public.leave_room(p_room uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms; m public.room_players; g public.game_sessions;
begin
  r := loto.lock_room(p_room); m := loto.member(p_room);
  update public.room_players set left_at = clock_timestamp(), is_ready = false where id = m.id;
  if not exists (select 1 from public.room_players where room_id = p_room and left_at is null and not is_bot) then
    update public.rooms set status = 'closed' where id = p_room;
    update public.game_sessions set status = 'cancelled', ended_at = clock_timestamp(), next_draw_at = null, claim_until = null
     where room_id = p_room and status not in ('finished', 'cancelled');
  else
    if r.host_id = m.user_id then perform loto.pass_host(p_room, m.user_id); end if;
    g := loto.session(p_room);
    -- Mọi người có vé đều đã rời ván đang chơi: hủy ván để người xem mở ván mới.
    if g.status in ('playing', 'paused') and not exists (select 1 from public.player_cards c join public.room_players p on p.id = c.player_id where c.session_id = g.id and p.left_at is null and not p.is_bot) then
      update public.game_sessions set status = case when exists (select 1 from public.winners where session_id = g.id) then 'finished' else 'cancelled' end,
        ended_at = clock_timestamp(), next_draw_at = null, claim_until = null where id = g.id;
    end if;
    perform loto.refresh_ready(p_room);
  end if;
  perform loto.bump(p_room);
end $$;

create function public.kick_player(p_room uuid, p_player uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms := loto.lock_as_host(p_room); t public.room_players;
begin
  if (loto.session(p_room)).status not in ('waiting', 'ready') then raise exception 'BAD_STATUS'; end if;
  select * into t from public.room_players where id = p_player and room_id = p_room and left_at is null;
  if t.id is null or t.user_id is not distinct from r.host_id then raise exception 'PLAYER_NOT_FOUND'; end if;
  update public.room_players set kicked = true, left_at = clock_timestamp() where id = t.id;
  delete from public.player_cards where player_id = t.id and session_id = (loto.session(p_room)).id;
  perform loto.refresh_ready(p_room); perform loto.bump(p_room);
  return loto.snapshot(p_room);
end $$;

create function public.add_bot(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms := loto.lock_as_host(p_room); g public.game_sessions := loto.session(p_room); b public.room_players; bot_name text;
begin
  if g.status not in ('waiting', 'ready') then raise exception 'BAD_STATUS'; end if;
  if (select count(*) from public.room_players where room_id = p_room and left_at is null) >= (r.settings ->> 'maxPlayers')::int then raise exception 'ROOM_FULL'; end if;
  if (select sum(card_count) from public.room_players where room_id = p_room and left_at is null) >= 50 then raise exception 'NO_CARDS_LEFT'; end if;
  select x into bot_name from unnest('{Máy Tí,Máy Sửu,Máy Dần,Máy Mão,Máy Thìn,Máy Tỵ,Máy Ngọ,Máy Mùi,Máy Thân}'::text[]) with ordinality q(x, i)
   where not exists (select 1 from public.room_players where room_id = p_room and left_at is null and display_name = x) order by i limit 1;
  insert into public.room_players (room_id, is_bot, display_name, card_count, is_ready) values (p_room, true, coalesce(bot_name, 'Máy'), 1, true) returning * into b;
  perform loto.deal(g.id, b); perform loto.refresh_ready(p_room); perform loto.bump(p_room);
  return loto.snapshot(p_room);
end $$;

create function public.set_ready(p_room uuid, p_ready boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare m public.room_players;
begin
  perform loto.lock_room(p_room); m := loto.member(p_room);
  if (loto.session(p_room)).status not in ('waiting', 'ready') then raise exception 'BAD_STATUS'; end if;
  update public.room_players set is_ready = coalesce(p_ready, false) where id = m.id;
  perform loto.refresh_ready(p_room); perform loto.bump(p_room);
  return loto.snapshot(p_room);
end $$;

/* Đổi bộ vé, hoặc đổi số lượng vé nếu luật phòng cho phép. Chỉ trước khi bắt đầu. */
create function public.reroll_cards(p_room uuid, p_cards int default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms := loto.lock_room(p_room); m public.room_players := loto.member(p_room); g public.game_sessions := loto.session(p_room);
begin
  if g.status not in ('waiting', 'ready') then raise exception 'BAD_STATUS'; end if;
  update public.room_players set card_count = loto.card_limit(p_room, m.user_id, r.settings, coalesce(p_cards, card_count)) where id = m.id returning * into m;
  perform loto.deal(g.id, m); perform loto.bump(p_room);
  return loto.snapshot(p_room);
end $$;

create function public.update_room(p_room uuid, p_name text, p_settings jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms := loto.lock_as_host(p_room); g public.game_sessions := loto.session(p_room); s jsonb := loto.clean_settings(p_settings); p public.room_players; n int;
begin
  if g.status not in ('waiting', 'ready') then raise exception 'BAD_STATUS'; end if;
  select count(*) into n from public.room_players where room_id = p_room and left_at is null;
  s := jsonb_set(s, '{maxPlayers}', to_jsonb(greatest(n, (s ->> 'maxPlayers')::int)));
  update public.rooms set name = loto.clean_text(p_name, 40, 'ROOM_NAME_REQUIRED'), settings = s where id = p_room;
  update public.game_sessions set settings = s where id = g.id;
  if s -> 'cardsPerPlayer' <> r.settings -> 'cardsPerPlayer' or s -> 'allowChoose' <> r.settings -> 'allowChoose' then
    for p in update public.room_players set card_count = case when (s ->> 'allowChoose')::boolean then least(card_count, (s ->> 'cardsPerPlayer')::int) else (s ->> 'cardsPerPlayer')::int end
              where room_id = p_room and left_at is null and not is_bot returning * loop
      if p.card_count <> (select count(*) from public.player_cards where session_id = g.id and player_id = p.id) then perform loto.deal(g.id, p); end if;
    end loop;
    if (select sum(card_count) from public.room_players where room_id = p_room and left_at is null) > 50 then raise exception 'TOO_MANY_CARDS'; end if;
  end if;
  perform loto.bump(p_room);
  return loto.snapshot(p_room);
end $$;

create function public.start_game(p_room uuid, p_force boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms := loto.lock_as_host(p_room); g public.game_sessions := loto.session(p_room);
begin
  if g.status not in ('waiting', 'ready') then raise exception 'BAD_STATUS'; end if;
  if (select count(*) from public.room_players where room_id = p_room and left_at is null) < 2 then raise exception 'NEED_TWO_PLAYERS'; end if;
  if g.status = 'waiting' and not coalesce(p_force, false) then raise exception 'NOT_READY'; end if;
  update public.game_sessions set status = 'playing', started_at = clock_timestamp(),
         next_draw_at = case when settings ->> 'mcMode' = 'ai' then clock_timestamp() + interval '9 seconds' end where id = g.id;
  perform loto.bump(p_room);
  return loto.snapshot(p_room);
end $$;

/* p_after: số lượt đã gọi mà người bấm đang thấy. Hai lần bấm trùng nhau thì chỉ lần đầu có hiệu lực. */
create function public.draw_next(p_room uuid, p_after int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms := loto.lock_as_host(p_room); g public.game_sessions := loto.session(p_room);
begin
  if g.status <> 'playing' then raise exception 'BAD_STATUS'; end if;
  if g.settings ->> 'mcMode' <> 'host' then raise exception 'AUTO_DRAW'; end if;
  if p_after is distinct from cardinality(g.called_numbers) then raise exception 'ALREADY_DRAWN'; end if;
  perform loto.do_draw(g);
  return loto.snapshot(p_room);
end $$;

/*
 * Nhịp tim của phòng, ai trong phòng cũng gọi được. Máy chủ tự quyết định đã tới giờ làm gì hay chưa:
 * gọi số tự động, đóng khoảng chờ báo thắng, trao quyền khi chủ phòng mất kết nối quá 45 giây.
 * Nhờ vậy ván vẫn chạy khi máy của chủ phòng tắt, và gọi sớm hay gọi dồn cũng không làm ra thêm số.
 */
create function public.tick(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare m public.room_players := loto.member(p_room); g public.game_sessions := loto.session(p_room); r public.rooms; t timestamptz := clock_timestamp(); stale boolean;
begin
  if m.last_seen_at < t - interval '5 seconds' then update public.room_players set last_seen_at = t where id = m.id; end if;
  select h.left_at is not null or h.last_seen_at < t - interval '45 seconds' into stale
    from public.rooms x join public.room_players h on h.room_id = x.id and h.user_id = x.host_id where x.id = p_room and x.host_id <> m.user_id;
  if coalesce(stale, false) or (g.status = 'playing' and (g.claim_until <= t or (g.claim_until is null and g.next_draw_at <= t))) or (g.status = 'paused' and g.claim_until <= t) then
    r := loto.lock_room(p_room); g := loto.session(p_room); t := clock_timestamp();
    if coalesce(stale, false) and r.host_id <> m.user_id
       and exists (select 1 from public.room_players h where h.room_id = p_room and h.user_id = r.host_id and (h.left_at is not null or h.last_seen_at < t - interval '45 seconds')) then
      perform loto.pass_host(p_room, r.host_id); perform loto.refresh_ready(p_room); perform loto.bump(p_room);
    end if;
    if g.status in ('playing', 'paused') and g.claim_until <= t then
      perform loto.finish(g.id); perform loto.bump(p_room);
    elsif g.status = 'playing' and g.claim_until is null and g.next_draw_at <= t then
      perform loto.do_draw(g);
    end if;
  end if;
  return loto.snapshot(p_room);
end $$;

create function public.pause_game(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms := loto.lock_as_host(p_room); g public.game_sessions := loto.session(p_room);
begin
  if g.status <> 'playing' then raise exception 'BAD_STATUS'; end if;
  update public.game_sessions set status = 'paused', next_draw_at = null where id = g.id;
  perform loto.bump(p_room); return loto.snapshot(p_room);
end $$;
create function public.resume_game(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms := loto.lock_as_host(p_room); g public.game_sessions := loto.session(p_room);
begin
  if g.status <> 'paused' then raise exception 'BAD_STATUS'; end if;
  update public.game_sessions set status = 'playing', next_draw_at = case when settings ->> 'mcMode' = 'ai' then clock_timestamp() + interval '4 seconds' end where id = g.id;
  perform loto.bump(p_room); return loto.snapshot(p_room);
end $$;
create function public.end_game(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms := loto.lock_as_host(p_room); g public.game_sessions := loto.session(p_room);
begin
  if g.status not in ('playing', 'paused') then raise exception 'BAD_STATUS'; end if;
  perform loto.finish(g.id);
  if not exists (select 1 from public.winners where session_id = g.id) then update public.game_sessions set status = 'cancelled' where id = g.id; end if;
  perform loto.bump(p_room); return loto.snapshot(p_room);
end $$;
create function public.new_round(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.rooms := loto.lock_as_host(p_room);
begin
  if (loto.session(p_room)).status not in ('finished', 'cancelled') then raise exception 'BAD_STATUS'; end if;
  perform loto.new_session(r); perform loto.bump(p_room);
  return loto.snapshot(p_room);
end $$;

create function public.set_mark(p_card uuid, p_number int, p_on boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c public.player_cards; g public.game_sessions;
begin
  select pc.* into c from public.player_cards pc join public.room_players p on p.id = pc.player_id
   where pc.id = p_card and p.user_id = loto.uid() and p.left_at is null;
  if c.id is null then raise exception 'CARD_NOT_FOUND'; end if;
  select * into g from public.game_sessions where id = c.session_id;
  if g.status not in ('playing', 'paused') then raise exception 'BAD_STATUS'; end if;
  if g.settings ->> 'markMode' <> 'manual' then raise exception 'AUTO_MARK'; end if;
  if not jsonb_path_exists(c.card_data, '$[*][*] ? (@ == $n)', jsonb_build_object('n', p_number)) then raise exception 'NOT_ON_CARD'; end if;
  if not (p_number = any (g.called_numbers)) then raise exception 'NOT_CALLED'; end if;
  if p_on then insert into public.player_marks (card_id, number) values (p_card, p_number) on conflict do nothing;
  else delete from public.player_marks where card_id = p_card and number = p_number; end if;
end $$;

/* BÁO LÔ TÔ: máy chủ đối chiếu số đã đánh dấu với số đã gọi rồi mới công nhận. */
create function public.claim_loto(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare m public.room_players; g public.game_sessions; won int;
begin
  perform loto.lock_room(p_room); m := loto.member(p_room); g := loto.session(p_room);
  if g.status not in ('playing', 'paused') then raise exception 'BAD_STATUS'; end if;
  if g.settings ->> 'markMode' <> 'manual' then raise exception 'AUTO_MARK'; end if;
  insert into public.winners (session_id, player_id, card_id, display_name, win_type, called_number, call_index)
  select g.id, m.id, c.id, m.display_name, g.settings ->> 'winRule', g.called_numbers[k], k
    from loto.open_cards(g.id) c cross join lateral (select loto.win_index(c.card_data, g.called_numbers, g.settings) k) w
   where c.player_id = m.id
     and loto.is_win(c.card_data, array(select number from public.player_marks where card_id = c.id and number = any (g.called_numbers)), g.settings);
  get diagnostics won = row_count;
  if won = 0 then
    if exists (select 1 from loto.open_cards(g.id) c where c.player_id = m.id and loto.is_win(c.card_data, g.called_numbers, g.settings)) then raise exception 'NOT_MARKED'; end if;
    raise exception 'NOT_YET';
  end if;
  if not exists (select 1 from loto.open_cards(g.id)) then perform loto.finish(g.id);
  elsif g.settings ->> 'afterWin' = 'stop' then
    -- Còn ai chưa thắng thì chờ 5 giây cho người khác cùng báo; trong lúc đó không gọi thêm số.
    if exists (select 1 from loto.open_cards(g.id) c join public.room_players p on p.id = c.player_id
                where not p.is_bot and not exists (select 1 from public.winners w where w.session_id = g.id and w.player_id = c.player_id))
    then update public.game_sessions set claim_until = coalesce(claim_until, clock_timestamp() + interval '5 seconds') where id = g.id;
    else perform loto.finish(g.id); end if;
  end if;
  perform loto.bump(p_room);
  return loto.snapshot(p_room);
end $$;

create function public.get_room_state(p_room uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select loto.snapshot(p_room) $$;

create function public.room_history(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform loto.member(p_room);
  return (select coalesce(jsonb_agg(x order by (x ->> 'round')::int desc), '[]') from (
    select jsonb_build_object('id', g.id, 'round', g.round_no, 'status', g.status, 'called', to_jsonb(g.called_numbers),
      'startedAt', extract(epoch from g.started_at) * 1000, 'endedAt', extract(epoch from g.ended_at) * 1000,
      'winners', (select coalesce(jsonb_agg(jsonb_build_object('name', w.display_name, 'number', w.called_number, 'index', w.call_index) order by w.call_index), '[]')
                    from public.winners w where w.session_id = g.id)) x
      from public.game_sessions g where g.room_id = p_room and g.status in ('finished', 'cancelled') and g.started_at is not null
     order by g.round_no desc limit 50) q);
end $$;

------------------------------------------------------------------ QUYỀN & RLS
create function loto.in_room(p_room uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_players where room_id = p_room and user_id = auth.uid() and left_at is null)
$$;
create function loto.session_room(p_session uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select room_id from public.game_sessions where id = p_session
$$;
create function loto.owns_card(p_card uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.player_cards c join public.room_players p on p.id = c.player_id where c.id = p_card and p.user_id = auth.uid())
$$;

alter table public.users enable row level security;
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.game_sessions enable row level security;
alter table public.player_cards enable row level security;
alter table public.player_marks enable row level security;
alter table public.winners enable row level security;

create policy "chính mình" on public.users for select to authenticated using (id = (select auth.uid()));
create policy "người trong phòng" on public.rooms for select to authenticated using (loto.in_room(id));
create policy "người trong phòng" on public.room_players for select to authenticated using (loto.in_room(room_id));
create policy "người trong phòng" on public.game_sessions for select to authenticated using (loto.in_room(room_id));
create policy "vé của mình" on public.player_cards for select to authenticated using (loto.owns_card(id));
create policy "dấu của mình" on public.player_marks for select to authenticated using (loto.owns_card(card_id));
create policy "người trong phòng" on public.winners for select to authenticated using (loto.in_room(loto.session_room(session_id)));

-- Supabase mặc định cấp toàn quyền trên public cho anon và authenticated, nên phải thu hồi rồi cấp lại đúng phần cần.
revoke all on public.users, public.rooms, public.room_players, public.game_sessions, public.player_cards, public.player_marks, public.winners from anon, authenticated;
grant select on public.users, public.rooms, public.room_players, public.game_sessions, public.player_cards, public.player_marks, public.winners to authenticated;
revoke all on all functions in schema loto from public, anon, authenticated;
grant usage on schema loto to authenticated;
grant execute on function loto.in_room(uuid), loto.session_room(uuid), loto.owns_card(uuid) to authenticated;
do $$ declare f regprocedure; begin
  foreach f in array array['public.create_room(text,text,jsonb)', 'public.join_room(text,text,int)', 'public.leave_room(uuid)', 'public.kick_player(uuid,uuid)', 'public.add_bot(uuid)',
    'public.set_ready(uuid,boolean)', 'public.reroll_cards(uuid,int)', 'public.update_room(uuid,text,jsonb)', 'public.start_game(uuid,boolean)', 'public.draw_next(uuid,int)',
    'public.tick(uuid)', 'public.pause_game(uuid)', 'public.resume_game(uuid)', 'public.end_game(uuid)', 'public.new_round(uuid)', 'public.set_mark(uuid,int,boolean)',
    'public.claim_loto(uuid)', 'public.get_room_state(uuid)', 'public.room_history(uuid)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

------------------------------------------------------------------ REALTIME
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.rooms;
  end if;
end $$;
