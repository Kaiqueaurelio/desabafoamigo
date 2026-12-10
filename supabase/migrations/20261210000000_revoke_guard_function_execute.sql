-- Trigger guard functions are invoked by PostgreSQL triggers, not by API
-- clients. Remove direct EXECUTE access from public API roles.
revoke execute on function public.guard_queue_write() from public, anon, authenticated;
revoke execute on function public.guard_conversation_write() from public, anon, authenticated;
revoke execute on function public.guard_message_write() from public, anon, authenticated;
revoke execute on function public.guard_crisis_escalation_write() from public, anon, authenticated;
revoke execute on function public.guard_attachment_write() from public, anon, authenticated;
