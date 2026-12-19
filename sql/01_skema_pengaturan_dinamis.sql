-- ============================================================================
-- 01_skema_pengaturan_dinamis.sql
-- Skema konfigurasi dinamis untuk Kasir & Arus Kas Modern (Supabase PostgreSQL)
-- Aman dijalankan ulang (idempotent: IF NOT EXISTS / ON CONFLICT DO NOTHING).
-- ============================================================================

-- Trigger helper untuk otomatis memperbarui kolom updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at_timestamp()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. TABEL: public.toko (Cabang, Identitas, dan Flag Perilaku Per Cabang)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.toko (
    id                      bigserial PRIMARY KEY,
    kode                    text NOT NULL UNIQUE,
    nama                    text NOT NULL,                  -- Cocokkan uppercase dengan sesi/riwayat
    label_tampil            text NOT NULL,
    alamat                  text NOT NULL DEFAULT '',
    tagline_nota            text NOT NULL DEFAULT 'Digital Printing & Advertising',
    logo_url                text,
    inisial                 text,                           -- M, V, B (suffix pelanggan jika aktif)
    ikon_lucide             text,                           -- Dipakai bila inisial NULL (mis. Administrator)
    warna                   text NOT NULL DEFAULT 'blue',   -- Token warna: orange, purple, blue, slate, dll.
    is_admin                boolean NOT NULL DEFAULT false,
    bisa_transaksi          boolean NOT NULL DEFAULT true,
    pakai_mode_pintas       boolean NOT NULL DEFAULT false,
    default_mode_pintas     boolean NOT NULL DEFAULT false,
    tampilkan_jenis_orderan boolean NOT NULL DEFAULT true,
    pakai_inisial_pelanggan boolean NOT NULL DEFAULT true,
    format_judul_resi       boolean NOT NULL DEFAULT false,
    tampilkan_bendahara     boolean NOT NULL DEFAULT true,
    lihat_kata_tersembunyi  boolean NOT NULL DEFAULT false,
    default_cash_metode     text,                           -- Referensi logis ke metode_pembayaran.nama_db
    label_cash_saldo        text NOT NULL DEFAULT 'M:',     -- Contoh: 'M:' atau 'C:' untuk BLIMI
    saldo_tampil_keys       jsonb NOT NULL DEFAULT '[]'::jsonb,
    filter_kategori_keys    jsonb NOT NULL DEFAULT '[]'::jsonb,
    filter_metode_keys      jsonb NOT NULL DEFAULT '[]'::jsonb,
    transfer_metode_keys    jsonb NOT NULL DEFAULT '[]'::jsonb,
    default_tab             text NOT NULL DEFAULT 'penjualan',
    urutan                  integer NOT NULL DEFAULT 10,
    is_aktif                boolean NOT NULL DEFAULT true,
    created_at              timestamptz NOT NULL DEFAULT NOW(),
    updated_at              timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_toko_aktif_urutan ON public.toko (is_aktif, urutan);
CREATE INDEX IF NOT EXISTS idx_toko_nama_upper ON public.toko (UPPER(nama));

DROP TRIGGER IF EXISTS trg_toko_updated_at ON public.toko;
CREATE TRIGGER trg_toko_updated_at
    BEFORE UPDATE ON public.toko
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_timestamp();

-- ============================================================================
-- 2. TABEL: public.metode_pembayaran (Dompet Saldo & Mapping historis nama_db)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.metode_pembayaran (
    id                      bigserial PRIMARY KEY,
    nama_db                 text NOT NULL UNIQUE,           -- WAJIB cocok dengan transaksi.metode historis
    label_tampil            text NOT NULL,
    label_filter            text NOT NULL,
    label_singkat           text,                           -- Label ringkas di bar saldo: M:, V:, R:, B:
    label_transfer          text,
    form_group_key          text,                           -- Pengelompokan tombol form: Cash / Rekening / Shopee
    tipe                    text NOT NULL CHECK (tipe IN ('cash', 'bank', 'bendahara', 'marketplace')),
    saldo_field_key         text,                           -- Key JSON kompatibel get_balances: cashMuflih/cashVi/bank/bendahara
    punya_dompet_saldo      boolean NOT NULL DEFAULT true,
    masuk_total_kasir       boolean NOT NULL DEFAULT true,
    is_bendahara            boolean NOT NULL DEFAULT false,
    butuh_referensi         boolean NOT NULL DEFAULT false,
    label_referensi         text,                           -- Contoh: 'No. Transaksi Shopee'
    tampil_di_form_bayar    boolean NOT NULL DEFAULT true,
    tampil_di_filter_riwayat boolean NOT NULL DEFAULT true,
    tampil_di_transfer      boolean NOT NULL DEFAULT true,
    warna                   text NOT NULL DEFAULT 'blue',
    ikon_lucide             text NOT NULL DEFAULT 'wallet',
    urutan                  integer NOT NULL DEFAULT 10,
    is_aktif                boolean NOT NULL DEFAULT true,
    created_at              timestamptz NOT NULL DEFAULT NOW(),
    updated_at              timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_metode_aktif_urutan ON public.metode_pembayaran (is_aktif, urutan);
CREATE UNIQUE INDEX IF NOT EXISTS idx_metode_saldo_field_key_uniq
    ON public.metode_pembayaran (saldo_field_key)
    WHERE saldo_field_key IS NOT NULL AND TRIM(saldo_field_key) <> '';

DROP TRIGGER IF EXISTS trg_metode_updated_at ON public.metode_pembayaran;
CREATE TRIGGER trg_metode_updated_at
    BEFORE UPDATE ON public.metode_pembayaran
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_timestamp();

-- ============================================================================
-- 3. TABEL: public.app_settings (Konfigurasi Global Key-Value JSONB)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.app_settings (
    key         text PRIMARY KEY,
    kategori    text NOT NULL DEFAULT 'umum',
    deskripsi   text NOT NULL DEFAULT '',
    value_json  jsonb NOT NULL,
    is_public   boolean NOT NULL DEFAULT true,              -- false = disembunyikan dari anon SELECT
    updated_at  timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_settings_kategori ON public.app_settings (kategori);

DROP TRIGGER IF EXISTS trg_app_settings_updated_at ON public.app_settings;
CREATE TRIGGER trg_app_settings_updated_at
    BEFORE UPDATE ON public.app_settings
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_timestamp();

-- ============================================================================
-- 4. RLS DASAR (Aman: anon hanya baca data publik; tulis dibatasi authenticated)
-- Catatan: Jika halaman pengaturan-admin.js nanti belum memakai Supabase Auth,
--          gunakan RPC SECURITY DEFINER berverifikasi password untuk operasi tulis.
-- ============================================================================
ALTER TABLE public.toko ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metode_pembayaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "toko_read_public" ON public.toko;
CREATE POLICY "toko_read_public" ON public.toko
    FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "toko_write_authenticated" ON public.toko;
CREATE POLICY "toko_write_authenticated" ON public.toko
    FOR ALL TO authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "metode_read_public" ON public.metode_pembayaran;
CREATE POLICY "metode_read_public" ON public.metode_pembayaran
    FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "metode_write_authenticated" ON public.metode_pembayaran;
CREATE POLICY "metode_write_authenticated" ON public.metode_pembayaran
    FOR ALL TO authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "app_settings_read_public" ON public.app_settings;
CREATE POLICY "app_settings_read_public" ON public.app_settings
    FOR SELECT TO anon, authenticated
    USING (is_public = true);

DROP POLICY IF EXISTS "app_settings_write_authenticated" ON public.app_settings;
CREATE POLICY "app_settings_write_authenticated" ON public.app_settings
    FOR ALL TO authenticated
    USING (true) WITH CHECK (true);

-- ============================================================================
-- 5. SEED AWAL: public.metode_pembayaran
-- nama_db dipertahankan persis sama dengan nilai historis di tabel transaksi.
-- ============================================================================
INSERT INTO public.metode_pembayaran (
    nama_db, label_tampil, label_filter, label_singkat, label_transfer,
    form_group_key, tipe, saldo_field_key, punya_dompet_saldo, masuk_total_kasir,
    is_bendahara, butuh_referensi, label_referensi, tampil_di_form_bayar,
    tampil_di_filter_riwayat, tampil_di_transfer, warna, ikon_lucide, urutan, is_aktif
) VALUES
(
    'Cash Muflih Print', 'Cash Muflih', 'Cash Muflih', 'M:', 'Cash Muflih Print',
    'Cash', 'cash', 'cashMuflih', true, true,
    false, false, NULL, true,
    true, true, 'orange', 'banknote', 10, true
),
(
    'Cash Vi Printing', 'Cash Vi', 'Cash Vi', 'V:', 'Cash Vi Printing',
    'Cash', 'cash', 'cashVi', true, true,
    false, false, NULL, true,
    true, true, 'purple', 'banknote', 20, true
),
(
    'Rekening', 'Rekening', 'Rekening', 'R:', 'Rekening Bank',
    'Rekening', 'bank', 'bank', true, true,
    false, false, NULL, true,
    true, true, 'blue', 'credit-card', 30, true
),
(
    'Kas Bendahara', 'Kas Bendahara', 'Kas Bendahara', 'B:', 'Kas Bendahara',
    NULL, 'bendahara', 'bendahara', true, false,
    true, false, NULL, false,
    true, true, 'amber', 'landmark', 40, true
),
(
    'Shopee', 'Shopee', 'Shopee', NULL, NULL,
    'Shopee', 'marketplace', NULL, false, false,
    false, true, 'No. Transaksi Shopee', true,
    false, false, 'orange', 'shopping-bag', 50, true
)
ON CONFLICT (nama_db) DO NOTHING;

-- ============================================================================
-- 6. SEED AWAL: public.toko (Cabang & Peran Administrator)
-- Alamat VI PRINTING mengikuti potongan_01 ('Jl. Rappokalling Raya, Makassar');
-- dapat disesuaikan langsung lewat tabel toko bila menggunakan alamat lain.
-- ============================================================================
INSERT INTO public.toko (
    kode, nama, label_tampil, alamat, tagline_nota, logo_url,
    inisial, ikon_lucide, warna, is_admin, bisa_transaksi,
    pakai_mode_pintas, default_mode_pintas, tampilkan_jenis_orderan,
    pakai_inisial_pelanggan, format_judul_resi, tampilkan_bendahara,
    lihat_kata_tersembunyi, default_cash_metode, label_cash_saldo,
    saldo_tampil_keys, filter_kategori_keys, filter_metode_keys,
    transfer_metode_keys, default_tab, urutan, is_aktif
) VALUES
(
    'muflih_print', 'MUFLIH PRINT', 'Muflih Print', 'Jl. Barawaja No. 19, Makassar',
    'Digital Printing & Advertising', 'LOGO MUFLIH.webp',
    'M', NULL, 'orange', false, true,
    false, false, true,
    true, false, true,
    false, 'Cash Muflih Print', 'M:',
    '["cashMuflih","cashVi","bank","bendahara"]'::jsonb,
    '["SEMUA","MASUK","KELUAR","PENJUALAN","BLANGKO","UNDANGAN","LAIN-LAIN","OPERASIONAL","STOK","ALAT"]'::jsonb,
    '["Semua","Cash","Cash Muflih Print","Cash Vi Printing","Rekening","Kas Bendahara"]'::jsonb,
    '["Cash Vi Printing","Cash Muflih Print","Rekening","Kas Bendahara"]'::jsonb,
    'penjualan', 10, true
),
(
    'vi_printing', 'VI PRINTING', 'Vi Printing', 'Jl. Rappokalling Raya, Makassar',
    'Digital Printing & Advertising', 'LOGO MUFLIH.webp',
    'V', NULL, 'purple', false, true,
    false, false, true,
    true, false, true,
    false, 'Cash Vi Printing', 'M:',
    '["cashMuflih","cashVi","bank","bendahara"]'::jsonb,
    '["SEMUA","MASUK","KELUAR","PENJUALAN","BLANGKO","UNDANGAN","LAIN-LAIN","OPERASIONAL","STOK","ALAT"]'::jsonb,
    '["Semua","Cash","Cash Muflih Print","Cash Vi Printing","Rekening","Kas Bendahara"]'::jsonb,
    '["Cash Vi Printing","Cash Muflih Print","Rekening","Kas Bendahara"]'::jsonb,
    'penjualan', 20, true
),
(
    'blimi', 'BLIMI', 'BLIMI', 'Jl. Kumala No. 05, Makassar',
    'Digital Printing & Advertising', NULL,
    'B', NULL, 'blue', false, true,
    true, true, false,
    false, true, false,
    false, 'Cash Muflih Print', 'C:',
    '["cashMuflih","bank"]'::jsonb,
    '["SEMUA","MASUK","KELUAR","PENJUALAN","OPERASIONAL","STOK","ALAT"]'::jsonb,
    '["Semua","Cash","Rekening"]'::jsonb,
    '["Cash Muflih Print","Rekening"]'::jsonb,
    'penjualan', 30, true
),
(
    'administrator', 'ADMINISTRATOR', 'Administrator', 'Akses Penuh Semua Data',
    'Digital Printing & Advertising', 'LOGO MUFLIH.webp',
    NULL, 'lock', 'slate', true, false,
    false, false, true,
    true, false, true,
    true, 'Cash Muflih Print', 'M:',
    '["cashMuflih","cashVi","bank","bendahara"]'::jsonb,
    '["SEMUA","MASUK","KELUAR","PENJUALAN","BLANGKO","UNDANGAN","LAIN-LAIN","OPERASIONAL","STOK","ALAT"]'::jsonb,
    '["Semua","Cash","Cash Muflih Print","Cash Vi Printing","Rekening","Kas Bendahara"]'::jsonb,
    '["Cash Vi Printing","Cash Muflih Print","Rekening","Kas Bendahara"]'::jsonb,
    'stok', 99, true
)
ON CONFLICT (kode) DO NOTHING;

-- ============================================================================
-- 7. SEED AWAL: public.app_settings (100% hardcode inventaris audit)
-- ============================================================================
INSERT INTO public.app_settings (key, kategori, deskripsi, value_json, is_public) VALUES
(
    'branding',
    'identitas',
    'Judul, versi target, warna tema, logo default, panduan PDF, dan label pembuat.',
    '{
        "app_title": "Kasir & Arus Kas Modern",
        "app_version": "2026.10.01-v3.5",
        "theme_color": "#2563eb",
        "logo_default_url": "LOGO MUFLIH.webp",
        "panduan_pdf_url": "Panduan_Penggunaan_Sistem_Kasir_v5.pdf",
        "creator_label": "Muflih Print",
        "fallback_tagline_nota": "Digital Printing & Advertising"
    }'::jsonb,
    true
),
(
    'jenis_orderan',
    'transaksi',
    'Opsi radio jenis orderan penjualan, regex deteksi keterangan, dan tarif bonus global.',
    '[
        {"kode": "BLANGKO", "label": "BLANGKO", "regex": "BLANGKO", "tarif_bonus": 0.01, "is_default": false},
        {"kode": "UNDANGAN", "label": "UNDANGAN", "regex": "UNDANGAN", "tarif_bonus": 0.02, "is_default": false},
        {"kode": "LAIN-LAIN", "label": "LAIN-LAIN", "regex": null, "tarif_bonus": 0, "is_default": true}
    ]'::jsonb,
    true
),
(
    'filter_kategori_master',
    'filter',
    'Daftar kategori filter riwayat lengkap dan alias kategori pembelian (STOK/ALAT -> PEMBELIAN).',
    '{
        "semua_opsi": ["SEMUA","MASUK","KELUAR","PENJUALAN","BLANGKO","UNDANGAN","LAIN-LAIN","OPERASIONAL","STOK","ALAT"],
        "alias_pembelian": ["STOK","ALAT"],
        "tipe_arus": ["MASUK","KELUAR"]
    }'::jsonb,
    true
),
(
    'kategori_sistem',
    'transaksi',
    'Konstanta kategori historis transaksi, prefix penanda, dan regex nomor transaksi cancel.',
    '{
        "penjualan": "PENJUALAN",
        "pembelian": "PEMBELIAN",
        "operasional": "OPERASIONAL",
        "modal": "MODAL",
        "online": "ONLINE",
        "transfer": "TRANSFER",
        "transfer_saldo": "TRANSFER SALDO",
        "pengembalian_dana": "PENGEMBALIAN DANA",
        "pengembalian_dana_rpc": "PENGEMBALIAN_DANA",
        "cancel_order": "CANCEL ORDER",
        "batal": "BATAL",
        "dihapus": "DIHAPUS",
        "prefix_refund": "[REFUND] ",
        "prefix_utang": "[UTANG]",
        "regex_cancel_id": "(TRX-[\\w-]+)",
        "default_pelanggan": "UMUM",
        "default_supplier_operasional": "Operasional",
        "default_kategori_pembelian": "PEMBELIAN",
        "exclude_omset": ["BATAL","DIHAPUS","CANCEL ORDER"],
        "exclude_riwayat_normal": ["DIHAPUS"]
    }'::jsonb,
    true
),
(
    'batas_pelanggan_toko',
    'master',
    'Batas maksimum pelanggan berstatus TOKO dan pesan peringatan.',
    '{
        "max_toko": 10,
        "pesan_penuh": "Maksimal hanya 10 pelanggan yang bisa dijadikan TOKO."
    }'::jsonb,
    true
),
(
    'fallback_kode_toko',
    'master',
    'Daftar fallback kode toko lama dari inventaris audit sebelum disinkronkan penuh ke tabel pelanggan.',
    '["shopee_blimi","tiktok_blimi","shopee_blm","galeri","ibnu_sarata"]'::jsonb,
    true
),
(
    'produk_khusus_aturan',
    'transaksi',
    'Aturan item eksklusif (mis. tarik dana shopee) yang tidak boleh digabung, qty maks 1, pelanggan dikosongkan.',
    '{
        "nama_items": ["tarik dana shopee","tarik dana shopee1","tarik dana shopee2"],
        "max_qty": 1,
        "eksklusif": true,
        "kosongkan_pelanggan": true,
        "nilai_pelanggan": "-"
    }'::jsonb,
    true
),
(
    'hidden_keywords_non_admin',
    'keamanan',
    'Kata kunci transaksi yang disembunyikan dari layar non-administrator (cek keterangan & kategori).',
    '["gaji"]'::jsonb,
    true
),
(
    'rekap_spreadsheet_config',
    'integrasi',
    'Konfigurasi integrasi Google Apps Script untuk pengiriman rekapan penjualan harian.',
    '{
        "script_url": "https://script.google.com/macros/s/AKfycbwIG-jW3-6rVjrPMc2Fb3Bkppf_weFu-SRfZrKKiVK3CmQ3eK2wWFd-HTdyecNVIH1FSg/exec",
        "action": "simpan_rekapan_harian_v2",
        "is_locked_on_send": true,
        "ket_belum_bayar": "Belum Bayar"
    }'::jsonb,
    true
),
(
    'pesanan_online_config',
    'integrasi',
    'Status dan label default untuk antrean pesanan online di tabel pesanan.',
    '{
        "status_menunggu_pattern": "%Menunggu%",
        "status_diproses": "Pesanan Diproses",
        "fallback_pelanggan": "Pelanggan Online",
        "fallback_pelanggan_upper": "PELANGGAN ONLINE",
        "ket_prefix": "PESANAN ONLINE ",
        "kategori_item": "ONLINE"
    }'::jsonb,
    true
),
(
    'nota_config',
    'export',
    'Pengaturan layout dan teks Nota JPG (dom-to-image-more).',
    '{
        "width_px": 380,
        "quality": 0.95,
        "bgcolor": "#ffffff",
        "font_family": "Inter",
        "file_prefix": "Nota_",
        "ambang_piutang": 0.5,
        "fallback_nama_toko": "BLIMI",
        "fallback_tagline": "Digital Printing & Advertising",
        "label_pelanggan_umum": "Pelanggan Umum",
        "label_transaksi_umum": "Transaksi Umum",
        "label_belum_bayar": "Belum Bayar",
        "label_lunas": "Lunas",
        "footer_text": "Terima Kasih Atas Kepercayaan Anda"
    }'::jsonb,
    true
),
(
    'excel_config',
    'export',
    'Konfigurasi judul sheet, prefix file Excel, skema bonus penjualan, dan pembagian bonus karyawan.',
    '{
        "file_prefix": "Laporan_",
        "sheet_detail": "Detail Transaksi",
        "sheet_ringkasan": "Ringkasan",
        "judul_detail": "LAPORAN DETAIL TRANSAKSI",
        "judul_ringkasan": "RINGKASAN KATEGORI",
        "pembagian_bonus_karyawan": [
            {"posisi": "Leader Admin", "porsi_undangan": 0.50, "porsi_blangko": 1.00},
            {"posisi": "Anggota 1", "porsi_undangan": 0.25, "porsi_blangko": 0.00},
            {"posisi": "Anggota 2", "porsi_undangan": 0.25, "porsi_blangko": 0.00}
        ],
        "kasir_regex_map": [
            {"regex": "\\(V\\)", "label": "Vi Printing"},
            {"regex": "\\(M\\)", "label": "Muflih Print"}
        ]
    }'::jsonb,
    true
),
(
    'estimasi_wa_config',
    'export',
    'Template teks estimasi pesanan WhatsApp.',
    '{
        "header": "*Rincian Pesanan:*",
        "label_promo": " *(Harga Promo)*",
        "label_normal": " *(Harga Normal)*",
        "label_total": "TOTAL ESTIMASI",
        "label_min_dp": "Minimal DP"
    }'::jsonb,
    true
),
(
    'ui_config',
    'ui',
    'Konstanta pagination, debounce, timer toast, tooltip, badge, dan perilaku PWA.',
    '{
        "pagination_options": [20, 50, 100, "all"],
        "default_items_per_page": 20,
        "chunk_fetch_limit": 1000,
        "search_debounce_ms": 500,
        "realtime_debounce_ms": 100,
        "toast_duration_ms": 2000,
        "tooltip_reset_days": 2,
        "badge_max": 99,
        "breakpoint_mobile_px": 768,
        "keyboard_threshold_px": 150,
        "pwa_enforce_mobile_install": false,
        "pwa_check_delay_ms": 1500
    }'::jsonb,
    true
),
(
    'scanner_config',
    'ui',
    'Konfigurasi kamera Html5Qrcode untuk scan barcode resi.',
    '{
        "fps": 10,
        "qrbox_width": 300,
        "qrbox_height": 100,
        "aspect_ratio": 1.0,
        "facing_mode": "environment"
    }'::jsonb,
    true
),
(
    'sync_config',
    'integrasi',
    'Konstanta event broadcast sinkronisasi aplikasi di tabel log_sinkronisasi_kasir.',
    '{
        "update_event_label": "UPDATE APLIKASI",
        "update_nama_pekerjaan": "Sistem",
        "update_id_prefix": "SYS-UPDATE-",
        "reload_delay_ms": 2000
    }'::jsonb,
    true
),
(
    'auth_ui_config',
    'keamanan',
    'Konfigurasi publik antarmuka login admin dan toggle shortcut keyboard.',
    '{
        "admin_role_name": "ADMINISTRATOR",
        "admin_display_name": "Administrator",
        "admin_subtitle": "Akses Penuh Semua Data",
        "shortcut_ctrl_m_enabled": false,
        "shortcut_key": "m"
    }'::jsonb,
    true
),
(
    'admin_auth_secret',
    'keamanan',
    'Hash SHA-256 password admin (PRIVAT: is_public = false, jangan diekspos ke anon SELECT). Segera ganti di produksi!',
    '{
        "admin_password_sha256": "61071f03941da6b6efef0dadf32a7db4a4354279be4b34e34d45980d06c967ba",
        "hash_algorithm": "SHA-256",
        "ganti_dengan_catatan": "Ganti dengan hash password baru lewat PowerShell atau pgcrypto sebelum dipakai produksi."
    }'::jsonb,
    false
)
ON CONFLICT (key) DO NOTHING;