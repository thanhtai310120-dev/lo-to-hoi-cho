-- LUẬT HÒ "ĐỢI": còn thiếu một số thì phải bấm Hò: Đợi; chưa hò đợi trước số thắng thì không được kinh (máy không cần hò).
create table if not exists loto.doi (
  session_id uuid not null references public.game_sessions (id) on delete cascade,
  player_id uuid not null references public.room_players (id) on delete cascade,
  at_count int not null,
  created_at timestamptz not null default now(),
  primary key (session_id, player_id)
);
revoke all on loto.doi from public, anon, authenticated;

create or replace function public.announce_doi(p_room uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare m public.room_players; g public.game_sessions;
begin
  m := loto.member(p_room); g := loto.session(p_room);
  if g.id is null or g.status not in ('playing', 'paused') then raise exception 'BAD_STATUS'; end if;
  insert into loto.doi (session_id, player_id, at_count) values (g.id, m.id, cardinality(g.called_numbers)) on conflict do nothing;
end $$;
revoke all on function public.announce_doi(uuid) from public, anon;
grant execute on function public.announce_doi(uuid) to authenticated;

create or replace function loto.do_draw(g public.game_sessions) returns void language plpgsql volatile set search_path = '' as $$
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
   where (p.is_bot or (g.settings ->> 'markMode' = 'auto' and exists (select 1 from loto.doi d where d.session_id = g.id and d.player_id = p.id)))
     and loto.is_win(c.card_data, called, g.settings);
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

create or replace function public.claim_loto(p_room uuid) returns jsonb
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
     and loto.is_win(c.card_data, array(select number from public.player_marks where card_id = c.id and number = any (g.called_numbers)), g.settings)
     and exists (select 1 from loto.doi d where d.session_id = g.id and d.player_id = m.id and d.at_count < k);
  get diagnostics won = row_count;
  if won = 0 then
    if exists (select 1 from loto.open_cards(g.id) c where c.player_id = m.id
                and loto.is_win(c.card_data, array(select number from public.player_marks where card_id = c.id and number = any (g.called_numbers)), g.settings))
    then raise exception 'NEED_DOI'; end if;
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
