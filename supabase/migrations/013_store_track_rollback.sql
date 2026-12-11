-- 013_store_track.sql の取り消し（店舗の種類の列を消す。バスケ版のチームもキッズ版の画面に入るようになる）
ALTER TABLE stores DROP CONSTRAINT IF EXISTS stores_track_check;
ALTER TABLE stores DROP COLUMN IF EXISTS track;
