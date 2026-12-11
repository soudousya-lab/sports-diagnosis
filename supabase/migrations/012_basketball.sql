-- のびしろ バスケ版（小1〜中3）
-- 2026-12-11 作成。チームごとに stores の1行（＝店舗ログイン）を作って使う。
--
-- 守り方:
--   - RLS を有効にして、ポリシーを1つも作らない → anon キー・ログイン済みのブラウザからは読めない・書けない
--   - 読み書きはすべてサーバー（/api/basketball/*）が service role で行い、
--     ログイン中のユーザーの user_profiles と店舗の slug を照合してから触る
--   - 保護者向けの結果は推測できない result_token（32バイトの乱数）で引く。サーバー側のページだけが読む
--
-- 点数は保存しない（生の値だけ）。基準は src/lib/basketball-diagnosis.ts、根拠は docs/basketball/scoring.md
--
-- 取り消し: supabase/migrations/012_basketball_rollback.sql

CREATE TABLE IF NOT EXISTS basketball_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 40),
  grade TEXT NOT NULL CHECK (grade IN ('e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'j1', 'j2', 'j3')),
  sex TEXT NOT NULL CHECK (sex IN ('male', 'female')),
  result_token TEXT NOT NULL UNIQUE CHECK (char_length(result_token) >= 40),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS basketball_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES basketball_players(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  measured_on DATE NOT NULL,

  dash15 NUMERIC(4,2) CHECK (dash15 BETWEEN 2 AND 8),                       -- 15mダッシュ（秒）
  broad_jump NUMERIC(5,1) CHECK (broad_jump BETWEEN 30 AND 350),             -- 立ち幅跳び（cm）
  vertical_jump NUMERIC(4,1) CHECK (vertical_jump BETWEEN 2 AND 90),         -- 垂直跳び 両足（cm）
  single_leg_left NUMERIC(4,1) CHECK (single_leg_left BETWEEN 1 AND 60),     -- 片足 左（cm）
  single_leg_right NUMERIC(4,1) CHECK (single_leg_right BETWEEN 1 AND 60),   -- 片足 右（cm）
  double_jump NUMERIC(5,1) CHECK (double_jump BETWEEN 50 AND 1000),          -- 連続立ち幅跳び3回（cm）
  chest_throw NUMERIC(5,1) CHECK (chest_throw BETWEEN 30 AND 1000),          -- 座位チェストスロー 2kg（cm）
  side_step SMALLINT CHECK (side_step BETWEEN 0 AND 90),                     -- 反復横跳び20秒（回）
  agility_left NUMERIC(4,2) CHECK (agility_left BETWEEN 3.5 AND 15),         -- 5-10-5 左回り（秒）
  agility_right NUMERIC(4,2) CHECK (agility_right BETWEEN 3.5 AND 15),       -- 5-10-5 右回り（秒）
  push_kg NUMERIC(4,1) CHECK (push_kg BETWEEN 0 AND 150),                    -- 体重計プッシュ（kg）
  weight_kg NUMERIC(4,1) CHECK (weight_kg BETWEEN 10 AND 150),               -- 当日の体重（kg）

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- 同じ子の同じ日は1行（測る場所が分かれていても、項目ごとに上書きで足していく）
  UNIQUE (player_id, measured_on)
);

CREATE INDEX IF NOT EXISTS idx_basketball_players_store ON basketball_players(store_id);
CREATE INDEX IF NOT EXISTS idx_basketball_measurements_store ON basketball_measurements(store_id, measured_on);
CREATE INDEX IF NOT EXISTS idx_basketball_measurements_player ON basketball_measurements(player_id, measured_on);

-- 測定の store_id は、必ず選手の store_id と同じにする（サーバーの取り違えもここで止める）
CREATE OR REPLACE FUNCTION basketball_measurement_store_check()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.store_id IS DISTINCT FROM (SELECT store_id FROM basketball_players WHERE id = NEW.player_id) THEN
    RAISE EXCEPTION 'basketball_measurements.store_id が選手の店舗と一致しません';
  END IF;
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS basketball_measurements_store_check ON basketball_measurements;
CREATE TRIGGER basketball_measurements_store_check
  BEFORE INSERT OR UPDATE ON basketball_measurements
  FOR EACH ROW EXECUTE FUNCTION basketball_measurement_store_check();

CREATE OR REPLACE FUNCTION basketball_touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS basketball_players_updated_at ON basketball_players;
CREATE TRIGGER basketball_players_updated_at
  BEFORE UPDATE ON basketball_players
  FOR EACH ROW EXECUTE FUNCTION basketball_touch_updated_at();

-- RLS: 有効にして、ポリシーは作らない（service role 以外は何もできない）
ALTER TABLE basketball_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE basketball_measurements ENABLE ROW LEVEL SECURITY;

-- 念のため anon / authenticated の権限も外す（RLS の付け忘れ・誤ったポリシー追加に備えた二重の鍵）
REVOKE ALL ON basketball_players FROM anon, authenticated;
REVOKE ALL ON basketball_measurements FROM anon, authenticated;
