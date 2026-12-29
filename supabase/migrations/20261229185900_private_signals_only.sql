-- Signals now go out on the private channels only. On 29 December 2026 a visitor's connection joined all seven kinds of
-- channel, received signals sent with this function, and was refused when it tried to send one itself.
--
-- Apply after the code whose reactions go out on the private channel only is live.

create or replace function public.send_signal(p_payload jsonb, p_event text, p_topic text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(p_payload, p_event, p_topic, true);
end;
$$;
