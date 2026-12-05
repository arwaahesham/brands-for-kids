-- =====================================================================
-- 20261206: (1) Fix deleting team members  (2) Customizable invoice / waybill
-- Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Columns for customizable order forms & printed documents
-- ---------------------------------------------------------------------
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS order_config jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '[]'::jsonb;

-- ---------------------------------------------------------------------
-- 2. Repair foreign keys that block deleting a user.
--    Any single-column FK in `public` that points at profiles / auth.users
--    with NO ACTION or RESTRICT becomes ON DELETE SET NULL
--    (only when the column is nullable, so no data is ever lost).
-- ---------------------------------------------------------------------
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT
      c.conname,
      c.conrelid::regclass            AS child_table,
      c.confrelid::regclass           AS parent_table,
      ca.attname                      AS child_col,
      pa.attname                      AS parent_col,
      ca.attnotnull                   AS child_not_null
    FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    JOIN pg_attribute ca ON ca.attrelid = c.conrelid  AND ca.attnum = c.conkey[1]
    JOIN pg_attribute pa ON pa.attrelid = c.confrelid AND pa.attnum = c.confkey[1]
    WHERE c.contype = 'f'
      AND n.nspname = 'public'
      AND array_length(c.conkey, 1) = 1
      AND c.confrelid IN ('public.profiles'::regclass, 'auth.users'::regclass)
      AND c.confdeltype IN ('a', 'r')
  LOOP
    IF r.child_not_null THEN
      RAISE NOTICE 'Skipping %.% (column is NOT NULL)', r.child_table, r.child_col;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.child_table, r.conname);
    EXECUTE format(
      'ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %s(%I) ON DELETE SET NULL',
      r.child_table, r.conname, r.child_col, r.parent_table, r.parent_col
    );
    RAISE NOTICE 'Fixed FK %.% -> %', r.child_table, r.child_col, r.parent_table;
  END LOOP;
END;
$$;

-- ---------------------------------------------------------------------
-- 3. Detach a user from everything they created, right before deletion.
--    Names stored on orders / history / movements stay as text snapshots,
--    so reports and order history are preserved.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prepare_user_deletion(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.products              SET created_by = NULL            WHERE created_by = p_user_id;
  UPDATE public.orders                SET created_by = NULL            WHERE created_by = p_user_id;
  UPDATE public.orders                SET assigned_moderator_id = NULL WHERE assigned_moderator_id = p_user_id;
  UPDATE public.order_status_history  SET changed_by = NULL            WHERE changed_by = p_user_id;
  UPDATE public.inventory_movements   SET user_id = NULL               WHERE user_id = p_user_id;

  -- Uploaded product images are owned by the uploader; on some projects this
  -- ownership is a foreign key to auth.users and blocks the deletion.
  BEGIN
    UPDATE storage.objects SET owner = NULL WHERE owner = p_user_id;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  BEGIN
    UPDATE storage.objects SET owner_id = NULL WHERE owner_id = p_user_id::text;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.prepare_user_deletion(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_user_deletion(uuid) TO service_role;
