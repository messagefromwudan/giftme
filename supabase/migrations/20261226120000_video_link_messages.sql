-- QR messages with a video LINK (YouTube Unlisted / Vimeo) instead of an uploaded file, for videos
-- too big for the 50 MB upload limit. Only the team can add one (admin).
-- Run once in Supabase → SQL Editor. Safe to run again. Existing messages are not touched, and the
-- site keeps working if the code goes live before this runs (only adding a video link needs it).
--
-- Adds to public.messages:
--   * kind 'video_link' (the others stay: audio, video, text);
--   * video_provider / video_id / video_hash: only the parts of the link are stored, never the raw
--     address; the embed address is rebuilt from them. video_hash is the Vimeo privacy hash.
-- Nothing is stored in the `messages` bucket for such a message (storage_path stays empty).

begin;

alter table public.messages
  add column if not exists video_provider text,
  add column if not exists video_id       text,
  add column if not exists video_hash     text;

-- messages.kind accepted ('audio', 'video', 'text'): drop that check (whatever its name) and allow
-- 'video_link' too. The same loop also removes the video_link check below when this is run again.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.messages'::regclass and contype = 'c'
       and (pg_get_constraintdef(oid) like '%kind%' or pg_get_constraintdef(oid) like '%video_provider%')
  loop
    execute format('alter table public.messages drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.messages add constraint messages_kind_check
  check (kind in ('audio', 'video', 'text', 'video_link'));

-- A video link has a valid provider + id (and optionally a Vimeo hash); every other kind has none.
alter table public.messages add constraint messages_video_link_check check (
  (kind = 'video_link'
    and (
      (video_provider = 'youtube' and video_id ~ '^[A-Za-z0-9_-]{11}$' and video_hash is null)
      or (video_provider = 'vimeo' and video_id ~ '^[0-9]{6,12}$' and (video_hash is null or video_hash ~ '^[A-Fa-f0-9]{8,16}$'))
    )
    and storage_path is null)
  or (kind <> 'video_link' and video_provider is null and video_id is null and video_hash is null)
);

commit;
