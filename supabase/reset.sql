-- Xóa sạch phần lô tô để cài lại từ đầu. MẤT toàn bộ phòng và lịch sử online.
-- Chỉ cần khi bạn đã từng chạy bản 0001_loto.sql cũ (90 số). Chạy tệp này trước, rồi chạy lại 0001_loto.sql.
drop schema if exists loto cascade;
drop table if exists public.winners, public.player_marks, public.player_cards, public.game_sessions, public.room_players, public.rooms, public.users cascade;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in
    ('create_room','join_room','leave_room','kick_player','add_bot','set_ready','reroll_cards','update_room','start_game','draw_next','tick','pause_game','resume_game','end_game','new_round','set_mark','claim_loto','get_room_state','room_history')
  loop execute format('drop function %s', f); end loop;
end $$;
