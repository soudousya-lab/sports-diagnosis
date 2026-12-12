-- 子ども（かけっこ）とバレーの記録を、ログインなしでは読めない・書けないようにする（2026-12-13・岡田さんの「直してから閉じる」）
-- 取り消し: 016_lockdown_kids_volley_rollback.sql
-- 何度流しても同じ状態になる（作る前に消す）
--
-- これまで: children / measurements / results に「誰でも読める・書き換えられる」決まり（USING true）があり、
--   ブラウザ用の鍵（サイトに載っている公開の鍵）だけで、全員分の名前・学年・測定値を読めて、書き換えもできた。
--   バレーの3つの表は「誰でも何でもできる」（FOR ALL USING true）だった。
-- これから:
--   1. 子どもの記録: 読めるのは マスター・担当パートナー・自分の店舗のログイン だけ（001 の決まりを作り直す）。
--      書けるのは マスター・自分の店舗のログイン だけ。
--      ログインなしの新規測定（/new）と結果ページ（/result/[id]）は、サーバーの API（service role）を通す。
--   2. バレーの記録: マスターのログインだけ。測定メニュー（volleyball_trainings）は今までどおり誰でも読める（個人の情報ではない）。
--   3. 念のため、この6つの表からブラウザ用の鍵（anon）の権限を外す（決まりの付け忘れに備えた二重の鍵）。
-- バスケ（basketball_*）は 012 で閉じてあるので触らない。

BEGIN;

-- ---------------------------------------------------------------- 判定の関数
-- 決まりの中で user_profiles / measurements を読むので、RLS の入れ子を避けるため SECURITY DEFINER にする
CREATE OR REPLACE FUNCTION public.nbs_is_master()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid() AND p.role = 'master')
$$;

CREATE OR REPLACE FUNCTION public.nbs_can_write_store(p_store uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles p
    WHERE p.id = auth.uid()
      AND (p.role = 'master' OR (p.role = 'store' AND p.store_id = p_store))
  )
$$;

CREATE OR REPLACE FUNCTION public.nbs_can_write_measurement(p_measurement uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.measurements m
    WHERE m.id = p_measurement AND public.nbs_can_write_store(m.store_id)
  )
$$;

REVOKE ALL ON FUNCTION public.nbs_is_master() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.nbs_can_write_store(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.nbs_can_write_measurement(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nbs_is_master() TO authenticated;
GRANT EXECUTE ON FUNCTION public.nbs_can_write_store(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.nbs_can_write_measurement(uuid) TO authenticated;

-- ---------------------------------------------------------------- 誰でもの決まりを消す
-- 名前がファイルごとに違う（schema.sql / scripts/setup_rls.sql / 010）ので、
-- 「USING true か WITH CHECK true」の決まりを名前によらず全部消す
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT policyname, tablename FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('children', 'measurements', 'results',
                        'volleyball_athletes', 'volleyball_measurements', 'volleyball_results')
      AND (coalesce(qual, '') = 'true' OR coalesce(with_check, '') = 'true')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- ---------------------------------------------------------------- 子ども: 読む（001 の決まりを作り直す。setup_rls.sql で消えていても戻る）
DROP POLICY IF EXISTS "Master can view all children" ON public.children;
CREATE POLICY "Master can view all children" ON public.children
  FOR SELECT TO authenticated USING (public.nbs_is_master());

DROP POLICY IF EXISTS "Partner can view children of own stores" ON public.children;
CREATE POLICY "Partner can view children of own stores" ON public.children
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      JOIN public.stores s ON s.partner_id = up.partner_id
      WHERE up.id = auth.uid() AND up.role = 'partner' AND s.id = children.store_id
    )
  );

DROP POLICY IF EXISTS "Store can view own children" ON public.children;
CREATE POLICY "Store can view own children" ON public.children
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = auth.uid() AND role = 'store' AND store_id = children.store_id
    )
  );

DROP POLICY IF EXISTS "Master can view all measurements" ON public.measurements;
CREATE POLICY "Master can view all measurements" ON public.measurements
  FOR SELECT TO authenticated USING (public.nbs_is_master());

DROP POLICY IF EXISTS "Partner can view measurements of own stores" ON public.measurements;
CREATE POLICY "Partner can view measurements of own stores" ON public.measurements
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      JOIN public.stores s ON s.partner_id = up.partner_id
      WHERE up.id = auth.uid() AND up.role = 'partner' AND s.id = measurements.store_id
    )
  );

DROP POLICY IF EXISTS "Store can view own measurements" ON public.measurements;
CREATE POLICY "Store can view own measurements" ON public.measurements
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = auth.uid() AND role = 'store' AND store_id = measurements.store_id
    )
  );

DROP POLICY IF EXISTS "Master can view all results" ON public.results;
CREATE POLICY "Master can view all results" ON public.results
  FOR SELECT TO authenticated USING (public.nbs_is_master());

DROP POLICY IF EXISTS "Partner can view results of own stores" ON public.results;
CREATE POLICY "Partner can view results of own stores" ON public.results
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      JOIN public.stores s ON s.partner_id = up.partner_id
      JOIN public.measurements m ON m.store_id = s.id
      WHERE up.id = auth.uid() AND up.role = 'partner' AND m.id = results.measurement_id
    )
  );

DROP POLICY IF EXISTS "Store can view own results" ON public.results;
CREATE POLICY "Store can view own results" ON public.results
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      JOIN public.measurements m ON m.store_id = up.store_id
      WHERE up.id = auth.uid() AND up.role = 'store' AND m.id = results.measurement_id
    )
  );

-- ---------------------------------------------------------------- 子ども: 書く（マスターと自分の店舗のログインだけ）
-- 使っている所: 店舗の新規測定（/store/[slug]/new）・編集（/edit/[id]）・店舗画面の削除（/store/[slug]）
DROP POLICY IF EXISTS "Staff can insert children" ON public.children;
CREATE POLICY "Staff can insert children" ON public.children
  FOR INSERT TO authenticated WITH CHECK (public.nbs_can_write_store(store_id));
DROP POLICY IF EXISTS "Staff can update children" ON public.children;
CREATE POLICY "Staff can update children" ON public.children
  FOR UPDATE TO authenticated
  USING (public.nbs_can_write_store(store_id)) WITH CHECK (public.nbs_can_write_store(store_id));
DROP POLICY IF EXISTS "Staff can delete children" ON public.children;
CREATE POLICY "Staff can delete children" ON public.children
  FOR DELETE TO authenticated USING (public.nbs_can_write_store(store_id));

DROP POLICY IF EXISTS "Staff can insert measurements" ON public.measurements;
CREATE POLICY "Staff can insert measurements" ON public.measurements
  FOR INSERT TO authenticated WITH CHECK (public.nbs_can_write_store(store_id));
DROP POLICY IF EXISTS "Staff can update measurements" ON public.measurements;
CREATE POLICY "Staff can update measurements" ON public.measurements
  FOR UPDATE TO authenticated
  USING (public.nbs_can_write_store(store_id)) WITH CHECK (public.nbs_can_write_store(store_id));
DROP POLICY IF EXISTS "Staff can delete measurements" ON public.measurements;
CREATE POLICY "Staff can delete measurements" ON public.measurements
  FOR DELETE TO authenticated USING (public.nbs_can_write_store(store_id));

DROP POLICY IF EXISTS "Staff can insert results" ON public.results;
CREATE POLICY "Staff can insert results" ON public.results
  FOR INSERT TO authenticated WITH CHECK (public.nbs_can_write_measurement(measurement_id));
DROP POLICY IF EXISTS "Staff can update results" ON public.results;
CREATE POLICY "Staff can update results" ON public.results
  FOR UPDATE TO authenticated
  USING (public.nbs_can_write_measurement(measurement_id)) WITH CHECK (public.nbs_can_write_measurement(measurement_id));
DROP POLICY IF EXISTS "Staff can delete results" ON public.results;
CREATE POLICY "Staff can delete results" ON public.results
  FOR DELETE TO authenticated USING (public.nbs_can_write_measurement(measurement_id));

-- ---------------------------------------------------------------- バレー: マスターだけ
DROP POLICY IF EXISTS "volleyball_athletes_master" ON public.volleyball_athletes;
CREATE POLICY "volleyball_athletes_master" ON public.volleyball_athletes
  FOR ALL TO authenticated USING (public.nbs_is_master()) WITH CHECK (public.nbs_is_master());
DROP POLICY IF EXISTS "volleyball_measurements_master" ON public.volleyball_measurements;
CREATE POLICY "volleyball_measurements_master" ON public.volleyball_measurements
  FOR ALL TO authenticated USING (public.nbs_is_master()) WITH CHECK (public.nbs_is_master());
DROP POLICY IF EXISTS "volleyball_results_master" ON public.volleyball_results;
CREATE POLICY "volleyball_results_master" ON public.volleyball_results
  FOR ALL TO authenticated USING (public.nbs_is_master()) WITH CHECK (public.nbs_is_master());

-- ---------------------------------------------------------------- 二重の鍵: ブラウザ用の鍵（ログインなし）の権限を外す
REVOKE ALL ON public.children, public.measurements, public.results FROM anon;
REVOKE ALL ON public.volleyball_athletes, public.volleyball_measurements, public.volleyball_results FROM anon;

COMMIT;

-- 流したあとの確かめ（名前などは出さない・件数と決まりの名前だけ）
-- 1) 誰でもの決まりが残っていないこと（0行になる）
--   SELECT tablename, policyname FROM pg_policies
--   WHERE schemaname = 'public'
--     AND tablename IN ('children','measurements','results','volleyball_athletes','volleyball_measurements','volleyball_results')
--     AND (coalesce(qual,'') = 'true' OR coalesce(with_check,'') = 'true');
-- 2) ログインなしで読めないこと（どれも false になる）
--   SELECT has_table_privilege('anon', 'public.children', 'SELECT'),
--          has_table_privilege('anon', 'public.measurements', 'SELECT'),
--          has_table_privilege('anon', 'public.results', 'SELECT'),
--          has_table_privilege('anon', 'public.volleyball_athletes', 'SELECT');
