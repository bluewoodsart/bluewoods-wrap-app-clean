-- Windows browsers can label M4A uploads as audio/x-m4a.
-- Keep the bucket, access policies, and upload limit unchanged.
update storage.buckets
set allowed_mime_types = array_append(allowed_mime_types, 'audio/x-m4a')
where id = 'bwb-bingo-private-audio'
  and public is false
  and 'audio/mp4' = any(allowed_mime_types)
  and not ('audio/x-m4a' = any(allowed_mime_types));
