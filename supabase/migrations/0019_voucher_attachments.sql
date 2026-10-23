-- Voucher attachments: supporting bills/documents (images & PDFs) stored in the
-- private Supabase Storage bucket `voucher-attachments`. This column holds the metadata;
-- the files themselves live in Storage and are served via short-lived signed URLs.
--
-- Also run the bucket-creation step (scripts/create_storage_bucket.ts, or create a private
-- bucket named `voucher-attachments` in the Supabase dashboard) once.

alter table forest.vouchers add column if not exists attachments jsonb not null default '[]';

notify pgrst, 'reload config';
