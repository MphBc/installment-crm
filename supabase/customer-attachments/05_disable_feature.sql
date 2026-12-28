-- SAFE LOGICAL ROLLBACK: disable feature API; preserve all metadata, files and audits.
-- Roll application source back separately after review. Never drop the bucket/table to roll back.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.crm_backend_attachment(uuid,uuid,text,text,uuid,jsonb,integer) FROM service_role;
COMMIT;
