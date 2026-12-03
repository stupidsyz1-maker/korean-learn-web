-- 已建过表后，再执行这一条，开启“完整学习记录”同步
-- Supabase SQL Editor → New query → 整段粘贴 → Run

alter table public.kl_members
  add column if not exists progress jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';
