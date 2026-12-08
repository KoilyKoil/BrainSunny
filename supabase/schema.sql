begin;

create table public.boards (
  id uuid primary key,
  owner uuid not null references auth.users(id),
  revision integer not null default 0,
  data jsonb not null check (jsonb_typeof(data) = 'object' and data->>'id' = id::text and jsonb_typeof(data->'lines') = 'array')
);

create table public.board_members (
  board_id uuid not null references public.boards(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (board_id, user_id)
);

create table public.board_invites (
  board_id uuid primary key references public.boards(id) on delete cascade,
  token uuid unique not null default gen_random_uuid()
);

alter table public.boards enable row level security;
alter table public.board_members enable row level security;
alter table public.board_invites enable row level security;
revoke all on public.boards, public.board_members, public.board_invites from anon, authenticated;
grant select on public.boards, public.board_members to authenticated;

create policy member_can_see_own_membership on public.board_members
  for select to authenticated using (user_id = (select auth.uid()));
create policy members_can_read_board on public.boards
  for select to authenticated using (
    exists (select 1 from public.board_members m where m.board_id = boards.id and m.user_id = (select auth.uid()))
  );

create function public.create_board(board_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  new_id uuid := (board_data->>'id')::uuid;
begin
  if actor is null then raise exception '로그인이 필요합니다.'; end if;
  -- Retrying after a lost response reuses the published board.
  insert into public.boards(id, owner, data) values (new_id, actor, board_data)
    on conflict (id) do nothing;
  if not exists (select 1 from public.boards where id = new_id and owner = actor) then
    raise exception '프로젝트를 공유할 수 없습니다.';
  end if;
  insert into public.board_members values (new_id, actor) on conflict do nothing;
  return new_id;
end
$$;

create function public.board_invite(board_id uuid, rotate_token boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare invite uuid;
begin
  if not exists (select 1 from public.boards b where b.id = board_id and b.owner = auth.uid()) then
    raise exception '프로젝트 소유자만 초대 링크를 관리할 수 있습니다.';
  end if;
  insert into public.board_invites as i (board_id) values (board_invite.board_id)
    on conflict on constraint board_invites_pkey do update
    set token = case when rotate_token then gen_random_uuid() else i.token end
    returning token into invite;
  return invite;
end
$$;

create function public.join_board(invite_token uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare target uuid;
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception '로그인이 필요합니다.'; end if;
  select i.board_id into target from public.board_invites i where i.token = invite_token for share;
  if target is null then raise exception '유효한 초대 링크가 아닙니다.'; end if;
  insert into public.board_members values (target, actor) on conflict do nothing;
  return target;
end
$$;

create function public.list_board_members(board_id uuid) returns table (id uuid, email text)
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.boards b where b.id = list_board_members.board_id and b.owner = auth.uid()) then
    raise exception '프로젝트 소유자만 멤버를 관리할 수 있습니다.';
  end if;
  return query select u.id, u.email::text from public.board_members m join auth.users u on u.id = m.user_id
    where m.board_id = list_board_members.board_id and m.user_id <> auth.uid() order by u.email;
end
$$;

create function public.remove_board_member(board_id uuid, member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.boards b where b.id = board_id and b.owner = auth.uid() for update;
  if not found or member_id = auth.uid() then raise exception '이 멤버를 제거할 수 없습니다.'; end if;
  delete from public.board_members m where m.board_id = remove_board_member.board_id and m.user_id = member_id;
end
$$;

create function public.save_board(board_id uuid, expected_revision integer, board_data jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  current_board public.boards%rowtype;
begin
  select b.* into current_board from public.boards b where b.id = board_id for update;
  if actor is null or not exists (select 1 from public.board_members m where m.board_id = save_board.board_id and m.user_id = actor) then
    raise exception '프로젝트를 편집할 권한이 없습니다.';
  end if;
  if current_board.revision <> expected_revision then return false; end if;
  -- Compare the entire set of confirmed ideas for non-owners, and prevent changing votes registered by other people.
  if exists (
    with old_ideas as (
      select idea->>'id' as id, idea from jsonb_path_query(current_board.data, '$.lines[*].topics[*].ideas[*]') as idea
    ), new_ideas as (
      select idea->>'id' as id, idea from jsonb_path_query(board_data, '$.lines[*].topics[*].ideas[*]') as idea
    )
    select 1 from old_ideas o full join new_ideas n using (id)
    where (
      current_board.owner <> actor
      and coalesce(o.idea->'confirmed', 'false'::jsonb) <> coalesce(n.idea->'confirmed', 'false'::jsonb)
    ) or (
      coalesce(o.idea->'likes', '[]'::jsonb) - actor::text <> coalesce(n.idea->'likes', '[]'::jsonb) - actor::text
    ) or (
      coalesce(o.idea->'archivedLikes', '0'::jsonb) <> coalesce(n.idea->'archivedLikes', '0'::jsonb)
    ) or jsonb_array_length(coalesce(n.idea->'likes', '[]'::jsonb)) > (
      select count(distinct vote) from jsonb_array_elements_text(coalesce(n.idea->'likes', '[]'::jsonb)) as vote
    )
  ) then
    raise exception '확정 또는 좋아요를 변경할 권한이 없습니다.';
  end if;
  update public.boards b set data = board_data, revision = b.revision + 1 where b.id = board_id;
  return true;
end
$$;

revoke all on function public.create_board(jsonb), public.board_invite(uuid,boolean), public.join_board(uuid),
  public.list_board_members(uuid), public.remove_board_member(uuid,uuid), public.save_board(uuid,integer,jsonb) from public, anon;
grant execute on function public.create_board(jsonb), public.board_invite(uuid,boolean), public.join_board(uuid),
  public.list_board_members(uuid), public.remove_board_member(uuid,uuid), public.save_board(uuid,integer,jsonb) to authenticated;

alter publication supabase_realtime add table public.boards;
commit;
