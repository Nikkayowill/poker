-- The zombie game was first built as a private prototype under another name, and this flag said who could open
-- it. The game is now StackDead and open to everyone, and no code reads the flag. It was the last thing in the
-- database under the old name.
alter table public.profiles
  drop column if exists stackstrike_access;
