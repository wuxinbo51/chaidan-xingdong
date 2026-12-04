-- Shared online scores, guest identity v2. Existing data in other schemas is untouched.
begin;
create schema if not exists game_rank_guest;
revoke all on schema game_rank_guest from public,anon,authenticated;
grant usage on schema game_rank_guest to service_role;
create table if not exists game_rank_guest.boards(game text not null, mode text not null, max_score integer not null, primary key(game,mode));
insert into game_rank_guest.boards values ('defuse','timed',3000),('extreme-launch','easy',18350),('extreme-launch','hard',18350),('sky-vanguard','campaign',10000),('gravity-courier','campaign',100) on conflict do nothing;
create table if not exists game_rank_guest.scores(
 game text not null, mode text not null, player_hash text not null check(player_hash ~ '^[0-9a-f]{64}$'),
 nickname text not null check(char_length(nickname) between 1 and 12), score integer not null check(score>=0),
 achieved_at timestamptz not null default now(), last_submit timestamptz not null default now(),
 primary key(game,mode,player_hash), foreign key(game,mode) references game_rank_guest.boards(game,mode)
);
alter table game_rank_guest.boards enable row level security;
alter table game_rank_guest.scores enable row level security;
revoke all on all tables in schema game_rank_guest from public,anon,authenticated;
grant select on game_rank_guest.boards to service_role;
grant select,insert,update on game_rank_guest.scores to service_role;
create index if not exists game_rank_guest_order_idx on game_rank_guest.scores(game,mode,score desc,achieved_at,player_hash);
create or replace function public.game_rank_guest_submit(p_game text,p_mode text,p_hash text,p_nickname text,p_score integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare cap integer; clean text:=btrim(p_nickname); accepted boolean;
begin
 select b.max_score into cap from game_rank_guest.boards b where b.game=p_game and b.mode=p_mode;
 if cap is null or p_score is null or p_score<0 or p_score>cap or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid score'; end if;
 if clean is null or char_length(clean) not between 1 and 12 or clean ~ '[[:cntrl:]]' then raise exception 'Invalid nickname'; end if;
 insert into game_rank_guest.scores as s(game,mode,player_hash,nickname,score) values(p_game,p_mode,p_hash,clean,p_score)
 on conflict(game,mode,player_hash) do update set nickname=excluded.nickname,score=greatest(s.score,excluded.score),
 achieved_at=case when excluded.score>s.score then now() else s.achieved_at end,last_submit=now()
 where s.last_submit < now()-interval '3 seconds' returning true into accepted;
 return coalesce(accepted,false);
end; $$;
create or replace function public.game_rank_guest_list(p_game text,p_mode text,p_hash text,p_offset integer,p_limit integer)
returns table(rank bigint,nickname text,score integer,is_me boolean)
language sql stable security invoker set search_path='' as $$
 select row_number() over(order by s.score desc,s.achieved_at,s.player_hash),s.nickname,s.score,
 coalesce(s.player_hash=p_hash,false)
 from game_rank_guest.scores s where s.game=p_game and s.mode=p_mode
 order by s.score desc,s.achieved_at,s.player_hash
 offset greatest(coalesce(p_offset,0),0) limit least(greatest(coalesce(p_limit,50),1),100);
$$;
create or replace function public.game_rank_guest_me(p_game text,p_mode text,p_hash text)
returns table(rank bigint,nickname text,score integer)
language sql stable security invoker set search_path='' as $$
 select 1+(select count(*) from game_rank_guest.scores r where r.game=s.game and r.mode=s.mode and
 (r.score>s.score or (r.score=s.score and (r.achieved_at,r.player_hash)<(s.achieved_at,s.player_hash)))),
 s.nickname,s.score from game_rank_guest.scores s where s.game=p_game and s.mode=p_mode and s.player_hash=p_hash;
$$;
revoke all on function public.game_rank_guest_submit(text,text,text,text,integer) from public,anon,authenticated;
revoke all on function public.game_rank_guest_list(text,text,text,integer,integer) from public,anon,authenticated;
revoke all on function public.game_rank_guest_me(text,text,text) from public,anon,authenticated;
grant execute on function public.game_rank_guest_submit(text,text,text,text,integer) to service_role;
grant execute on function public.game_rank_guest_list(text,text,text,integer,integer) to service_role;
grant execute on function public.game_rank_guest_me(text,text,text) to service_role;
commit;
