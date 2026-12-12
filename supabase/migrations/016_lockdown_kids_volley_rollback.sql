-- 016_lockdown_kids_volley.sql の取り消し（元の「誰でも読める・書ける」に戻す）
-- 注意: 流すと、子どもとバレーの記録がまたログインなしで読める・書き換えられる状態になる。困ったときの一時しのぎだけに使う。

BEGIN;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.children, public.measurements, public.results TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.volleyball_athletes, public.volleyball_measurements, public.volleyball_results TO anon;

-- 016 で足した書き込みの決まり・バレーの決まりを消す
DROP POLICY IF EXISTS "Staff can insert children" ON public.children;
DROP POLICY IF EXISTS "Staff can update children" ON public.children;
DROP POLICY IF EXISTS "Staff can delete children" ON public.children;
DROP POLICY IF EXISTS "Staff can insert measurements" ON public.measurements;
DROP POLICY IF EXISTS "Staff can update measurements" ON public.measurements;
DROP POLICY IF EXISTS "Staff can delete measurements" ON public.measurements;
DROP POLICY IF EXISTS "Staff can insert results" ON public.results;
DROP POLICY IF EXISTS "Staff can update results" ON public.results;
DROP POLICY IF EXISTS "Staff can delete results" ON public.results;
DROP POLICY IF EXISTS "volleyball_athletes_master" ON public.volleyball_athletes;
DROP POLICY IF EXISTS "volleyball_measurements_master" ON public.volleyball_measurements;
DROP POLICY IF EXISTS "volleyball_results_master" ON public.volleyball_results;

-- schema.sql と 010 の元の決まりを戻す
DROP POLICY IF EXISTS "Anyone can insert children" ON public.children;
CREATE POLICY "Anyone can insert children" ON public.children FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Anyone can insert measurements" ON public.measurements;
CREATE POLICY "Anyone can insert measurements" ON public.measurements FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Anyone can insert results" ON public.results;
CREATE POLICY "Anyone can insert results" ON public.results FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Children readable by store" ON public.children;
CREATE POLICY "Children readable by store" ON public.children FOR SELECT USING (true);
DROP POLICY IF EXISTS "Measurements readable by store" ON public.measurements;
CREATE POLICY "Measurements readable by store" ON public.measurements FOR SELECT USING (true);
DROP POLICY IF EXISTS "Results readable by store" ON public.results;
CREATE POLICY "Results readable by store" ON public.results FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can update children" ON public.children;
CREATE POLICY "Anyone can update children" ON public.children FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Anyone can update measurements" ON public.measurements;
CREATE POLICY "Anyone can update measurements" ON public.measurements FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Anyone can update results" ON public.results;
CREATE POLICY "Anyone can update results" ON public.results FOR UPDATE USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Anyone can delete results" ON public.results;
CREATE POLICY "Anyone can delete results" ON public.results FOR DELETE USING (true);

DROP POLICY IF EXISTS "volleyball_athletes_all" ON public.volleyball_athletes;
CREATE POLICY "volleyball_athletes_all" ON public.volleyball_athletes FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "volleyball_measurements_all" ON public.volleyball_measurements;
CREATE POLICY "volleyball_measurements_all" ON public.volleyball_measurements FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "volleyball_results_all" ON public.volleyball_results;
CREATE POLICY "volleyball_results_all" ON public.volleyball_results FOR ALL USING (true) WITH CHECK (true);

-- 読む決まり（マスター・パートナー・店舗）と判定の関数はそのまま残す（害はない）

COMMIT;
