-- Run only in a NEW empty staging project, never against the existing Dance-score DB.
begin;
create table public.performances (
  id uuid primary key default gen_random_uuid(),
  dog text not null,
  class text not null,
  date date not null,
  scores jsonb not null
);
create table public.judges (name text primary key);
alter table public.performances enable row level security;
alter table public.judges enable row level security;
revoke all on public.performances, public.judges from public, anon, authenticated;
grant select on public.performances, public.judges to anon, authenticated;
create policy "read fictional performances" on public.performances for select to anon, authenticated using (true);
create policy "read fictional judges" on public.judges for select to anon, authenticated using (true);
insert into public.judges (name) values ('Тестовый судья А'), ('Тестовый судья Б'), ('Тестовый судья В');
insert into public.performances (id,dog,class,date,scores) values
 ('d0000000-0000-4000-8000-000000000001','Гарольд','Мастер фристайл','2026-12-12','[{"judge":"Тестовый судья А","score":27.6},{"judge":"Тестовый судья Б","score":28.2},{"judge":"Тестовый судья В","score":27.9}]'),
 ('d0000000-0000-4000-8000-000000000002','Компот','Открытый фристайл','2026-12-12','[{"judge":"Тестовый судья А","score":26.15},{"judge":"Тестовый судья Б","score":26.25}]'),
 ('d0000000-0000-4000-8000-000000000003','Бинго','Дебют НТМ','2026-12-12','[{"judge":"Тестовый судья А","score":24.7},{"judge":"Тестовый судья В","score":25.1}]');
commit;
