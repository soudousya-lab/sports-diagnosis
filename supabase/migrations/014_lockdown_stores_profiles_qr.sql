-- 権限の穴を3つ塞ぐ（2026-12-11・岡田さんのOK「3つとも塞ぐ」）
-- 取り消し: 014_lockdown_stores_profiles_qr_rollback.sql
-- 何度流しても同じ状態になる（作る前に消す）
--
-- 1. 店舗の表（stores）: ログインなしで、どの店舗の名前・slug・種類も書き換えられた
--    （007 の "Anyone can update store qr urls" = UPDATE・USING true・WITH CHECK true）
--    → その決まりを消し、店舗のログインは「自分の店舗の QR の2列だけ」にする。マスターは今までどおり全部
--      書き換えているのは マスター画面（マスター）・QRの保存 API と管理画面のQR削除（店舗のログイン・QRの2列だけ）の3か所だけ
-- 2. ログインの役割の表（user_profiles）: 店舗のログインが自分の行を role='master' に書き換えられた
--    （"Users can update own profile" = UPDATE・USING auth.uid() = id）
--    → その決まりを消し、ブラウザ用の鍵からの書き込み権限も外す。役割・メールの変更は今もサーバー（service role）だけで行っている
-- 3. QR画像の置き場（storage の qr-codes）: どの店舗のログインでも、他の店舗のQR画像を上書き・削除できた
--    → 置ける・変えられる・消せるのは、マスターと「<自分の店舗ID>/」のフォルダの店舗のログインだけ（ファイル名は API が <店舗ID>/<種類>_<時刻>.<拡張子> で作る）
--    読むのは今までどおり誰でも（公開バケット）

BEGIN;

-- ---------------------------------------------------------------- 1. stores
DROP POLICY IF EXISTS "Anyone can update store qr urls" ON public.stores;

DROP POLICY IF EXISTS "Store can update own store qr" ON public.stores;
CREATE POLICY "Store can update own store qr" ON public.stores
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid() AND p.role = 'store' AND p.store_id = stores.id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid() AND p.role = 'store' AND p.store_id = stores.id));

-- 決まり（行の単位）だけでは列を絞れないので、店舗のログインが QR 以外の列を変えたら止める。
-- 列を足しても既定で守られるように「QR の2列と updated_at 以外が1つでも変わったら止める」形にする
CREATE OR REPLACE FUNCTION public.stores_guard_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- サーバー（service_role）・SQL画面（postgres）からの変更は通す
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  -- マスターは全部の列を変えられる（マスター画面の店舗の編集）
  IF EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid() AND p.role = 'master') THEN
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - 'line_qr_url' - 'reservation_qr_url' - 'updated_at')
     IS DISTINCT FROM (to_jsonb(OLD) - 'line_qr_url' - 'reservation_qr_url' - 'updated_at') THEN
    RAISE EXCEPTION '店舗のログインで変えられるのはQRコードだけです' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS stores_guard_update ON public.stores;
CREATE TRIGGER stores_guard_update
  BEFORE UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.stores_guard_update();

-- 二重の鍵: ログインしていない人は店舗を作る・変える・消すことができない（読むのは診断画面のため今までどおり）
REVOKE INSERT, UPDATE, DELETE ON public.stores FROM anon;

-- ---------------------------------------------------------------- 2. user_profiles
DROP POLICY IF EXISTS "Users can update own profile" ON public.user_profiles;
-- 二重の鍵: ブラウザ用の鍵（anon / authenticated）からは作る・変える・消すことができない。自分の行を読むのは今までどおり
REVOKE INSERT, UPDATE, DELETE ON public.user_profiles FROM anon, authenticated;

-- ---------------------------------------------------------------- 3. storage qr-codes
DROP POLICY IF EXISTS "Allow authenticated uploads 1fzhrp6_0" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated updates 1fzhrp6_0" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated deletes 1fzhrp6_0" ON storage.objects;
DROP POLICY IF EXISTS "qr-codes master or own store insert" ON storage.objects;
DROP POLICY IF EXISTS "qr-codes master or own store update" ON storage.objects;
DROP POLICY IF EXISTS "qr-codes master or own store delete" ON storage.objects;
-- ⚠️ ファイル名は objects.name と書く。ただの name だと user_profiles の name 列（表示名）を見てしまい、自分のフォルダにも置けなくなる（2026-12-11 に一度これで止まった）

CREATE POLICY "qr-codes master or own store insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'qr-codes' AND EXISTS (
    SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid()
      AND (p.role = 'master' OR (p.role = 'store' AND p.store_id::text = (storage.foldername(objects.name))[1]))));

CREATE POLICY "qr-codes master or own store update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'qr-codes' AND EXISTS (
    SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid()
      AND (p.role = 'master' OR (p.role = 'store' AND p.store_id::text = (storage.foldername(objects.name))[1]))))
  WITH CHECK (bucket_id = 'qr-codes' AND EXISTS (
    SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid()
      AND (p.role = 'master' OR (p.role = 'store' AND p.store_id::text = (storage.foldername(objects.name))[1]))));

CREATE POLICY "qr-codes master or own store delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'qr-codes' AND EXISTS (
    SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid()
      AND (p.role = 'master' OR (p.role = 'store' AND p.store_id::text = (storage.foldername(objects.name))[1]))));

COMMIT;
