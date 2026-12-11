-- 012_basketball.sql の取り消し（バスケ版のテーブルをすべて消す）
-- ⚠️ 入れた選手と測定の記録も全部消える。流す前に、残したいデータを書き出しておくこと

DROP TABLE IF EXISTS basketball_measurements;
DROP TABLE IF EXISTS basketball_players;
DROP FUNCTION IF EXISTS basketball_measurement_store_check();
DROP FUNCTION IF EXISTS basketball_touch_updated_at();
