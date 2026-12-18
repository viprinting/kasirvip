-- ============================================================================
-- 02_rpc_dan_migrasi_opsional.sql
-- 1) RPC dinamis get_dynamic_balances() berbasis public.metode_pembayaran
-- 2) RPC aman verify_admin_password() untuk cek hash tanpa buka admin_auth_secret
-- 3) Contoh kueri migrasi opsional (DIKOMENTARI agar aman)
-- ============================================================================

-- ============================================================================
-- 1. RPC: public.get_dynamic_balances()
-- Menghitung saldo langsung dari public.transaksi berdasarkan semua baris aktif
-- di public.metode_pembayaran yang memiliki punya_dompet_saldo = true.
-- Menambah cabang + metode kas baru di DB akan otomatis muncul di output RPC.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_dynamic_balances()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_balances        jsonb := '[]'::jsonb;
    v_total_kasir     numeric := 0;
    v_total_bendahara numeric := 0;
    v_total_semua     numeric := 0;
    v_legacy_map      jsonb := '{}'::jsonb;
    v_app_version     text := '';
BEGIN
    WITH saldo_transaksi AS (
        SELECT
            t.metode AS nama_metode,
            COALESCE(SUM(COALESCE(t.masuk, 0) - COALESCE(t.keluar, 0)), 0) AS saldo_raw
        FROM public.transaksi t
        -- Sesuaikan daftar pengecualian ini bila logika get_balances() lama Anda berbeda
        -- (misal bila CANCEL ORDER sudah diimbangi baris pembalik masuk/keluar).
        WHERE UPPER(COALESCE(t.kategori, '')) NOT IN ('DIHAPUS', 'BATAL', 'CANCEL ORDER')
        GROUP BY t.metode
    ),
    hasil_metode AS (
        SELECT
            m.id,
            m.nama_db,
            m.label_tampil,
            m.label_singkat,
            m.tipe,
            m.saldo_field_key,
            m.warna,
            m.ikon_lucide,
            m.masuk_total_kasir,
            m.is_bendahara,
            m.urutan,
            COALESCE(s.saldo_raw, 0) AS saldo
        FROM public.metode_pembayaran m
        LEFT JOIN saldo_transaksi s
            ON LOWER(TRIM(COALESCE(s.nama_metode, ''))) = LOWER(TRIM(m.nama_db))
        WHERE m.is_aktif = true
          AND m.punya_dompet_saldo = true
        ORDER BY m.urutan ASC, m.id ASC
    )
    SELECT
        COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'id', h.id,
                    'nama_db', h.nama_db,
                    'label_tampil', h.label_tampil,
                    'label_singkat', h.label_singkat,
                    'tipe', h.tipe,
                    'saldo_field_key', h.saldo_field_key,
                    'warna', h.warna,
                    'ikon_lucide', h.ikon_lucide,
                    'masuk_total_kasir', h.masuk_total_kasir,
                    'is_bendahara', h.is_bendahara,
                    'saldo', h.saldo
                )
                ORDER BY h.urutan ASC, h.id ASC
            ),
            '[]'::jsonb
        ),
        COALESCE(SUM(CASE WHEN h.masuk_total_kasir THEN h.saldo ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN h.is_bendahara THEN h.saldo ELSE 0 END), 0),
        COALESCE(SUM(h.saldo), 0),
        COALESCE(
            jsonb_object_agg(h.saldo_field_key, h.saldo)
            FILTER (WHERE h.saldo_field_key IS NOT NULL AND TRIM(h.saldo_field_key) <> ''),
            '{}'::jsonb
        )
    INTO v_balances, v_total_kasir, v_total_bendahara, v_total_semua, v_legacy_map
    FROM hasil_metode h;

    SELECT COALESCE(value_json->>'app_version', '')
    INTO v_app_version
    FROM public.app_settings
    WHERE key = 'branding'
    LIMIT 1;

    RETURN jsonb_build_object(
        'balances', v_balances,
        'totals', jsonb_build_object(
            'total_kasir', v_total_kasir,
            'total_bendahara', v_total_bendahara,
            'total_semua', v_total_semua
        ),
        'legacy_map', v_legacy_map,
        'version', v_app_version,
        'generated_at', NOW()
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_dynamic_balances() TO anon, authenticated;

-- ============================================================================
-- 2. RPC: public.verify_admin_password(p_password_sha256 text)
-- Verifikasi hash SHA-256 di sisi server agar row admin_auth_secret tetap privat.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.verify_admin_password(p_password_sha256 text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_stored_hash text;
BEGIN
    IF p_password_sha256 IS NULL OR TRIM(p_password_sha256) = '' THEN
        RETURN false;
    END IF;

    SELECT value_json->>'admin_password_sha256'
    INTO v_stored_hash
    FROM public.app_settings
    WHERE key = 'admin_auth_secret'
    LIMIT 1;

    IF v_stored_hash IS NULL OR TRIM(v_stored_hash) = '' THEN
        RETURN false;
    END IF;

    RETURN LOWER(TRIM(p_password_sha256)) = LOWER(TRIM(v_stored_hash));
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_admin_password(text) TO anon, authenticated;

-- ============================================================================
-- 3. CONTOH CARA GANTI PASSWORD ADMIN (OPSIONAL - DIKOMENTARI)
-- Jalankan hanya jika ingin mengganti hash SHA-256 password admin.
-- ============================================================================
-- CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- UPDATE public.app_settings
-- SET value_json = jsonb_set(
--     value_json,
--     '{admin_password_sha256}',
--     to_jsonb(encode(digest('GANTI_PASSWORD_BARU_DI_SINI', 'sha256'), 'hex'))
-- )
-- WHERE key = 'admin_auth_secret';

-- ============================================================================
-- 4. AUDIT & MIGRASI OPSIONAL transaksi.metode (DIKOMENTARI AGAR AMAN)
-- Buka komentar satu per satu HANYA setelah mencadangkan data!
-- ============================================================================

-- (A) Cek seluruh variasi nilai metode yang ada di tabel transaksi saat ini:
-- SELECT COALESCE(metode, '(NULL)') AS metode, COUNT(*) AS jumlah_baris
-- FROM public.transaksi
-- GROUP BY COALESCE(metode, '(NULL)')
-- ORDER BY jumlah_baris DESC;

-- (B) Bandingkan output saldo dinamis baru vs RPC get_balances() lama:
-- SELECT public.get_balances() AS saldo_lama, public.get_dynamic_balances() AS saldo_baru;

-- (C) Backup ringan sebelum mengubah nilai transaksi.metode apa pun:
-- CREATE TABLE IF NOT EXISTS public.transaksi_backup_metode_20261218 AS
-- SELECT id, metode, kategori, masuk, keluar, waktu FROM public.transaksi;

-- (D) Contoh normalisasi jika ditemukan nilai lama tidak konsisten:
-- BEGIN;
-- UPDATE public.transaksi SET metode = 'Cash Muflih Print'
-- WHERE TRIM(COALESCE(metode, '')) IN ('Cash', 'CASH', 'Cash Muflih');
--
-- UPDATE public.transaksi SET metode = 'Cash Vi Printing'
-- WHERE TRIM(COALESCE(metode, '')) IN ('Cash Vi', 'CASH VI');
--
-- UPDATE public.transaksi SET metode = 'Rekening'
-- WHERE TRIM(COALESCE(metode, '')) IN ('Transfer', 'Bank', 'REKENING', 'Rekening Bank');
--
-- -- Verifikasi jumlah baris sebelum COMMIT:
-- -- SELECT metode, COUNT(*) FROM public.transaksi GROUP BY metode;
-- -- COMMIT;   -- atau ROLLBACK; jika tidak sesuai

-- (E) Contoh menambah cabang baru + dompet saldo otomatis (tanpa ubah JS):
-- INSERT INTO public.metode_pembayaran (
--     nama_db, label_tampil, label_filter, label_singkat, label_transfer,
--     form_group_key, tipe, saldo_field_key, punya_dompet_saldo, masuk_total_kasir,
--     is_bendahara, warna, ikon_lucide, urutan, is_aktif
-- ) VALUES (
--     'Cash Cabang Baru', 'Cash Cabang Baru', 'Cash Cabang Baru', 'CB:', 'Cash Cabang Baru',
--     'Cash', 'cash', 'cashCabangBaru', true, true,
--     false, 'emerald', 'banknote', 25, true
-- ) ON CONFLICT (nama_db) DO NOTHING;
--
-- INSERT INTO public.toko (
--     kode, nama, label_tampil, alamat, inisial, warna, default_cash_metode,
--     label_cash_saldo, saldo_tampil_keys, filter_kategori_keys, filter_metode_keys,
--     transfer_metode_keys, urutan, is_aktif
-- ) VALUES (
--     'cabang_baru', 'CABANG BARU', 'Cabang Baru', 'Alamat Cabang Baru, Makassar',
--     'C', 'emerald', 'Cash Cabang Baru', 'C:',
--     '["cashMuflih","cashVi","cashCabangBaru","bank","bendahara"]'::jsonb,
--     '["SEMUA","MASUK","KELUAR","PENJUALAN","BLANGKO","UNDANGAN","LAIN-LAIN","OPERASIONAL","STOK","ALAT"]'::jsonb,
--     '["Semua","Cash","Cash Muflih Print","Cash Vi Printing","Cash Cabang Baru","Rekening","Kas Bendahara"]'::jsonb,
--     '["Cash Vi Printing","Cash Muflih Print","Cash Cabang Baru","Rekening","Kas Bendahara"]'::jsonb,
--     40, true
-- ) ON CONFLICT (kode) DO NOTHING;