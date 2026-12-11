-- 015: 体験（チーム登録の前に、その場で測ってPDFを渡す）の印を店舗に持たせる
-- 2026-12-11 岡田さん「チームを登録したり作らなくても、その場で測定してその場でPDFもらえるようにしたい。
--   気に入ってくれればそのまま2回目以降の記録もつけられるし、チーム化してアカウント登録もできる」
--
-- - 体験は stores の1行（種類 basketball・is_trial = true）。マスターが「体験を始める」で作り、ログインは作らない
--   → 読み書きできるのはマスターだけ（バスケ版のAPIの requireStoreAccess。partner_id は空、店舗のログインもない）
-- - チーム化 = マスターが名前・slug を直して is_trial を false にし、「ユーザー」でログインを作る。選手と記録はそのまま残る
-- - チームにならなかった体験は自動では消さない（岡田さんの判断で手で消す。マスター画面に「体験・○日目」と出す）
-- - 店舗のログインはこの列を変えられない（014 の引き金 stores_guard_update が QR の2列以外の変更を止める）
-- 取り消し: 015_store_trial_rollback.sql（列を消すだけ。体験だった行はふつうのチームとして残る）

BEGIN;
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS is_trial BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN public.stores.is_trial IS '体験（チーム登録前）。マスターが作り、ログインはない。チーム化で false にする';
COMMIT;
