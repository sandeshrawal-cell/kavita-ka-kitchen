-- Keep owner-only legacy reads and writes working, without table administration rights.
revoke truncate, references, trigger on table public.kitchen_state from public, anon, authenticated;
revoke all privileges on table public.kitchen_state from anon;
revoke execute on function public.kkk_consume_ai_quota() from public, anon, authenticated;
-- AI is disabled. Grant execute to authenticated only when enabling the AI service.
