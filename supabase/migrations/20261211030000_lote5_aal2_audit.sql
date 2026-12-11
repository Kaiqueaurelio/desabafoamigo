-- Lote 5 — admin / AAL2 / auditoria / transparência.
--
-- Problemas corrigidos:
--  1. MFA/AAL2 era só barreira de UI: nenhuma policy RLS checava `aal`, então
--     com senha de admin em AAL1 dava para ler mensagens/PII e mexer em papéis
--     via API direta. Agora `has_role` exige AAL2 para os papéis sensíveis
--     (admin/volunteer) e policies restritivas limitam conversas/mensagens a
--     participantes ou admin em AAL2.
--  2. `log_audit` teve EXECUTE revogado de `authenticated` e os chamadores
--     ignoravam o erro: auditoria silenciosamente quebrada. Agora existe
--     `log_audit_service`, chamável SOMENTE com service_role, usado pelas
--     server functions via supabaseAdmin; o helper TS lança erro em vez de
--     silenciar a falha.
--  3. Transparência não mostrava abertura de conversa/escalonamento ao
--     paciente: `audit_log` ganha `subject_id` e `log_conversation_access`
--     volta a ser executável (estava revogado) preenchendo o paciente como alvo.
--  4. Ações admin sem auditoria (papéis, aprovação de voluntário, biblioteca,
--     denúncias): triggers AFTER passam a registrar tudo em `audit_log`.
--
-- Fail-closed: um admin/voluntário em AAL1 perde o acesso via API exatamente
-- como já perdia na UI (adminGuard/proGuard). Chamadas service_role (sem JWT
-- de usuário) e contexto sem sessão não são afetadas pelo requisito de AAL2.

-- ---------------------------------------------------------------------------
-- 1) audit_log.subject_id — quem é o alvo da ação (ex.: paciente cuja
-- conversa foi aberta ou escalonada). A transparência do usuário passa a
-- consultar actor_id, target_id OU subject_id.
-- ---------------------------------------------------------------------------
alter table public.audit_log
  add column if not exists subject_id uuid references auth.users(id) on delete set null;

create index if not exists audit_log_subject_id_created_idx
  on public.audit_log (subject_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2) has_role passa a exigir AAL2 para admin/volunteer.
--    - Sem JWT de usuário (manutenção service_role / triggers do sistema):
--      comportamento anterior, sem requisito de AAL2.
--    - JWT service_role: sem requisito de AAL2 (não há sessão MFA).
--    - Demais papéis (ex.: psychologist): sem requisito de AAL2.
--    - Preserva a guarda anti-enumeração: só dá para consultar o próprio papel.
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
    -- Papéis sensíveis exigem segundo fator verificado nesta sessão (AAL2).
    -- auth.jwt() ->> 'aal' é 'aal1' com só senha e 'aal2' após o MFA.
    when _role in ('admin', 'volunteer')
         and auth.uid() is not null
         and coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
         and coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then false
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
-- 3) log_audit_service — único caminho de escrita de auditoria para as
-- server functions. SECURITY DEFINER, aceita o ator explicitamente e SÓ
-- aceita chamadas com JWT service_role; qualquer outro chamador recebe erro
-- (nunca silenciado pelo helper TS). `log_audit` direto segue revogado de
-- authenticated: clientes não podem forjar entradas de auditoria.
-- ---------------------------------------------------------------------------
create or replace function public.log_audit_service(
  _actor_id uuid,
  _action text,
  _target_type text default null,
  _target_id text default null,
  _subject_id uuid default null,
  _metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'log_audit_service requires service_role' using errcode = '42501';
  end if;
  if _action is null or btrim(_action) = '' then
    raise exception 'log_audit_service requires an action' using errcode = '22023';
  end if;
  insert into public.audit_log (actor_id, action, target_type, target_id, subject_id, metadata)
  values (_actor_id, _action, _target_type, _target_id, _subject_id, coalesce(_metadata, '{}'::jsonb));
end;
$$;

revoke execute on function public.log_audit_service(uuid, text, text, text, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.log_audit_service(uuid, text, text, text, uuid, jsonb)
  to service_role;

-- ---------------------------------------------------------------------------
-- 4) log_conversation_access: volta a ser executável por authenticated
-- (estava revogado desde 20260714211151, então a abertura de conversa por
-- admin/voluntário não era auditada e o erro era engolido no cliente) e
-- passa a registrar o paciente da conversa como subject_id, para que ele
-- veja o evento na própria trilha de transparência.
-- ---------------------------------------------------------------------------
create or replace function public.log_conversation_access(_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  role_seen text;
  patient_id uuid;
begin
  if auth.uid() is null then return; end if;

  select user_id into patient_id
    from public.conversations
   where id = _conversation_id;
  if patient_id is null then return; end if;

  if public.has_role(auth.uid(), 'admin') then
    role_seen := 'admin';
  elsif public.has_role(auth.uid(), 'volunteer') then
    role_seen := 'volunteer';
  else
    -- Dono da conversa não precisa ser auditado ao abrir a própria conversa.
    return;
  end if;

  insert into public.audit_log (actor_id, action, target_type, target_id, subject_id, metadata)
  values (auth.uid(), 'conversation.opened', 'conversation', _conversation_id::text,
          patient_id, jsonb_build_object('role', role_seen));
end;
$$;

revoke execute on function public.log_conversation_access(uuid) from public, anon;
grant execute on function public.log_conversation_access(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5) Policies restritivas de participante em conversas/mensagens.
-- Policies permissivas são combinadas com OR; uma policy restritiva é
-- combinada com AND, então mesmo um admin em AAL1 (que já não passa em
-- has_role) ou qualquer outro papel não-participante não consegue ler ou
-- escrever fora das conversas em que participa. service_role ignora RLS.
-- ---------------------------------------------------------------------------
drop policy if exists "lote5 participants or aal2 admin only" on public.conversations;
create policy "lote5 participants or aal2 admin only"
  on public.conversations
  as restrictive
  for all
  to authenticated
  using (
    auth.uid() = user_id
    or auth.uid() = volunteer_id
    or public.has_role(auth.uid(), 'admin')
  )
  with check (
    auth.uid() = user_id
    or auth.uid() = volunteer_id
    or public.has_role(auth.uid(), 'admin')
  );

drop policy if exists "lote5 participants or aal2 admin only" on public.messages;
create policy "lote5 participants or aal2 admin only"
  on public.messages
  as restrictive
  for all
  to authenticated
  using (
    exists (
      select 1 from public.conversations c
       where c.id = conversation_id
         and (c.user_id = auth.uid()
              or c.volunteer_id = auth.uid()
              or public.has_role(auth.uid(), 'admin'))
    )
  )
  with check (
    exists (
      select 1 from public.conversations c
       where c.id = conversation_id
         and (c.user_id = auth.uid()
              or c.volunteer_id = auth.uid()
              or public.has_role(auth.uid(), 'admin'))
    )
  );

-- ---------------------------------------------------------------------------
-- 6) Auditoria automática (triggers) das ações admin que hoje acontecem por
-- escrita direta do cliente e não passavam por nenhuma server function:
-- papéis, aprovação/rejeição de voluntário, biblioteca e denúncias.
-- O trigger é AFTER + SECURITY DEFINER e falha junto com a operação se a
-- escrita em audit_log falhar: auditoria quebrada vira erro visível, nunca
-- silêncio. Operações sem sessão de usuário (service_role/sistema) não
-- geram linha sem ator.
-- ---------------------------------------------------------------------------
create or replace function public.audit_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_action text;
  v_subject uuid;
  v_target text;
  v_meta jsonb := '{}'::jsonb;
begin
  if v_actor is null then
    return coalesce(new, old);
  end if;

  if tg_table_name = 'user_roles' then
    if tg_op = 'INSERT' then
      v_action := 'role.granted';
      v_subject := new.user_id;
      v_meta := jsonb_build_object('role', new.role);
    elsif tg_op = 'DELETE' then
      v_action := 'role.revoked';
      v_subject := old.user_id;
      v_meta := jsonb_build_object('role', old.role);
    else
      return new;
    end if;
    v_target := coalesce(new.user_id::text, old.user_id::text);

  elsif tg_table_name = 'volunteers' then
    if tg_op <> 'UPDATE'
       or new.approval_status is not distinct from old.approval_status then
      return new;
    end if;
    v_action := case new.approval_status
      when 'approved' then 'volunteer.approved'
      when 'rejected' then 'volunteer.rejected'
      else 'volunteer.approval_changed'
    end;
    v_subject := new.user_id;
    v_target := new.user_id::text;
    v_meta := jsonb_build_object(
      'from', old.approval_status, 'to', new.approval_status,
      'rejection_reason', new.rejection_reason);

  elsif tg_table_name in ('library_audios', 'library_phrases', 'library_images') then
    v_meta := jsonb_build_object('kind', tg_table_name);
    -- library_phrases não tem coluna title (usa text); o acesso a NEW.title
    -- numa tabela sem a coluna quebraria o trigger, então separa por tabela.
    if tg_table_name = 'library_phrases' then
      v_meta := v_meta || jsonb_build_object(
        'text', left(coalesce(new.text, old.text, ''), 120));
    else
      v_meta := v_meta || jsonb_build_object('title', coalesce(new.title, old.title));
    end if;
    if tg_op = 'INSERT' then
      v_action := 'library.created';
      v_target := new.id::text;
    elsif tg_op = 'DELETE' then
      v_action := 'library.deleted';
      v_target := old.id::text;
    elsif new.published is distinct from old.published then
      v_action := case when new.published then 'library.published' else 'library.unpublished' end;
      v_target := new.id::text;
    else
      v_action := 'library.updated';
      v_target := new.id::text;
    end if;

  elsif tg_table_name = 'reports' then
    if tg_op <> 'UPDATE'
       or new.status is not distinct from old.status then
      return new;
    end if;
    v_action := 'report.status';
    v_subject := new.reporter_id;
    v_target := new.id::text;
    v_meta := jsonb_build_object('from', old.status, 'to', new.status);
  else
    return coalesce(new, old);
  end if;

  insert into public.audit_log (actor_id, action, target_type, target_id, subject_id, metadata)
  values (v_actor, v_action, tg_table_name, v_target, v_subject, v_meta);
  return coalesce(new, old);
end;
$$;

revoke execute on function public.audit_admin_change() from public, anon, authenticated;

drop trigger if exists trg_audit_user_roles on public.user_roles;
create trigger trg_audit_user_roles
  after insert or delete on public.user_roles
  for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_volunteers on public.volunteers;
create trigger trg_audit_volunteers
  after update on public.volunteers
  for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_library_audios on public.library_audios;
create trigger trg_audit_library_audios
  after insert or update or delete on public.library_audios
  for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_library_phrases on public.library_phrases;
create trigger trg_audit_library_phrases
  after insert or update or delete on public.library_phrases
  for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_library_images on public.library_images;
create trigger trg_audit_library_images
  after insert or update or delete on public.library_images
  for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_reports on public.reports;
create trigger trg_audit_reports
  after update on public.reports
  for each row execute function public.audit_admin_change();
