-- 014_lockdown_stores_profiles_qr.sql の取り消し（2026-12-11 より前の決まりに戻す。穴も元に戻るので、戻すのは不具合が出たときだけ）
BEGIN;

-- 1. stores
DROP TRIGGER IF EXISTS stores_guard_update ON public.stores;
DROP FUNCTION IF EXISTS public.stores_guard_update();
DROP POLICY IF EXISTS "Store can update own store qr" ON public.stores;
CREATE POLICY "Anyone can update store qr urls" ON public.stores FOR UPDATE USING (true) WITH CHECK (true);
GRANT INSERT, UPDATE, DELETE ON public.stores TO anon;

-- 2. user_profiles
CREATE POLICY "Users can update own profile" ON public.user_profiles FOR UPDATE USING (auth.uid() = id);
GRANT INSERT, UPDATE, DELETE ON public.user_profiles TO anon, authenticated;

-- 3. storage qr-codes
DROP POLICY IF EXISTS "qr-codes master or own store insert" ON storage.objects;
DROP POLICY IF EXISTS "qr-codes master or own store update" ON storage.objects;
DROP POLICY IF EXISTS "qr-codes master or own store delete" ON storage.objects;
CREATE POLICY "Allow authenticated uploads 1fzhrp6_0" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'qr-codes');
CREATE POLICY "Allow authenticated updates 1fzhrp6_0" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'qr-codes');
CREATE POLICY "Allow authenticated deletes 1fzhrp6_0" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'qr-codes');

COMMIT;
