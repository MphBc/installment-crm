-- REVIEW, then run manually. Repairs server Auth reads after installing 06.
-- No data writes, migrations, RLS changes, browser grants or financial grants.
-- EXECUTE on the server-only RPCs does not grant SELECT on these tables.
BEGIN;
SET LOCAL lock_timeout='10s';

GRANT SELECT (id,display_name,role,is_active,created_at)
  ON TABLE public.profiles TO service_role;
GRANT SELECT (key,value)
  ON TABLE public.app_settings TO service_role;

SELECT
  has_column_privilege('service_role','public.profiles','id','SELECT')
    AND has_column_privilege('service_role','public.profiles','display_name','SELECT')
    AND has_column_privilege('service_role','public.profiles','role','SELECT')
    AND has_column_privilege('service_role','public.profiles','is_active','SELECT')
    AND has_column_privilege('service_role','public.profiles','created_at','SELECT')
    AS server_profile_read,
  has_column_privilege('service_role','public.app_settings','key','SELECT')
    AND has_column_privilege('service_role','public.app_settings','value','SELECT')
    AS server_session_read;
-- Both results must be true. Browser/RLS fences remain unchanged.
COMMIT;
