-- Shared leaderboard v1. Apply to a new Supabase project after enabling anonymous Auth.
-- Anonymous Auth identities are per browser until upgraded to a permanent sign-in.
begin;
create schema if not exists game_rank_private;
revoke all on schema game_rank_private from public, anon, authenticated;
create table if not exists game_rank_private.boards(
 game text not null, mode text not null, max_score integer not null check(max_score>0),
 primary key(game,mode)
);
insert into game_rank_private.boards(game,mode,max_score) values
 ('defuse','timed',100000),('extreme-launch','easy',18350),('extreme-launch','hard',18350),
 ('sky-vanguard','campaign',100000),('gravity-courier','campaign',100)
 on conflict do nothing;
create table if not exists game_rank_private.best_scores(
 game text not null, mode text not null, player_id uuid not null references auth.users(id) on delete cascade,
 nickname text not null check(char_length(nickname) between 1 and 12),
 score integer not null check(score>=0), achieved_at timestamptz not null default now(),
 primary key(game,mode,player_id),
 foreign key(game,mode) references game_rank_private.boards(game,mode)
);
alter table game_rank_private.best_scores enable row level security;
create index if not exists best_scores_rank_idx
 on game_rank_private.best_scores(game,mode,score desc,achieved_at asc,player_id);
create table if not exists game_rank_private.submit_limits(
 player_id uuid not null references auth.users(id) on delete cascade, game text not null, mode text not null,
 last_submit timestamptz not null, primary key(player_id,game,mode)
);
alter table game_rank_private.submit_limits enable row level security;
create or replace function public.game_rank_submit(p_game text,p_mode text,p_nickname text,p_score integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); cap integer; clean text:=btrim(p_nickname); allowed boolean;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 select b.max_score into cap from game_rank_private.boards b where b.game=p_game and b.mode=p_mode;
 if cap is null or p_score is null or p_score<0 or p_score>cap then raise exception 'Invalid score or board'; end if;
 if clean is null or char_length(clean) not between 1 and 12 or clean ~ '[[:cntrl:]]' then raise exception 'Invalid nickname'; end if;
 insert into game_rank_private.submit_limits as l(player_id,game,mode,last_submit) values(uid,p_game,p_mode,now())
 on conflict(player_id,game,mode) do update set last_submit=excluded.last_submit
 where l.last_submit < now()-interval '3 seconds' returning true into allowed;
 if not coalesce(allowed,false) then raise exception 'Please retry after 3 seconds'; end if;
 insert into game_rank_private.best_scores as s(game,mode,player_id,nickname,score)
 values(p_game,p_mode,uid,clean,p_score)
 on conflict(game,mode,player_id) do update
 set nickname=excluded.nickname,score=greatest(s.score,excluded.score),
 achieved_at=case when excluded.score>s.score then now() else s.achieved_at end;
 return true;
end; $$;
create or replace function public.game_rank_list(p_game text,p_mode text,p_offset integer default 0,p_limit integer default 50)
returns table(rank bigint,nickname text,score integer,achieved_at timestamptz,is_me boolean)
language sql stable security definer set search_path='' as $$
 select row_number() over(order by s.score desc,s.achieved_at asc,s.player_id),s.nickname,s.score,s.achieved_at,
 coalesce(s.player_id=auth.uid(),false)
 from game_rank_private.best_scores s where s.game=p_game and s.mode=p_mode
 order by s.score desc,s.achieved_at asc,s.player_id
 offset greatest(coalesce(p_offset,0),0) limit least(greatest(coalesce(p_limit,50),1),100);
$$;
create or replace function public.game_rank_me(p_game text,p_mode text)
returns table(rank bigint,nickname text,score integer,achieved_at timestamptz)
language sql stable security definer set search_path='' as $$
 select 1+(select count(*) from game_rank_private.best_scores r
 where r.game=s.game and r.mode=s.mode and
 (r.score>s.score or (r.score=s.score and (r.achieved_at,r.player_id)<(s.achieved_at,s.player_id)))),
 s.nickname,s.score,s.achieved_at
 from game_rank_private.best_scores s where s.game=p_game and s.mode=p_mode and s.player_id=auth.uid();
$$;
revoke all on function public.game_rank_submit(text,text,text,integer) from public,anon,authenticated;
revoke all on function public.game_rank_list(text,text,integer,integer) from public,anon,authenticated;
revoke all on function public.game_rank_me(text,text) from public,anon,authenticated;
grant execute on function public.game_rank_submit(text,text,text,integer) to authenticated;
grant execute on function public.game_rank_list(text,text,integer,integer) to anon,authenticated;
grant execute on function public.game_rank_me(text,text) to authenticated;
commit;
-- Score caps/rate limits are basic abuse controls, not proof of gameplay.
-- Before public competition implement server-issued runs and verified replay/scoring.
