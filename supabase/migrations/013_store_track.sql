-- 店舗の種類（キッズ版 / バスケ版）。2026-12-11 追加
-- バスケ版のチーム（track = 'basketball'）は、ログインすると /store/<slug>/basketball に振り分ける（StoreAuthGuard）。
-- 既存の店舗はすべて 'kids'（既定値）になり、動きは変わらない。
-- 権限の境目ではない（バスケ版の読み書きは API の requireStoreAccess が店舗とログインを照合する）。画面の振り分けにだけ使う。
ALTER TABLE stores ADD COLUMN IF NOT EXISTS track TEXT NOT NULL DEFAULT 'kids';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stores_track_check') THEN
    ALTER TABLE stores ADD CONSTRAINT stores_track_check CHECK (track IN ('kids', 'basketball'));
  END IF;
END $$;

COMMENT ON COLUMN stores.track IS '店舗の種類。kids=キッズ版（既定）/ basketball=バスケ版（ログイン後にバスケ版の画面へ）';
