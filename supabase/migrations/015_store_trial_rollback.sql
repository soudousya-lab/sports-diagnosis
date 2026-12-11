-- 015 の取り消し。体験の印の列を消す（体験だった行はふつうのチームとして残る。選手と記録は消えない）
-- ⚠️ 先にアプリを 015 の前の版に戻すこと（今のアプリは is_trial を読むので、列が無いとバスケ版の画面が開けない）
BEGIN;
ALTER TABLE public.stores DROP COLUMN IF EXISTS is_trial;
COMMIT;
