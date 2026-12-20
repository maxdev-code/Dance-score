-- Opt-in shared prototype scores. Does not write to performances, judges or their policies.
begin;

create schema if not exists dance_score_private;
revoke all on schema dance_score_private from public, anon, authenticated;
grant usage on schema dance_score_private to anon, authenticated;

create table if not exists public.dance_score_prototype_scores (
  performance_id uuid primary key references public.performances(id) on delete cascade,
  scores jsonb not null
);
alter table public.dance_score_prototype_scores enable row level security;
revoke all on public.dance_score_prototype_scores from public, anon, authenticated;
grant select on public.dance_score_prototype_scores to anon, authenticated;
drop policy if exists "prototype scores are readable" on public.dance_score_prototype_scores;
create policy "prototype scores are readable" on public.dance_score_prototype_scores
  for select to anon, authenticated using (true);

-- Only this narrowly scoped function can write to the prototype layer.
-- Keep dance_score_private out of the list of exposed Data API schemas.
create or replace function dance_score_private.set_prototype_scores(p_performance_id uuid, p_scores jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare item jsonb; judge_name text; score_value numeric;
begin
  if p_performance_id is null or not exists (
    select 1 from public.performances where id = p_performance_id
  ) then
    raise exception 'Performance not found' using errcode = '22023';
  end if;
  -- SQL NULL is the explicit request to restore the original scores.
  if p_scores is null then
    delete from public.dance_score_prototype_scores where performance_id = p_performance_id;
    return;
  end if;
  if pg_catalog.jsonb_typeof(p_scores) is distinct from 'array' then
    raise exception 'Expected an array of scores' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(p_scores) not between 1 and 32
     or pg_catalog.octet_length(p_scores::text) > 16000 then
    raise exception 'Invalid scores size' using errcode = '22023';
  end if;
  for item in select value from pg_catalog.jsonb_array_elements(p_scores) loop
    if pg_catalog.jsonb_typeof(item) is distinct from 'object' then
      raise exception 'Invalid score item' using errcode = '22023';
    end if;
    if item - 'judge' - 'score' <> '{}'::jsonb
       or pg_catalog.jsonb_typeof(item->'judge') is distinct from 'string'
       or pg_catalog.jsonb_typeof(item->'score') is distinct from 'number' then
      raise exception 'Invalid score fields' using errcode = '22023';
    end if;
    judge_name := pg_catalog.btrim(item->>'judge');
    score_value := (item->>'score')::numeric;
    if pg_catalog.char_length(judge_name) not between 1 and 120
       or score_value not between 0 and 30 then
      raise exception 'Invalid judge or score' using errcode = '22023';
    end if;
  end loop;
  insert into public.dance_score_prototype_scores(performance_id, scores)
    values (p_performance_id, p_scores)
    on conflict (performance_id) do update set scores = excluded.scores;
end;
$$;
revoke all on function dance_score_private.set_prototype_scores(uuid,jsonb) from public, anon, authenticated;
grant execute on function dance_score_private.set_prototype_scores(uuid,jsonb) to anon, authenticated;

create or replace function public.dance_score_set_prototype_scores(p_performance_id uuid, p_scores jsonb)
returns void language sql security invoker set search_path = '' as $$
  select dance_score_private.set_prototype_scores(p_performance_id, p_scores);
$$;
revoke all on function public.dance_score_set_prototype_scores(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.dance_score_set_prototype_scores(uuid,jsonb) to anon, authenticated;

commit;
