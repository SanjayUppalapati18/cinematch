create table if not exists public.watchlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  movie_id bigint not null check (movie_id > 0),
  movie_data jsonb not null,
  created_at timestamptz not null default now(),
  constraint watchlist_user_movie_unique unique (user_id, movie_id)
);

alter table public.watchlist enable row level security;

revoke all on public.watchlist from anon;
grant select, insert, update, delete on public.watchlist to authenticated;

drop policy if exists "Users can read their own watchlist" on public.watchlist;
drop policy if exists "Users can add to their own watchlist" on public.watchlist;
drop policy if exists "Users can update their own watchlist" on public.watchlist;
drop policy if exists "Users can remove from their own watchlist" on public.watchlist;

create policy "Users can read their own watchlist"
  on public.watchlist for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can add to their own watchlist"
  on public.watchlist for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own watchlist"
  on public.watchlist for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can remove from their own watchlist"
  on public.watchlist for delete
  to authenticated
  using (auth.uid() = user_id);
