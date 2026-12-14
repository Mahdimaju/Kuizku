-- Skema Supabase untuk Web Kuis Kelompok 3 TKTI
-- Jalankan seluruh isi file ini di Supabase -> SQL Editor -> New Query

create table if not exists public.quiz_state (
  id integer primary key check (id = 1),
  session_id uuid not null default gen_random_uuid(),
  phase text not null default 'lobby' check (phase in ('lobby', 'question', 'ppt_lock', 'review', 'leaderboard')),
  current_question integer not null default 0 check (current_question >= 0 and current_question <= 4),
  question_started_at timestamptz,
  review_question integer not null default 0 check (review_question >= 0 and review_question <= 4),
  reveal_answer boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.quiz_state (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 30),
  created_at timestamptz not null default now()
);

create index if not exists idx_players_session on public.players (session_id, created_at);

create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  player_id uuid not null references public.players(id) on delete cascade,
  question_index integer not null check (question_index >= 0 and question_index <= 4),
  choice_index integer not null check (choice_index >= 0 and choice_index <= 3),
  is_correct boolean not null,
  points integer not null check (points >= 0 and points <= 1000),
  created_at timestamptz not null default now(),
  constraint unique_answer_per_question unique (session_id, player_id, question_index)
);

create index if not exists idx_answers_session_q on public.answers (session_id, question_index);

-- Izin akses tabel untuk Supabase PostgREST (wajib pada project Supabase baru)
grant usage on schema public to anon, authenticated, service_role;
grant select on public.quiz_state to anon, authenticated;
grant all on public.quiz_state, public.players, public.answers to service_role;

-- Row Level Security: browser (anon) hanya boleh membaca quiz_state untuk sinyal Realtime.
-- Semua tulis data dan penilaian dilakukan di server Next.js memakai service_role key.
alter table public.quiz_state enable row level security;
alter table public.players enable row level security;
alter table public.answers enable row level security;

drop policy if exists "anon_read_quiz_state" on public.quiz_state;
create policy "anon_read_quiz_state"
  on public.quiz_state
  for select
  to anon, authenticated
  using (true);

-- Aktifkan Realtime agar semua HP langsung sinkron saat Host mengubah fase
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'quiz_state'
  ) then
    alter publication supabase_realtime add table public.quiz_state;
  end if;
end $$;
