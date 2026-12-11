-- Signed-out visitors cannot be relied on to join a private channel, so each replication is also
-- announced on the public topic 'replications-public'. Anyone can send on a public topic, so a
-- listener treats its payload as a hint and reads the count from public_designs.
create or replace function public.replications_count() returns trigger language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.designs set replicate_count = replicate_count + 1 where id = new.design_id returning replicate_count into n;
  perform realtime.send(jsonb_build_object('design_id', new.design_id, 'replicate_count', n), 'replicated', 'replications-feed', true);
  perform realtime.send(jsonb_build_object('design_id', new.design_id), 'replicated', 'replications-public', false);
  return null;
end $$;
