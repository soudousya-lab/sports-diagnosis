-- 測定会の学年だけ後で入力できるようにする。ほかの店舗では引き続き必須。
BEGIN;
SET LOCAL lock_timeout = '3s';
DO $migration$
DECLARE
  team uuid;
BEGIN
  SELECT id INTO team FROM public.stores WHERE slug = 'bb-1220' AND track = 'basketball';
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.basketball_players'::regclass AND relrowsecurity) THEN
    RAISE EXCEPTION 'RLS is required';
  END IF;
  EXECUTE format(
    'ALTER TABLE public.basketball_players
       ADD CONSTRAINT basketball_grade_required_elsewhere CHECK (grade IS NOT NULL OR COALESCE(store_id = %L::uuid, false)),
       ALTER COLUMN grade DROP NOT NULL,
       ADD COLUMN name_kana text CHECK (char_length(name_kana) BETWEEN 1 AND 80)',
    team
  );
END
$migration$;
NOTIFY pgrst, 'reload schema';
COMMIT;
