-- The public story uploader keeps INSERT access. Only an active owner may read recordings.
alter policy genx_review_media on storage.objects
  to authenticated
  using (bucket_id = 'genx-story-media' and (select bwb_private.is_podcast_owner()));
