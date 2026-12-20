-- 先にアプリを戻す。学年待ち・ふりがなのある選手がいればデータを消さずに中止。
BEGIN;
SET LOCAL lock_timeout = '3s';
LOCK TABLE public.basketball_players IN ACCESS EXCLUSIVE MODE;
DO $rollback$
BEGIN
  IF EXISTS (SELECT 1 FROM public.basketball_players WHERE grade IS NULL OR name_kana IS NOT NULL) THEN
    RAISE EXCEPTION 'Pending grades or names must be preserved';
  END IF;
END
$rollback$;
ALTER TABLE public.basketball_players
  ALTER COLUMN grade SET NOT NULL,
  DROP CONSTRAINT basketball_grade_required_elsewhere,
  DROP COLUMN name_kana;
NOTIFY pgrst, 'reload schema';
COMMIT;
