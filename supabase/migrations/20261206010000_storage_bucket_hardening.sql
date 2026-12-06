-- Version the Storage bucket configuration that was previously created
-- outside migrations. All buckets used by the app are private; access stays
-- governed by the existing storage.objects RLS policies and signed URLs.
-- Bucket-level limits are defense in depth behind the app/RLS validation.
--
-- This migration intentionally does not touch auth.users or any password.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'consultation-files',
    'consultation-files',
    false,
    30 * 1024 * 1024,
    array[
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/avif',
      'image/heic',
      'image/heif',
      'audio/mpeg',
      'audio/mp4',
      'audio/x-m4a',
      'audio/wav',
      'audio/x-wav',
      'audio/ogg',
      'audio/webm',
      'audio/aac',
      'audio/flac',
      'video/mp4',
      'video/webm',
      'video/quicktime',
      'video/ogg'
    ]
  ),
  (
    'library-media',
    'library-media',
    false,
    50 * 1024 * 1024,
    array[
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/avif',
      'image/heic',
      'image/heif',
      'audio/mpeg',
      'audio/mp4',
      'audio/x-m4a',
      'audio/wav',
      'audio/x-wav',
      'audio/ogg',
      'audio/webm',
      'audio/aac',
      'audio/flac'
    ]
  ),
  (
    'lgpd-exports',
    'lgpd-exports',
    false,
    50 * 1024 * 1024,
    array['application/json', 'text/csv']
  )
on conflict (id) do update
set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Remove the legacy broad library read policy if a dashboard-created
-- environment still has it. The published-assets policy from
-- 20261121000000_make_library_media_private.sql remains the read path.
drop policy if exists "library media read" on storage.objects;

commit;
