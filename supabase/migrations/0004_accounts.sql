-- 0004: vé theo cột 1–9, 10–19, …, 50–60 và tài khoản chỉ gồm tên đăng nhập + mật khẩu.

/* Vé mới: cột 0 là 1–9 (3 ô trống), cột 1–4 là chục tương ứng (2 ô trống), cột 5 là 50–60 (1 ô trống). */
create or replace function loto.new_grid() returns jsonb language sql volatile set search_path = '' as $$
  with cols as (select k.c, case when k.c = 0 then 1 else k.c * 10 end as lo, case when k.c = 5 then 60 else k.c * 10 + 9 end as hi
                  from generate_series(0, 5) k(c)),
  pool as (select c from cols cross join lateral generate_series(1, 12 - (hi - lo + 1)) x),
  blank as (select row_number() over (order by gen_random_uuid()) as r, c from pool),
  slots as (select k.c, g.r, row_number() over (partition by k.c order by g.r) as i
              from cols k cross join generate_series(1, 12) g(r)
             where not exists (select 1 from blank b where b.r = g.r and b.c = k.c)),
  nums as (select k.c, x.n, row_number() over (partition by k.c order by gen_random_uuid()) as i
             from cols k cross join lateral generate_series(k.lo, k.hi) x(n)),
  cells as (select g.r, k.c, n.n from generate_series(1, 12) g(r) cross join cols k
              left join slots s on s.r = g.r and s.c = k.c left join nums n on n.c = k.c and n.i = s.i)
  select jsonb_agg(line order by r) from (select r, jsonb_agg(to_jsonb(n) order by c) as line from cells group by r) z
$$;

/* Tài khoản: không lưu email, số điện thoại hay thông tin cá nhân nào ngoài tên đăng nhập. */
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username = lower(btrim(username)) and char_length(username) between 3 and 20),
  display_name text not null check (char_length(display_name) between 1 and 24),
  xu bigint not null default 1000 check (xu between 0 and 1000000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;

create or replace function public.create_profile(p_username text, p_display text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare u text := lower(btrim(p_username)); d text := btrim(p_display); r public.profiles;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then raise exception 'NOT_SIGNED_IN'; end if;
  if char_length(u) not between 3 and 20 then raise exception 'BAD_USERNAME'; end if;
  if d = '' then d := btrim(p_username); end if;
  insert into public.profiles (id, username, display_name) values (auth.uid(), u, left(d, 24))
    on conflict (id) do update set updated_at = now()
    returning * into r;
  return r;
exception when unique_violation then raise exception 'USERNAME_TAKEN';
end $$;

create or replace function public.my_profile() returns public.profiles
language sql stable security definer set search_path = '' as $$
  select * from public.profiles where id = auth.uid()
$$;

create or replace function public.set_xu(p_xu bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  update public.profiles set xu = greatest(0, least(1000000000, p_xu)), updated_at = now() where id = auth.uid() returning xu into v;
  if v is null then raise exception 'NO_PROFILE'; end if;
  return v;
end $$;

create or replace function public.set_display_name(p_display text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare r public.profiles;
begin
  if char_length(btrim(p_display)) not between 1 and 24 then raise exception 'BAD_NAME'; end if;
  update public.profiles set display_name = btrim(p_display), updated_at = now() where id = auth.uid() returning * into r;
  if r.id is null then raise exception 'NO_PROFILE'; end if;
  return r;
end $$;

revoke all on function public.create_profile(text, text), public.my_profile(), public.set_xu(bigint), public.set_display_name(text) from public, anon;
grant execute on function public.create_profile(text, text), public.my_profile(), public.set_xu(bigint), public.set_display_name(text) to authenticated;
