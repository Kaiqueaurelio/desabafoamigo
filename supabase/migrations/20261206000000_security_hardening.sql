-- Security hardening from the 2026-12-05 offensive test.
-- This migration intentionally does not touch any account password.
-- It is written to be re-runnable where PostgreSQL/Supabase allows it.

begin;

-- ---------------------------------------------------------------------------
-- has_role: keep it usable by RLS (which always asks about auth.uid()) and by
-- the app's own-user RPC checks, but do not let an authenticated caller use it
-- to enumerate another user's roles. Direct database/service-role contexts
-- (no end-user JWT subject) keep working for maintenance jobs.
-- ---------------------------------------------------------------------------
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when _user_id is null then false
    when auth.uid() is not null and _user_id is distinct from auth.uid() then false
    when auth.uid() is null
         and coalesce(auth.jwt() ->> 'role', '') not in ('', 'service_role')
         and session_user in ('authenticator', 'anon', 'authenticated') then false
    else exists (
      select 1
      from public.user_roles
      where user_id = _user_id
        and role = _role
    )
  end;
$$;

revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- MFA attempts: no direct client inserts and no client-declared success.
-- A success is only counted when the JWT presented to record_mfa_attempt is
-- already AAL2 (i.e. Supabase Auth really verified the factor). Older rows
-- have verified=false by default, so previously forged successes stop
-- clearing the lock window.
-- ---------------------------------------------------------------------------
alter table public.mfa_attempts
  add column if not exists verified boolean not null default false;

drop policy if exists "own mfa attempts insertable" on public.mfa_attempts;
revoke insert, update, delete on public.mfa_attempts from authenticated, anon;
-- The app only needs the RPCs below; it never reads this table directly.
revoke select on public.mfa_attempts from authenticated, anon;
grant all on public.mfa_attempts to service_role;

create or replace function public.check_mfa_lock(_scope text)
returns table(locked boolean, remaining_seconds int, failed_count int)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  fails int;
  last_fail timestamptz;
  window_start timestamptz := now() - interval '15 minutes';
  lock_until timestamptz;
begin
  if uid is null or _scope not in ('pro', 'admin') then
    return query select false, 0, 0;
    return;
  end if;

  select count(*), max(created_at)
    into fails, last_fail
  from public.mfa_attempts
  where user_id = uid
    and scope = _scope
    and success = false
    and created_at > window_start
    and created_at > coalesce(
      (select max(created_at)
         from public.mfa_attempts
        where user_id = uid
          and scope = _scope
          and success = true
          and verified = true),
      'epoch'::timestamptz
    );

  if fails >= 5 then
    lock_until := last_fail + interval '15 minutes';
    if lock_until > now() then
      return query select true, extract(epoch from (lock_until - now()))::int, fails;
      return;
    end if;
  end if;

  return query select false, 0, coalesce(fails, 0);
end;
$$;

create or replace function public.record_mfa_attempt(_scope text, _success boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  is_verified boolean := coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if _scope not in ('pro', 'admin') then
    raise exception 'invalid MFA scope' using errcode = '22023';
  end if;

  -- Ignore a claimed success that is not backed by an AAL2 JWT. Returning
  -- quietly keeps the current UI flow working while removing the bypass.
  if _success and not is_verified then
    return;
  end if;

  insert into public.mfa_attempts (user_id, scope, success, verified)
  values (uid, _scope, _success, _success and is_verified);
end;
$$;

revoke execute on function public.check_mfa_lock(text) from public, anon;
revoke execute on function public.record_mfa_attempt(text, boolean) from public, anon;
grant execute on function public.check_mfa_lock(text) to authenticated, service_role;
grant execute on function public.record_mfa_attempt(text, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Volunteers: approved volunteers are exposed only through a column-limited
-- public view. The base table remains readable by the owner and by admins,
-- so application/candidacy PII (email, motivation, experience, credentials,
-- review fields) is no longer readable by every authenticated user.
-- NOTE for the app layer: public name/specialty lookups should read
-- public.volunteer_public_profiles instead of public.volunteers.
-- ---------------------------------------------------------------------------
create or replace view public.volunteer_public_profiles as
select
  user_id,
  display_alias,
  full_name,
  specialty,
  bio,
  photo_url,
  status,
  available_slots,
  approval_status
from public.volunteers
where approval_status = 'approved';

revoke all on public.volunteer_public_profiles from public, anon;
grant select on public.volunteer_public_profiles to authenticated, service_role;

drop policy if exists "public approved volunteers" on public.volunteers;
drop policy if exists "volunteers can see other volunteers status" on public.volunteers;

-- A candidacy always starts pending for non-admins, and admin/training fields
-- cannot be forged on insert or update. The training completion trigger may
-- set training_completed_at only when every active module is really passed.
create or replace function public.protect_volunteer_admin_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor uuid := auth.uid();
  total_active int;
  total_passed int;
begin
  -- Service-role / direct database maintenance has no end-user subject.
  if actor is null or public.has_role(actor, 'admin'::public.app_role) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.user_id is distinct from actor then
      raise exception 'Volunteer application must belong to the current user'
        using errcode = '42501';
    end if;
    new.approval_status := 'pending';
    new.rejection_reason := null;
    new.reviewed_at := null;
    new.reviewed_by := null;
    new.training_completed_at := null;
    new.applied_at := now();
    return new;
  end if;

  if new.user_id is distinct from old.user_id
     or new.applied_at is distinct from old.applied_at
     or new.approval_status is distinct from old.approval_status
     or new.rejection_reason is distinct from old.rejection_reason
     or new.reviewed_at is distinct from old.reviewed_at
     or new.reviewed_by is distinct from old.reviewed_by then
    raise exception 'Only administrators can change volunteer approval fields'
      using errcode = '42501';
  end if;

  if new.training_completed_at is distinct from old.training_completed_at then
    if old.training_completed_at is not null or new.training_completed_at is null then
      raise exception 'Training completion cannot be changed directly'
        using errcode = '42501';
    end if;

    select count(*) into total_active
    from public.volunteer_training_modules
    where active = true;

    select count(*) into total_passed
    from public.volunteer_training_progress p
    join public.volunteer_training_modules m on m.id = p.module_id
    where p.user_id = new.user_id
      and p.passed = true
      and m.active = true;

    if total_active = 0 or total_passed < total_active then
      raise exception 'Training is not complete' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists volunteers_protect_admin_fields on public.volunteers;
create trigger volunteers_protect_admin_fields
  before insert or update on public.volunteers
  for each row execute function public.protect_volunteer_admin_fields();

-- ---------------------------------------------------------------------------
-- Training: progress is written only by a grading RPC. Direct client
-- insert/update/delete is revoked, and the quiz answer key is no longer
-- selectable from the modules table by authenticated users.
-- NOTE for the app layer: submitQuiz should call
-- public.submit_volunteer_training_quiz(module_id, answers), and the training
-- page should read public.volunteer_training_modules_public for questions.
-- ---------------------------------------------------------------------------
create or replace view public.volunteer_training_modules_public as
select
  m.id,
  m.slug,
  m.title,
  m.summary,
  m.content,
  coalesce(
    (
      select jsonb_agg(
               jsonb_build_object(
                 'q', q -> 'q',
                 'options', coalesce(q -> 'options', '[]'::jsonb)
               )
               order by ordinality
             )
      from jsonb_array_elements(
             case when jsonb_typeof(m.quiz) = 'array' then m.quiz else '[]'::jsonb end
           ) with ordinality as item(q, ordinality)
    ),
    '[]'::jsonb
  ) as quiz,
  m.min_score,
  m.sort_order,
  m.active,
  m.created_at,
  m.updated_at
from public.volunteer_training_modules m
where m.active = true
   or public.has_role(auth.uid(), 'admin'::public.app_role);

revoke all on public.volunteer_training_modules_public from public, anon;
grant select on public.volunteer_training_modules_public to authenticated, service_role;

revoke select on public.volunteer_training_modules from authenticated, anon;
grant select (id, slug, title, summary, content, min_score, sort_order, active, created_at, updated_at)
  on public.volunteer_training_modules to authenticated;
grant all on public.volunteer_training_modules to service_role;

create or replace function public.submit_volunteer_training_quiz(
  _module_id uuid,
  _answers integer[]
)
returns table(score int, passed boolean, min_score int)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor uuid := auth.uid();
  v_quiz jsonb;
  v_min_score int;
  v_total int;
  v_correct int := 0;
  v_score int;
  v_passed boolean;
  i int;
begin
  if actor is null then
    raise exception 'Autenticação necessária' using errcode = '42501';
  end if;
  if _answers is null or coalesce(array_length(_answers, 1), 0) = 0
     or array_length(_answers, 1) > 20 then
    raise exception 'Respostas inválidas' using errcode = '22023';
  end if;

  select quiz, coalesce(min_score, 80)
    into v_quiz, v_min_score
  from public.volunteer_training_modules
  where id = _module_id
    and active = true;

  if not found or jsonb_typeof(v_quiz) <> 'array' then
    raise exception 'Módulo não encontrado' using errcode = 'P0002';
  end if;

  v_total := jsonb_array_length(v_quiz);
  if v_total = 0 or array_length(_answers, 1) <> v_total then
    raise exception 'Número de respostas não bate com o quiz' using errcode = '22023';
  end if;

  for i in 1..v_total loop
    if _answers[i] is null or _answers[i] < 0 then
      raise exception 'Respostas inválidas' using errcode = '22023';
    end if;
    if (v_quiz -> (i - 1) ->> 'answer')::int = _answers[i] then
      v_correct := v_correct + 1;
    end if;
  end loop;

  v_score := round((v_correct::numeric / v_total::numeric) * 100)::int;
  v_passed := v_score >= v_min_score;

  insert into public.volunteer_training_progress as p (
    user_id, module_id, quiz_score, passed, attempts, completed_at
  ) values (
    actor,
    _module_id,
    v_score,
    v_passed,
    1,
    case when v_passed then now() else null end
  )
  on conflict (user_id, module_id) do update
    set quiz_score = greatest(p.quiz_score, excluded.quiz_score),
        passed = p.passed or excluded.passed,
        attempts = p.attempts + 1,
        completed_at = coalesce(p.completed_at, excluded.completed_at),
        updated_at = now();

  return query select v_score, v_passed, v_min_score;
end;
$$;

revoke execute on function public.submit_volunteer_training_quiz(uuid, integer[])
  from public, anon;
grant execute on function public.submit_volunteer_training_quiz(uuid, integer[])
  to authenticated, service_role;

drop policy if exists "user writes own progress" on public.volunteer_training_progress;
drop policy if exists "user updates own progress" on public.volunteer_training_progress;
revoke insert, update, delete on public.volunteer_training_progress from authenticated, anon;
grant select on public.volunteer_training_progress to authenticated;
grant all on public.volunteer_training_progress to service_role;

-- ---------------------------------------------------------------------------
-- Queue: owners may edit/cancel only their waiting entry. Matching is only
-- possible through claim_queue_entry (marked with a transaction-local flag),
-- so a volunteer cannot rewrite arbitrary queue rows through PostgREST.
-- ---------------------------------------------------------------------------
create or replace function public.guard_queue_write()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor uuid := auth.uid();
  via_claim boolean := coalesce(current_setting('app.queue_claim', true), '') = 'on';
begin
  if actor is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.user_id is distinct from actor
       or new.status <> 'waiting'
       or new.matched_volunteer_id is not null
       or new.conversation_id is not null then
      raise exception 'Queue entries must start waiting and unmatched'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Queue identity fields are immutable' using errcode = '42501';
  end if;

  -- Atomic claim, step 1: waiting -> matched by the claiming volunteer/admin.
  if via_claim
     and old.status = 'waiting'
     and new.status = 'matched'
     and new.matched_volunteer_id = actor
     and new.conversation_id is not distinct from old.conversation_id
     and new.topic is not distinct from old.topic
     and new.urgency is not distinct from old.urgency
     and new.preferred_lang is not distinct from old.preferred_lang
     and (public.has_role(actor, 'volunteer'::public.app_role)
          or public.has_role(actor, 'admin'::public.app_role)) then
    return new;
  end if;

  -- Atomic claim, step 2: attach the created conversation.
  if via_claim
     and old.status = 'matched'
     and new.status = 'matched'
     and old.matched_volunteer_id = actor
     and new.matched_volunteer_id is not distinct from old.matched_volunteer_id
     and old.conversation_id is null
     and new.conversation_id is not null
     and new.topic is not distinct from old.topic
     and new.urgency is not distinct from old.urgency
     and new.preferred_lang is not distinct from old.preferred_lang then
    return new;
  end if;

  -- Owner edits/cancels only while waiting; matched fields stay untouched.
  if actor = old.user_id
     and old.status = 'waiting'
     and new.status in ('waiting', 'cancelled')
     and new.matched_volunteer_id is not distinct from old.matched_volunteer_id
     and new.conversation_id is not distinct from old.conversation_id then
    return new;
  end if;

  raise exception 'Queue transition is not allowed' using errcode = '42501';
end;
$$;

drop trigger if exists trg_queue_guard on public.queue;
create trigger trg_queue_guard
  before insert or update on public.queue
  for each row execute function public.guard_queue_write();

-- Same atomic claim as before, now marking its queue updates for the guard.
create or replace function public.claim_queue_entry(_queue_id uuid)
returns table (user_id uuid, appointment_id uuid, conversation_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_patient uuid;
  v_topic text;
  v_appointment uuid;
  v_conversation uuid;
begin
  if v_actor is null then
    raise exception 'Autenticação necessária' using errcode = '42501';
  end if;

  if not (
    coalesce(public.has_role(v_actor, 'volunteer'::public.app_role), false)
    or coalesce(public.has_role(v_actor, 'admin'::public.app_role), false)
  ) then
    raise exception 'Somente voluntários ou administradores podem assumir a fila'
      using errcode = '42501';
  end if;

  perform set_config('app.queue_claim', 'on', true);

  update public.queue as q
     set status = 'matched',
         matched_volunteer_id = v_actor,
         updated_at = now()
   where q.id = _queue_id
     and q.status = 'waiting'
  returning q.user_id, q.topic into v_patient, v_topic;

  if not found then
    raise exception 'Entrada indisponível ou já assumida por outra pessoa'
      using errcode = 'P0002';
  end if;

  insert into public.appointments (
    patient_id, professional_id, scheduled_at, topic, status
  ) values (
    v_patient, v_actor, now(), coalesce(nullif(v_topic, ''), 'Conversa rápida'), 'in_progress'
  )
  returning id into v_appointment;

  insert into public.conversations (
    user_id, volunteer_id, appointment_id, status
  ) values (
    v_patient, v_actor, v_appointment, 'active'
  )
  returning id into v_conversation;

  update public.appointments
     set conversation_id = v_conversation
   where id = v_appointment;

  update public.queue
     set conversation_id = v_conversation,
         updated_at = now()
   where id = _queue_id;

  return query select v_patient, v_appointment, v_conversation;
end;
$$;

revoke all on function public.claim_queue_entry(uuid) from public, anon;
grant execute on function public.claim_queue_entry(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Conversations/messages: identity and content are immutable for end users.
-- Conversations may only move active -> ended. Messages may only gain
-- read_at (by the other participant) and transcription/translation caches.
-- ---------------------------------------------------------------------------
create or replace function public.guard_conversation_write()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'active' or new.ended_at is not null then
      raise exception 'Conversations must start active' using errcode = '42501';
    end if;
    if new.appointment_id is not null and not exists (
      select 1
      from public.appointments a
      where a.id = new.appointment_id
        and a.patient_id = new.user_id
        and a.professional_id = new.volunteer_id
    ) then
      raise exception 'Appointment does not match conversation participants'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.volunteer_id is distinct from old.volunteer_id
     or new.appointment_id is distinct from old.appointment_id
     or new.user_alias is distinct from old.user_alias
     or new.volunteer_alias is distinct from old.volunteer_alias
     or new.created_at is distinct from old.created_at then
    raise exception 'Conversation identity fields are immutable' using errcode = '42501';
  end if;

  if old.status = 'active' and new.status = 'ended' then
    new.ended_at := coalesce(new.ended_at, now());
    return new;
  end if;

  if new.status is not distinct from old.status
     and new.ended_at is not distinct from old.ended_at then
    return new;
  end if;

  raise exception 'Conversation transition is not allowed' using errcode = '42501';
end;
$$;

drop trigger if exists trg_conversations_guard on public.conversations;
create trigger trg_conversations_guard
  before insert or update on public.conversations
  for each row execute function public.guard_conversation_write();

create or replace function public.guard_message_write()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.sender_id is distinct from actor
       or new.read_at is not null
       or new.transcription is not null
       or new.segments is not null
       or coalesce(new.translations, '{}'::jsonb) <> '{}'::jsonb
       or coalesce(new.translation_segments, '{}'::jsonb) <> '{}'::jsonb then
      raise exception 'Message metadata cannot be forged on insert'
        using errcode = '42501';
    end if;
    if new.attachment_id is not null and not exists (
      select 1
      from public.attachments a
      where a.id = new.attachment_id
        and a.conversation_id = new.conversation_id
        and a.sender_id = actor
    ) then
      raise exception 'Attachment does not belong to this conversation/sender'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.conversation_id is distinct from old.conversation_id
     or new.sender_id is distinct from old.sender_id
     or new.content is distinct from old.content
     or new.attachment_id is distinct from old.attachment_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Message identity/content fields are immutable'
      using errcode = '42501';
  end if;

  if new.read_at is distinct from old.read_at
     and actor = old.sender_id
     and not public.has_role(actor, 'admin'::public.app_role) then
    raise exception 'Senders cannot mark their own message as read'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_messages_guard on public.messages;
create trigger trg_messages_guard
  before insert or update on public.messages
  for each row execute function public.guard_message_write();

-- ---------------------------------------------------------------------------
-- Crisis escalations: only the volunteer attending the conversation (or an
-- admin) may raise one, always bound to that conversation's user. Metrics:
-- no client inserts at all (nothing in the app writes metrics directly).
-- ---------------------------------------------------------------------------
drop policy if exists "volunteers raise their own" on public.crisis_escalations;
create policy "volunteers raise their own"
  on public.crisis_escalations for insert
  to authenticated
  with check (
    raised_by = auth.uid()
    and status = 'open'
    and acknowledged_by is null
    and acknowledged_at is null
    and resolved_at is null
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and c.user_id = crisis_escalations.user_id
        and (
          c.volunteer_id = auth.uid()
          or public.has_role(auth.uid(), 'admin'::public.app_role)
        )
    )
    and (
      public.has_role(auth.uid(), 'volunteer'::public.app_role)
      or public.has_role(auth.uid(), 'admin'::public.app_role)
    )
  );

create or replace function public.guard_crisis_escalation_write()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.raised_by is distinct from actor
       or new.status <> 'open'
       or new.acknowledged_by is not null
       or new.acknowledged_at is not null
       or new.resolved_at is not null
       or not exists (
         select 1
         from public.conversations c
         where c.id = new.conversation_id
           and c.user_id = new.user_id
           and (c.volunteer_id = actor
                or public.has_role(actor, 'admin'::public.app_role))
       )
       or not (public.has_role(actor, 'volunteer'::public.app_role)
               or public.has_role(actor, 'admin'::public.app_role)) then
      raise exception 'Crisis escalation is not allowed for this conversation'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if not public.has_role(actor, 'admin'::public.app_role) then
    raise exception 'Only administrators can update crisis escalations'
      using errcode = '42501';
  end if;

  if new.id is distinct from old.id
     or new.conversation_id is distinct from old.conversation_id
     or new.raised_by is distinct from old.raised_by
     or new.user_id is distinct from old.user_id
     or new.severity is distinct from old.severity
     or new.created_at is distinct from old.created_at then
    raise exception 'Crisis escalation identity fields are immutable'
      using errcode = '42501';
  end if;

  if old.status = 'open' and new.status = 'ack'
     and new.notes is not distinct from old.notes then
    new.acknowledged_by := actor;
    new.acknowledged_at := coalesce(new.acknowledged_at, now());
    new.resolved_at := old.resolved_at;
    return new;
  end if;

  if old.status in ('open', 'ack') and new.status = 'resolved' then
    new.acknowledged_by := old.acknowledged_by;
    new.acknowledged_at := old.acknowledged_at;
    new.resolved_at := coalesce(new.resolved_at, now());
    return new;
  end if;

  if new.status is not distinct from old.status
     and new.notes is not distinct from old.notes
     and new.acknowledged_by is not distinct from old.acknowledged_by
     and new.acknowledged_at is not distinct from old.acknowledged_at
     and new.resolved_at is not distinct from old.resolved_at then
    return new;
  end if;

  raise exception 'Crisis escalation transition is not allowed'
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_crisis_escalations_guard on public.crisis_escalations;
create trigger trg_crisis_escalations_guard
  before insert or update on public.crisis_escalations
  for each row execute function public.guard_crisis_escalation_write();

drop policy if exists "anyone can insert metric" on public.metrics;
drop policy if exists "admins read metrics" on public.metrics;
create policy "admins read metrics"
  on public.metrics for select
  to authenticated
  using (public.has_role(auth.uid(), 'admin'::public.app_role));
revoke insert, update, delete on public.metrics from authenticated, anon;
grant select on public.metrics to authenticated;
grant all on public.metrics to service_role;

-- ---------------------------------------------------------------------------
-- Attachments: storage_path must be <conversation_id>/<sender_id>/<file>,
-- must not be reused, and the sender must participate in the conversation.
-- The storage.objects policies enforce the same prefix on upload/read, so a
-- forged attachment row cannot unlock another conversation's file.
-- ---------------------------------------------------------------------------
create or replace function public.guard_attachment_write()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    raise exception 'Attachments are immutable' using errcode = '42501';
  end if;

  if new.sender_id is distinct from actor
     or new.storage_path is null
     or new.storage_path like '%..%'
     or new.storage_path not like
          new.conversation_id::text || '/' || actor::text || '/%'
     or length(split_part(new.storage_path, '/', 3)) = 0
     or new.size_bytes is null
     or new.size_bytes <= 0
     or new.size_bytes > 30 * 1024 * 1024
     or not exists (
       select 1
       from public.conversations c
       where c.id = new.conversation_id
         and (c.user_id = actor
              or c.volunteer_id = actor
              or public.has_role(actor, 'admin'::public.app_role))
     )
     or exists (
       select 1
       from public.attachments a
       where a.storage_path = new.storage_path
     ) then
    raise exception 'Attachment path/sender/conversation is invalid'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_attachments_guard on public.attachments;
create trigger trg_attachments_guard
  before insert or update on public.attachments
  for each row execute function public.guard_attachment_write();

-- Unique storage_path when existing data allows it. If duplicates already
-- exist, keep the migration applicable and rely on the trigger check above;
-- duplicates should then be cleaned up and this index created manually.
do $$
begin
  if not exists (
    select 1 from pg_indexes
    where schemaname = 'public'
      and indexname = 'attachments_storage_path_unique_idx'
  ) and not exists (
    select storage_path
    from public.attachments
    group by storage_path
    having count(*) > 1
  ) then
    create unique index attachments_storage_path_unique_idx
      on public.attachments (storage_path);
  end if;
end $$;

drop policy if exists "attach sender insert" on public.attachments;
create policy "attach sender insert"
  on public.attachments for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and storage_path like conversation_id::text || '/' || auth.uid()::text || '/%'
    and storage_path not like '%..%'
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and (c.user_id = auth.uid()
             or c.volunteer_id = auth.uid()
             or public.has_role(auth.uid(), 'admin'::public.app_role))
    )
  );

drop policy if exists "admins insert attachments" on public.attachments;
create policy "admins insert attachments"
  on public.attachments for insert
  to authenticated
  with check (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    and sender_id = auth.uid()
    and storage_path like conversation_id::text || '/' || auth.uid()::text || '/%'
    and storage_path not like '%..%'
  );

drop policy if exists "consultation files insert" on storage.objects;
create policy "consultation files insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'consultation-files'
    and owner = auth.uid()
    and name not like '%..%'
    and split_part(name, '/', 2) = auth.uid()::text
    and length(split_part(name, '/', 3)) > 0
    and exists (
      select 1
      from public.conversations c
      where c.id::text = split_part(storage.objects.name, '/', 1)
        and (c.user_id = auth.uid()
             or c.volunteer_id = auth.uid()
             or public.has_role(auth.uid(), 'admin'::public.app_role))
    )
  );

drop policy if exists "consultation files read" on storage.objects;
create policy "consultation files read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'consultation-files'
    and exists (
      select 1
      from public.attachments a
      join public.conversations c on c.id = a.conversation_id
      where a.storage_path = storage.objects.name
        and a.storage_path like a.conversation_id::text || '/' || a.sender_id::text || '/%'
        and (c.user_id = auth.uid()
             or c.volunteer_id = auth.uid()
             or public.has_role(auth.uid(), 'admin'::public.app_role))
    )
  );

commit;
