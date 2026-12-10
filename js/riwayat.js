// ==========================================
// RIWAYAT TRANSAKSI, REKAPAN, NOTA JPG & EKSPOR EXCEL
// ==========================================

let riwayatFilterState = {
  tglMulai: getTodayWITA(),
  tglAkhir: getTodayWITA(),
  kategori: 'SEMUA',
  metode: 'SEMUA',
  toko: 'SEMUA',
  search: ''
};

function getFilteredTransactions() {
  const shopName = getActiveShop();
  const isAdmin = isAdminRole();

  return allTransactions.filter(t => {
    const status = String(t.status || '').toUpperCase();
    // Transaksi BATAL & PENDING ditampilkan di menu khusus agar riwayat kas tetap akurat
    if (status === 'BATAL' || status === 'PENDING' || status === 'ONLINE') return false;

    const tokoTrx = String(t.toko || '').trim();
    if (!isAdmin) {
      if (tokoTrx && tokoTrx.toLowerCase() !== shopName.toLowerCase()) return false;
    } else if (riwayatFilterState.toko !== 'SEMUA') {
      if (tokoTrx.toLowerCase() !== riwayatFilterState.toko.toLowerCase()) return false;
    }

    const tglTrx = String(t.tanggal || '').split('T')[0];
    if (riwayatFilterState.tglMulai && tglTrx < riwayatFilterState.tglMulai) return false;
    if (riwayatFilterState.tglAkhir && tglTrx > riwayatFilterState.tglAkhir) return false;

    const kat = String(t.kat || t.kategori || '').toUpperCase();
    if (riwayatFilterState.kategori !== 'SEMUA' && kat !== riwayatFilterState.kategori) {
      return false;
    }

    const metode = String(t.metode || '').toUpperCase();
    if (riwayatFilterState.metode !== 'SEMUA') {
      if (riwayatFilterState.metode === 'REKENING') {
        if (!metode.includes('REK') && !metode.includes('TRANSFER') && !metode.includes('QRIS')) return false;
      } else if (metode !== riwayatFilterState.metode) {
        return false;
      }
    }

    if (riwayatFilterState.search.trim() !== '') {
      const q = riwayatFilterState.search.trim().toUpperCase();
      const nota = String(t.no_nota || '').toUpperCase();
      const pel = String(t.pelanggan || '').toUpperCase();
      const ket = String(t.keterangan || '').toUpperCase();
      const itemsStr = String(t.items || '').toUpperCase();
      if (!nota.includes(q) && !pel.includes(q) && !ket.includes(q) && !itemsStr.includes(q)) {
        return false;
      }
    }

    return true;
  });
}

function renderRiwayatPage() {
  const container = document.getElementById('riwayat-container');
  if (!container) return;

  const isAdmin = isAdminRole();

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Filter & Aksi Ekspor -->
      <div class="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base sm:text-lg font-black text-slate-800">Riwayat & Arus Kas</h2>
            <p class="text-[11px] text-slate-400">Filter tanggal, rincian nota & rekapan keuangan</p>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="showRekapModal()"
                    class="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center gap-1.5 transition-colors">
              <i data-lucide="pie-chart" class="w-3.5 h-3.5"></i> Rekap
            </button>
            <button type="button" onclick="downloadExcel()"
                    class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-sm transition-colors">
              <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i> Excel
            </button>
          </div>
        </div>

        <!-- Preset Tanggal Cepat -->
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button type="button" onclick="setPresetTanggal('HARI_INI')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 text-[10px] font-bold shrink-0">Hari Ini</button>
          <button type="button" onclick="setPresetTanggal('KEMARIN')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 text-[10px] font-bold shrink-0">Kemarin</button>
          <button type="button" onclick="setPresetTanggal('7_HARI')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 text-[10px] font-bold shrink-0">7 Hari Terakhir</button>
          <button type="button" onclick="setPresetTanggal('BULAN_INI')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 text-[10px] font-bold shrink-0">Bulan Ini</button>
          <button type="button" onclick="setPresetTanggal('SEMUA')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 text-[10px] font-bold shrink-0">Semua Waktu</button>
        </div>

        <!-- Input Filter -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div>
            <label class="block text-[9px] font-bold text-slate-400 uppercase mb-1">Dari Tanggal</label>
            <input type="date" id="filter-tgl-mulai" value="${riwayatFilterState.tglMulai}" onchange="applyRiwayatFilter()"
                   class="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
          </div>
          <div>
            <label class="block text-[9px] font-bold text-slate-400 uppercase mb-1">Sampai Tanggal</label>
            <input type="date" id="filter-tgl-akhir" value="${riwayatFilterState.tglAkhir}" onchange="applyRiwayatFilter()"
                   class="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
          </div>
          <div>
            <label class="block text-[9px] font-bold text-slate-400 uppercase mb-1">Kategori</label>
            <select id="filter-kat-riwayat" onchange="applyRiwayatFilter()"
                    class="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
              <option value="SEMUA" ${riwayatFilterState.kategori === 'SEMUA' ? 'selected' : ''}>Semua Kategori</option>
              <option value="PENJUALAN" ${riwayatFilterState.kategori === 'PENJUALAN' ? 'selected' : ''}>Penjualan</option>
              <option value="PEMBELIAN" ${riwayatFilterState.kategori === 'PEMBELIAN' ? 'selected' : ''}>Pembelian</option>
              <option value="OPERASIONAL" ${riwayatFilterState.kategori === 'OPERASIONAL' ? 'selected' : ''}>Operasional</option>
              <option value="PELUNASAN PIUTANG" ${riwayatFilterState.kategori === 'PELUNASAN PIUTANG' ? 'selected' : ''}>Pelunasan Piutang</option>
              <option value="PELUNASAN UTANG" ${riwayatFilterState.kategori === 'PELUNASAN UTANG' ? 'selected' : ''}>Pelunasan Utang</option>
              <option value="TRANSFER" ${riwayatFilterState.kategori === 'TRANSFER' ? 'selected' : ''}>Transfer Saldo</option>
              <option value="REFUND" ${riwayatFilterState.kategori === 'REFUND' ? 'selected' : ''}>Refund</option>
            </select>
          </div>
          <div>
            <label class="block text-[9px] font-bold text-slate-400 uppercase mb-1">Metode</label>
            <select id="filter-metode-riwayat" onchange="applyRiwayatFilter()"
                    class="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
              <option value="SEMUA" ${riwayatFilterState.metode === 'SEMUA' ? 'selected' : ''}>Semua Metode</option>
              <option value="CASH" ${riwayatFilterState.metode === 'CASH' ? 'selected' : ''}>Cash</option>
              <option value="REKENING" ${riwayatFilterState.metode === 'REKENING' ? 'selected' : ''}>Rekening / QRIS</option>
              <option value="PIUTANG" ${riwayatFilterState.metode === 'PIUTANG' ? 'selected' : ''}>Piutang</option>
              <option value="UTANG" ${riwayatFilterState.metode === 'UTANG' ? 'selected' : ''}>Utang</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 ${isAdmin ? 'sm:grid-cols-3' : ''} gap-2">
          ${isAdmin ? `
            <select id="filter-toko-riwayat" onchange="applyRiwayatFilter()"
                    class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
              <option value="SEMUA" ${riwayatFilterState.toko === 'SEMUA' ? 'selected' : ''}>Semua Toko</option>
              <option value="Muflih Print" ${riwayatFilterState.toko === 'Muflih Print' ? 'selected' : ''}>Muflih Print</option>
              <option value="Vi Printing" ${riwayatFilterState.toko === 'Vi Printing' ? 'selected' : ''}>Vi Printing</option>
              <option value="BLIMI" ${riwayatFilterState.toko === 'BLIMI' ? 'selected' : ''}>BLIMI</option>
            </select>
          ` : ''}
          <div class="relative ${isAdmin ? 'sm:col-span-2' : ''}">
            <i data-lucide="search" class="absolute left-3 top-2.5 w-4 h-4 text-slate-400"></i>
            <input type="text" id="filter-search-riwayat" value="${escapeHtml(riwayatFilterState.search)}" oninput="applyRiwayatFilter()"
                   placeholder="Cari no. nota, pelanggan, barang, atau keterangan..."
                   class="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500">
          </div>
        </div>
      </div>

      <!-- Ringkasan Periode Terfilter -->
      <div id="riwayat-summary-cards" class="grid grid-cols-2 sm:grid-cols-4 gap-2.5"></div>

      <!-- Daftar Transaksi -->
      <div id="riwayat-list-container" class="space-y-2.5"></div>
    </div>
  `;

  updateRiwayatListAndSummary();
  if (window.lucide) lucide.createIcons();
}

function setPresetTanggal(preset) {
  const todayStr = getTodayWITA();
  const baseDate = new Date(todayStr + 'T00:00:00');

  if (preset === 'HARI_INI') {
    riwayatFilterState.tglMulai = todayStr;
    riwayatFilterState.tglAkhir = todayStr;
  } else if (preset === 'KEMARIN') {
    const yest = new Date(baseDate);
    yest.setDate(yest.getDate() - 1);
    const yStr = yest.toISOString().split('T')[0];
    riwayatFilterState.tglMulai = yStr;
    riwayatFilterState.tglAkhir = yStr;
  } else if (preset === '7_HARI') {
    const start = new Date(baseDate);
    start.setDate(start.getDate() - 6);
    riwayatFilterState.tglMulai = start.toISOString().split('T')[0];
    riwayatFilterState.tglAkhir = todayStr;
  } else if (preset === 'BULAN_INI') {
    riwayatFilterState.tglMulai = todayStr.slice(0, 8) + '01';
    riwayatFilterState.tglAkhir = todayStr;
  } else if (preset === 'SEMUA') {
    riwayatFilterState.tglMulai = '';
    riwayatFilterState.tglAkhir = '';
  }

  renderRiwayatPage();
}

function applyRiwayatFilter() {
  riwayatFilterState.tglMulai = document.getElementById('filter-tgl-mulai')?.value || '';
  riwayatFilterState.tglAkhir = document.getElementById('filter-tgl-akhir')?.value || '';
  riwayatFilterState.kategori = document.getElementById('filter-kat-riwayat')?.value || 'SEMUA';
  riwayatFilterState.metode = document.getElementById('filter-metode-riwayat')?.value || 'SEMUA';
  riwayatFilterState.search = document.getElementById('filter-search-riwayat')?.value || '';

  const tokoEl = document.getElementById('filter-toko-riwayat');
  if (tokoEl) riwayatFilterState.toko = tokoEl.value;

  updateRiwayatListAndSummary();
}

function updateRiwayatListAndSummary() {
  const summaryEl = document.getElementById('riwayat-summary-cards');
  const listEl = document.getElementById('riwayat-list-container');
  if (!summaryEl || !listEl) return;

  const list = getFilteredTransactions();

  let totalPenjualan = 0;
  let kasMasuk = 0;
  let kasKeluar = 0;
  let totalPiutang = 0;

  list.forEach(t => {
    const kat = String(t.kat || t.kategori || '').toUpperCase();
    const total = Number(t.total) || 0;
    const bayar = Number(t.dp ?? t.bayar ?? total) || 0;
    const sisa = Number(t.sisa) || 0;

    if (kat === 'PENJUALAN') {
      totalPenjualan += total;
      kasMasuk += bayar;
      if (sisa > 0) totalPiutang += sisa;
    } else if (kat === 'PELUNASAN PIUTANG' || kat === 'PEMASUKAN') {
      kasMasuk += bayar;
    } else if (kat === 'PEMBELIAN' || kat === 'OPERASIONAL' || kat === 'PELUNASAN UTANG' || kat === 'REFUND') {
      kasKeluar += bayar;
    }
  });

  const arusBersih = kasMasuk - kasKeluar;

  summaryEl.innerHTML = `
    <div class="bg-white p-3 rounded-2xl border border-slate-100 shadow-sm">
      <p class="text-[9px] font-bold text-slate-400 uppercase">Omzet Penjualan</p>
      <p class="text-xs sm:text-sm font-black text-blue-600 mt-0.5">${formatRupiah(totalPenjualan)}</p>
    </div>
    <div class="bg-white p-3 rounded-2xl border border-slate-100 shadow-sm">
      <p class="text-[9px] font-bold text-slate-400 uppercase">Kas Masuk</p>
      <p class="text-xs sm:text-sm font-black text-emerald-600 mt-0.5">${formatRupiah(kasMasuk)}</p>
    </div>
    <div class="bg-white p-3 rounded-2xl border border-slate-100 shadow-sm">
      <p class="text-[9px] font-bold text-slate-400 uppercase">Kas Keluar</p>
      <p class="text-xs sm:text-sm font-black text-rose-600 mt-0.5">${formatRupiah(kasKeluar)}</p>
    </div>
    <div class="bg-white p-3 rounded-2xl border border-slate-100 shadow-sm">
      <p class="text-[9px] font-bold text-slate-400 uppercase">Surplus / Sisa Piutang</p>
      <p class="text-xs sm:text-sm font-black ${arusBersih >= 0 ? 'text-slate-800' : 'text-rose-600'} mt-0.5">${formatRupiah(arusBersih)}</p>
      ${totalPiutang > 0 ? `<p class="text-[9px] font-bold text-amber-600">Piutang: ${formatRupiah(totalPiutang)}</p>` : ''}
    </div>
  `;

  if (list.length === 0) {
    listEl.innerHTML = `
      <div class="bg-white rounded-3xl p-10 text-center border border-slate-100 space-y-2">
        <i data-lucide="inbox" class="w-8 h-8 text-slate-300 mx-auto"></i>
        <p class="text-xs font-bold text-slate-400">Tidak ada transaksi pada filter ini.</p>
      </div>
    `;
    if (window.lucide) lucide.createIcons();
    return;
  }

  listEl.innerHTML = list.map(t => {
    const kat = String(t.kat || t.kategori || 'TRANSAKSI').toUpperCase();
    const status = String(t.status || 'LUNAS').toUpperCase();
    const metode = String(t.metode || 'CASH').toUpperCase();
    const total = Number(t.total) || 0;
    const sisa = Number(t.sisa) || 0;
    const items = parseTransactionItems(t);
    const itemPreview = items.length > 0
      ? items.map(i => `${i.nama} (${i.qty})`).join(', ')
      : (t.keterangan || '-');

    let badgeKat = 'bg-slate-100 text-slate-700';
    let amountColor = 'text-slate-800';
    let prefixSign = '';

    if (kat === 'PENJUALAN' || kat === 'PELUNASAN PIUTANG') {
      badgeKat = 'bg-blue-50 text-blue-700';
      amountColor = 'text-emerald-600';
      prefixSign = '+';
    } else if (kat === 'PEMBELIAN' || kat === 'OPERASIONAL' || kat === 'PELUNASAN UTANG' || kat === 'REFUND') {
      badgeKat = 'bg-rose-50 text-rose-700';
      amountColor = 'text-rose-600';
      prefixSign = '-';
    } else if (kat === 'TRANSFER') {
      badgeKat = 'bg-indigo-50 text-indigo-700';
      amountColor = 'text-indigo-600';
    }

    return `
      <div onclick="showDetail(${t.id})"
           class="bg-white hover:bg-slate-50/80 rounded-2xl p-3.5 shadow-sm border border-slate-100 cursor-pointer transition-all active:scale-[0.99]">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[9px] font-black px-2 py-0.5 rounded-md ${badgeKat}">${escapeHtml(kat)}</span>
              <span class="text-[10px] font-mono text-slate-400">${escapeHtml(t.no_nota || '#' + t.id)}</span>
              ${isAdminRole() && t.toko ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">${escapeHtml(t.toko)}</span>` : ''}
            </div>
            <p class="font-black text-slate-800 text-xs sm:text-sm uppercase mt-1 truncate">${escapeHtml(t.pelanggan || 'UMUM')}</p>
            <p class="text-[11px] text-slate-500 truncate mt-0.5">${escapeHtml(itemPreview)}</p>
          </div>

          <div class="text-right shrink-0">
            <p class="font-black text-xs sm:text-sm ${amountColor}">${prefixSign}${formatRupiah(total)}</p>
            <div class="flex items-center justify-end gap-1 mt-1">
              <span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${escapeHtml(metode)}</span>
              <span class="text-[9px] font-black px-1.5 py-0.5 rounded ${status === 'LUNAS' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">
                ${status === 'LUNAS' ? 'LUNAS' : `SISA ${formatRupiah(sisa)}`}
              </span>
            </div>
            <p class="text-[9px] text-slate-400 mt-1">${formatTanggalIndo(t.tanggal)} ${t.jam ? '• ' + escapeHtml(t.jam) : ''}</p>
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (window.lucide) lucide.createIcons();
}

// ==========================================
// DETAIL TRANSAKSI, PELUNASAN, CETAK & SHARE NOTA
// ==========================================
function showDetail(trxId) {
  const trx = allTransactions.find(t => t.id === trxId);
  if (!trx) return;

  currentSelectedDetailTrx = trx;
  const kat = String(trx.kat || trx.kategori || '').toUpperCase();
  const isPenjualan = kat === 'PENJUALAN';
  const isPembelian = kat === 'PEMBELIAN';
  const status = String(trx.status || 'LUNAS').toUpperCase();
  const total = Number(trx.total) || 0;
  const dp = Number(trx.dp ?? total) || 0;
  const sisa = Number(trx.sisa) || Math.max(0, total - dp);
  const items = parseTransactionItems(trx);

  const itemsHtml = items.length > 0
    ? items.map((item, i) => `
        <div class="py-2 border-b border-slate-100 last:border-0 flex justify-between items-start gap-2 text-xs">
          <div>
            <p class="font-bold text-slate-800 uppercase">${i + 1}. ${escapeHtml(item.nama)}</p>
            <p class="text-[11px] text-slate-500">${item.qty} x ${formatRupiah(item.harga)} ${item.catatan ? `• ${escapeHtml(item.catatan)}` : ''}</p>
          </div>
          <span class="font-bold text-slate-800 shrink-0">${formatRupiah(item.subtotal)}</span>
        </div>
      `).join('')
    : `<p class="text-xs text-slate-500 py-2">${escapeHtml(trx.keterangan || 'Tidak ada rincian item.')}</p>`;

  const html = `
    <div class="flex justify-between items-start mb-4">
      <div>
        <span class="text-[10px] font-black px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 uppercase">${escapeHtml(kat)}</span>
        <h3 class="text-base sm:text-lg font-black text-slate-800 mt-1">${escapeHtml(trx.no_nota || 'Nota #' + trx.id)}</h3>
        <p class="text-xs text-slate-400">${formatTanggalIndo(trx.tanggal)} ${trx.jam ? '• ' + escapeHtml(trx.jam) + ' WITA' : ''} • ${escapeHtml(trx.toko || '')}</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <!-- Info Pelanggan & Status -->
    <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 grid grid-cols-2 gap-2 text-xs mb-4">
      <div>
        <p class="text-[10px] font-bold text-slate-400 uppercase">${isPembelian ? 'Supplier' : 'Pelanggan'}</p>
        <p class="font-black text-slate-800 uppercase">${escapeHtml(trx.pelanggan || 'UMUM')}</p>
      </div>
      <div class="text-right">
        <p class="text-[10px] font-bold text-slate-400 uppercase">Status & Metode</p>
        <p class="font-black ${status === 'LUNAS' ? 'text-emerald-600' : 'text-amber-600'}">${escapeHtml(status)} (${escapeHtml(trx.metode || 'CASH')})</p>
      </div>
    </div>

    <!-- Rincian Item -->
    <div class="mb-4">
      <p class="text-[10px] font-black uppercase text-slate-400 mb-1">Rincian Item</p>
      <div class="px-3.5 py-1 rounded-2xl border border-slate-100 bg-white">
        ${itemsHtml}
      </div>
    </div>

    ${trx.keterangan ? `
      <div class="mb-4 p-3 rounded-xl bg-amber-50/60 border border-amber-100 text-xs text-slate-700">
        <span class="font-bold text-amber-800">Catatan:</span> ${escapeHtml(trx.keterangan)}
      </div>
    ` : ''}

    <!-- Ringkasan Nominal -->
    <div class="p-3.5 rounded-2xl bg-slate-900 text-white space-y-1.5 text-xs mb-4">
      <div class="flex justify-between text-slate-300">
        <span>Total Tagihan</span>
        <span class="font-bold text-white">${formatRupiah(total)}</span>
      </div>
      <div class="flex justify-between text-slate-300">
        <span>Sudah Dibayar / DP</span>
        <span class="font-bold text-emerald-400">${formatRupiah(dp)}</span>
      </div>
      ${sisa > 0 ? `
        <div class="flex justify-between pt-1.5 border-t border-slate-700 font-black text-amber-400 text-sm">
          <span>Sisa Tagihan</span>
          <span>${formatRupiah(sisa)}</span>
        </div>
      ` : ''}
    </div>

    <!-- Tombol Pelunasan Cepat jika masih ada sisa -->
    ${sisa > 0 && (isPenjualan || isPembelian) ? `
      <button onclick="openSingleSettlementModal(${trx.id})"
              class="w-full mb-3 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider shadow-md flex items-center justify-center gap-2">
        <i data-lucide="badge-check" class="w-4 h-4"></i> Lunasi / Cicil Sisa (${formatRupiah(sisa)})
      </button>
    ` : ''}

    <!-- Tombol Cetak, Share JPG, Refund, Batal & Hapus -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <button onclick="printNota(${trx.id})"
              class="p-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] flex flex-col items-center gap-1">
        <i data-lucide="printer" class="w-4 h-4"></i> Cetak Nota
      </button>
      <button onclick="shareNotaJPG(${trx.id})"
              class="p-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] flex flex-col items-center gap-1">
        <i data-lucide="image" class="w-4 h-4"></i> Nota JPG
      </button>
      ${isPenjualan ? `
        <button onclick="openRefundModal(${trx.id})"
                class="p-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold text-[11px] flex flex-col items-center gap-1">
          <i data-lucide="undo-2" class="w-4 h-4"></i> Refund
        </button>
      ` : `
        <button onclick="batalkanTransaksi(${trx.id})"
                class="p-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold text-[11px] flex flex-col items-center gap-1">
          <i data-lucide="ban" class="w-4 h-4"></i> Batalkan
        </button>
      `}
      <button onclick="hapusTransaksiPermanen(${trx.id})"
              class="p-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] flex flex-col items-center gap-1">
        <i data-lucide="trash-2" class="w-4 h-4"></i> Hapus
      </button>
    </div>
  `;

  openGeneralModal(html);
}

function openSingleSettlementModal(trxId) {
  const trx = allTransactions.find(t => t.id === trxId);
  if (!trx) return;

  const sisa = Number(trx.sisa) || Math.max(0, (Number(trx.total) || 0) - (Number(trx.dp) || 0));
  const isPenjualan = String(trx.kat || '').toUpperCase() === 'PENJUALAN';

  const html = `
    <div class="flex justify-between items-center mb-4">
      <div>
        <h3 class="text-lg font-black text-slate-800">${isPenjualan ? 'Pelunasan Piutang' : 'Pelunasan Utang'}</h3>
        <p class="text-xs text-slate-400">${escapeHtml(trx.no_nota || '#' + trx.id)} • ${escapeHtml(trx.pelanggan || 'UMUM')}</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <div class="space-y-3">
      <div class="p-3 rounded-2xl bg-amber-50 border border-amber-100 flex justify-between items-center">
        <span class="text-xs font-bold text-amber-800">Sisa Tagihan</span>
        <span class="text-base font-black text-amber-900">${formatRupiah(sisa)}</span>
      </div>

      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">NOMINAL PEMBAYARAN</label>
        <input type="number" id="single-settle-nominal" value="${sisa}" max="${sisa}" min="1"
               class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-black text-emerald-700 outline-none focus:ring-2 focus:ring-emerald-500">
      </div>

      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">METODE PEMBAYARAN</label>
        <select id="single-settle-metode" class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-bold bg-white outline-none">
          <option value="CASH">CASH / TUNAI</option>
          <option value="REKENING">REKENING / TRANSFER / QRIS</option>
        </select>
      </div>

      <div class="pt-2 flex gap-2">
        <button onclick="showDetail(${trx.id})" class="flex-1 py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100">Kembali</button>
        <button onclick="prosesSingleSettlement(${trx.id})" class="flex-1 py-2.5 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700">Simpan Pelunasan</button>
      </div>
    </div>
  `;
  openGeneralModal(html);
}

async function prosesSingleSettlement(trxId) {
  const trx = allTransactions.find(t => t.id === trxId);
  if (!trx) return;

  const nominal = Number(document.getElementById('single-settle-nominal')?.value) || 0;
  const metode = document.getElementById('single-settle-metode')?.value || 'CASH';
  const total = Number(trx.total) || 0;
  const dpLama = Number(trx.dp) || 0;
  const sisaLama = Number(trx.sisa) || Math.max(0, total - dpLama);

  if (nominal <= 0 || nominal > sisaLama) {
    Swal.fire('Nominal Tidak Valid', `Masukkan nominal antara Rp 1 hingga ${formatRupiah(sisaLama)}.`, 'warning');
    return;
  }

  const isPenjualan = String(trx.kat || '').toUpperCase() === 'PENJUALAN';
  const dpBaru = dpLama + nominal;
  const sisaBaru = Math.max(0, total - dpBaru);
  const statusBaru = sisaBaru === 0 ? 'LUNAS' : 'BELUM LUNAS';

  showLoading(true);
  try {
    await safeUpdateTransaksi(trx.id, {
      dp: dpBaru,
      sisa: sisaBaru,
      status: statusBaru
    });

    await safeInsertTransaksi({
      no_nota: generateNoNota(isPenjualan ? 'PIU' : 'UTG'),
      tanggal: getTodayWITA(),
      jam: getNowTimeWITA(),
      kat: isPenjualan ? 'Pelunasan Piutang' : 'Pelunasan Utang',
      toko: trx.toko || getActiveShop(),
      pelanggan: trx.pelanggan || 'UMUM',
      items: '[]',
      subtotal: nominal,
      diskon: 0,
      total: nominal,
      dp: nominal,
      sisa: 0,
      metode,
      status: 'LUNAS',
      keterangan: `${statusBaru === 'LUNAS' ? 'Pelunasan' : 'Cicilan'} Nota ${trx.no_nota || '#' + trx.id}`
    });

    closeGeneralModal();
    await fetchAllData(false);
    showLoading(false);

    Swal.fire({
      icon: 'success',
      title: statusBaru === 'LUNAS' ? 'Tagihan Lunas!' : 'Cicilan Tercatat',
      timer: 1400,
      showConfirmButton: false
    });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Menyimpan Pelunasan', err.message, 'error');
  }
}

// ==========================================
// RENDER NOTA THERMAL & SHARE JPG
// ==========================================
function buildNotaHtml(trx) {
  const tokoName = trx.toko || getActiveShop() || 'MUFLIH PRINT';
  let alamatToko = getActiveShopAddress();
  if (!alamatToko || alamatToko === 'Akses Penuh') {
    if (tokoName === 'Muflih Print') alamatToko = 'Jl. Barawaja No. 19, Makassar';
    else if (tokoName === 'Vi Printing') alamatToko = 'Jl. Rappokalling Raya, Makassar';
    else if (tokoName === 'BLIMI') alamatToko = 'Jl. Kumala No. 05, Makassar';
    else alamatToko = 'Makassar, Sulawesi Selatan';
  }

  const items = parseTransactionItems(trx);
  const subtotal = Number(trx.subtotal ?? trx.total ?? 0);
  const diskon = Number(trx.diskon ?? 0);
  const total = Number(trx.total ?? 0);
  const dp = Number(trx.dp ?? total);
  const sisa = Number(trx.sisa ?? Math.max(0, total - dp));
  const status = String(trx.status || 'LUNAS').toUpperCase();

  return `
    <div style="width:360px; padding:18px; background:#ffffff; color:#0f172a; font-family:'Courier New', Courier, monospace; font-size:12px; line-height:1.4; border:1px solid #e2e8f0;">
      <div style="text-align:center; border-bottom:1px dashed #64748b; padding-bottom:10px; margin-bottom:10px;">
        <div style="font-size:17px; font-weight:900; letter-spacing:0.5px; text-transform:uppercase;">${escapeHtml(tokoName)}</div>
        <div style="font-size:10px; color:#475569; margin-top:2px;">${escapeHtml(alamatToko)}</div>
      </div>

      <div style="font-size:11px; margin-bottom:10px;">
        <div style="display:flex; justify-content:space-between;">
          <span>Nota:</span>
          <strong>${escapeHtml(trx.no_nota || '#' + trx.id)}</strong>
        </div>
        <div style="display:flex; justify-content:space-between;">
          <span>Waktu:</span>
          <span>${formatTanggalIndo(trx.tanggal)} ${escapeHtml(trx.jam || '')} WITA</span>
        </div>
        <div style="display:flex; justify-content:space-between;">
          <span>Pelanggan:</span>
          <strong style="text-transform:uppercase;">${escapeHtml(trx.pelanggan || 'UMUM')}</strong>
        </div>
        <div style="display:flex; justify-content:space-between;">
          <span>Metode:</span>
          <span>${escapeHtml(trx.metode || 'CASH')} (${escapeHtml(status)})</span>
        </div>
      </div>

      <div style="border-top:1px dashed #64748b; border-bottom:1px dashed #64748b; padding:8px 0; margin-bottom:10px;">
        ${items.length > 0 ? items.map(item => `
          <div style="margin-bottom:6px;">
            <div style="font-weight:bold; text-transform:uppercase;">${escapeHtml(item.nama)}</div>
            <div style="display:flex; justify-content:space-between; font-size:11px; color:#334155;">
              <span>${item.qty} x ${formatRupiah(item.harga)}</span>
              <strong>${formatRupiah(item.subtotal)}</strong>
            </div>
            ${item.catatan ? `<div style="font-size:10px; color:#64748b;">Ket: ${escapeHtml(item.catatan)}</div>` : ''}
          </div>
        `).join('') : `<div>${escapeHtml(trx.keterangan || 'Transaksi')}</div>`}
      </div>

      <div style="font-size:11px;">
        <div style="display:flex; justify-content:space-between;">
          <span>Subtotal</span>
          <span>${formatRupiah(subtotal)}</span>
        </div>
        ${diskon > 0 ? `
          <div style="display:flex; justify-content:space-between;">
            <span>Diskon</span>
            <span>-${formatRupiah(diskon)}</span>
          </div>
        ` : ''}
        <div style="display:flex; justify-content:space-between; font-size:14px; font-weight:900; border-top:1px solid #0f172a; padding-top:4px; margin-top:4px;">
          <span>TOTAL</span>
          <span>${formatRupiah(total)}</span>
        </div>
        <div style="display:flex; justify-content:space-between; margin-top:4px;">
          <span>Dibayar / DP</span>
          <span>${formatRupiah(dp)}</span>
        </div>
        ${sisa > 0 ? `
          <div style="display:flex; justify-content:space-between; font-weight:bold;">
            <span>Sisa Tagihan</span>
            <span>${formatRupiah(sisa)}</span>
          </div>
        ` : ''}
      </div>

      ${trx.keterangan ? `
        <div style="margin-top:8px; padding-top:6px; border-top:1px dotted #94a3b8; font-size:10px; color:#475569;">
          Catatan: ${escapeHtml(trx.keterangan)}
        </div>
      ` : ''}

      <div style="text-align:center; margin-top:14px; padding-top:8px; border-top:1px dashed #64748b; font-size:10px; color:#475569;">
        Terima kasih atas kepercayaan Anda!
      </div>
    </div>
  `;
}

function printNota(trxOrId) {
  const trx = typeof trxOrId === 'object' ? trxOrId : allTransactions.find(t => t.id === trxOrId);
  if (!trx) return;

  const printArea = document.getElementById('printArea');
  if (!printArea) return;

  printArea.innerHTML = buildNotaHtml(trx);
  printArea.classList.remove('hidden');

  setTimeout(() => {
    window.print();
    printArea.classList.add('hidden');
  }, 150);
}

async function shareNotaJPG(trxOrId) {
  const trx = typeof trxOrId === 'object' ? trxOrId : allTransactions.find(t => t.id === trxOrId);
  if (!trx) return;

  const printArea = document.getElementById('printArea');
  if (!printArea || typeof domtoimage === 'undefined') {
    Swal.fire('Fitur Tidak Tersedia', 'Modul generator gambar nota belum termuat.', 'error');
    return;
  }

  showLoading(true);
  try {
    printArea.innerHTML = buildNotaHtml(trx);
    printArea.classList.remove('hidden');
    printArea.style.left = '0px';
    printArea.style.zIndex = '-10';

    const targetNode = printArea.firstElementChild;
    const dataUrl = await domtoimage.toJpeg(targetNode, {
      quality: 0.95,
      bgcolor: '#ffffff',
      width: targetNode.offsetWidth,
      height: targetNode.offsetHeight
    });

    printArea.style.left = '-9999px';
    printArea.classList.add('hidden');
    showLoading(false);

    const fileName = `Nota-${trx.no_nota || trx.id}.jpg`;

    // Coba Web Share API jika didukung perangkat mobile, jika tidak tampilkan preview + unduh
    if (navigator.canShare && window.fetch) {
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], fileName, { type: 'image/jpeg' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: fileName,
          text: `Nota Transaksi ${trx.no_nota || '#' + trx.id}`
        });
        return;
      }
    }

    const link = document.createElement('a');
    link.download = fileName;
    link.href = dataUrl;
    link.click();

    Swal.fire({
      icon: 'success',
      title: 'Nota JPG Diunduh',
      text: fileName,
      timer: 1400,
      showConfirmButton: false
    });
  } catch (err) {
    printArea.style.left = '-9999px';
    printArea.classList.add('hidden');
    showLoading(false);
    console.error('Error shareNotaJPG:', err);
    Swal.fire('Gagal Membuat Gambar Nota', err.message || 'Terjadi kesalahan.', 'error');
  }
}

// ==========================================
// MODAL REKAPAN RINGKAS
// ==========================================
function showRekapModal() {
  const list = getFilteredTransactions();
  const byKat = {};
  const byMetode = { CASH: 0, REKENING: 0 };

  list.forEach(t => {
    const kat = String(t.kat || 'LAINNYA').toUpperCase();
    const metode = String(t.metode || 'CASH').toUpperCase();
    const total = Number(t.total) || 0;
    const bayar = Number(t.dp ?? total) || 0;

    if (!byKat[kat]) byKat[kat] = { count: 0, total: 0 };
    byKat[kat].count += 1;
    byKat[kat].total += total;

    const isMasuk = kat === 'PENJUALAN' || kat === 'PELUNASAN PIUTANG' || kat === 'PEMASUKAN';
    const isKeluar = kat === 'PEMBELIAN' || kat === 'OPERASIONAL' || kat === 'PELUNASAN UTANG' || kat === 'REFUND';
    const sign = isMasuk ? 1 : (isKeluar ? -1 : 0);

    if (sign !== 0) {
      if (metode.includes('REK') || metode.includes('TRANSFER') || metode.includes('QRIS')) {
        byMetode.REKENING += sign * bayar;
      } else {
        byMetode.CASH += sign * bayar;
      }
    }
  });

  const rowsKat = Object.keys(byKat).map(k => `
    <div class="flex justify-between items-center py-2 border-b border-slate-100 last:border-0 text-xs">
      <div>
        <p class="font-bold text-slate-800">${escapeHtml(k)}</p>
        <p class="text-[10px] text-slate-400">${byKat[k].count} transaksi</p>
      </div>
      <span class="font-black text-slate-800">${formatRupiah(byKat[k].total)}</span>
    </div>
  `).join('');

  const html = `
    <div class="flex justify-between items-center mb-4">
      <div>
        <h3 class="text-lg font-black text-slate-800">Rekapan Keuangan</h3>
        <p class="text-xs text-slate-400">Periode: ${riwayatFilterState.tglMulai || 'Awal'} s/d ${riwayatFilterState.tglAkhir || 'Sekarang'}</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <div class="space-y-4">
      <div class="grid grid-cols-2 gap-2.5">
        <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-100">
          <p class="text-[10px] font-bold text-emerald-700 uppercase">Mutasi Bersih Cash</p>
          <p class="text-sm font-black text-emerald-950 mt-0.5">${formatRupiah(byMetode.CASH)}</p>
        </div>
        <div class="p-3 rounded-2xl bg-blue-50 border border-blue-100">
          <p class="text-[10px] font-bold text-blue-700 uppercase">Mutasi Bersih Rekening</p>
          <p class="text-sm font-black text-blue-950 mt-0.5">${formatRupiah(byMetode.REKENING)}</p>
        </div>
      </div>

      <div>
        <p class="text-[10px] font-black uppercase text-slate-400 mb-1">Rincian Per Kategori</p>
        <div class="px-3.5 py-1 rounded-2xl border border-slate-100 bg-slate-50/50">
          ${rowsKat || '<p class="text-xs text-slate-400 py-4 text-center">Belum ada data.</p>'}
        </div>
      </div>

      <button onclick="downloadExcel()" class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2">
        <i data-lucide="file-spreadsheet" class="w-4 h-4"></i> Unduh Laporan Excel (.xlsx)
      </button>
    </div>
  `;
  openGeneralModal(html);
}

// ==========================================
// EKSPOR LAPORAN EXCEL (.XLSX)
// ==========================================
async function downloadExcel() {
  const list = getFilteredTransactions();
  if (list.length === 0) {
    Swal.fire('Data Kosong', 'Tidak ada transaksi yang dapat diekspor.', 'info');
    return;
  }

  if (typeof ExcelJS === 'undefined' || typeof saveAs === 'undefined') {
    Swal.fire('Library Belum Siap', 'Modul ExcelJS belum termuat.', 'error');
    return;
  }

  showLoading(true);
  try {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Laporan Transaksi');

    sheet.columns = [
      { header: 'No', key: 'no', width: 6 },
      { header: 'Tanggal', key: 'tanggal', width: 14 },
      { header: 'Jam', key: 'jam', width: 10 },
      { header: 'No. Nota', key: 'no_nota', width: 20 },
      { header: 'Toko', key: 'toko', width: 16 },
      { header: 'Kategori', key: 'kat', width: 18 },
      { header: 'Pelanggan / Supplier', key: 'pelanggan', width: 24 },
      { header: 'Rincian Item / Keterangan', key: 'rincian', width: 38 },
      { header: 'Metode', key: 'metode', width: 14 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Total (Rp)', key: 'total', width: 16 },
      { header: 'Dibayar / DP (Rp)', key: 'dp', width: 16 },
      { header: 'Sisa (Rp)', key: 'sisa', width: 16 }
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2563EB' }
    };

    list.forEach((t, idx) => {
      const items = parseTransactionItems(t);
      const itemStr = items.length > 0
        ? items.map(i => `${i.nama} x${i.qty}`).join('; ')
        : (t.keterangan || '-');

      sheet.addRow({
        no: idx + 1,
        tanggal: String(t.tanggal || '').split('T')[0],
        jam: t.jam || '',
        no_nota: t.no_nota || `#${t.id}`,
        toko: t.toko || '',
        kat: t.kat || '',
        pelanggan: t.pelanggan || 'UMUM',
        rincian: itemStr,
        metode: t.metode || 'CASH',
        status: t.status || 'LUNAS',
        total: Number(t.total) || 0,
        dp: Number(t.dp ?? t.total ?? 0) || 0,
        sisa: Number(t.sisa) || 0
      });
    });

    ['K', 'L', 'M'].forEach(col => {
      sheet.getColumn(col).numFmt = '#,##0';
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const fileName = `Laporan-Kasir-${getActiveShop().replace(/\s+/g, '-')}-${getTodayWITA()}.xlsx`;
    saveAs(blob, fileName);

    showLoading(false);
    Swal.fire({ icon: 'success', title: 'Excel Diunduh', text: fileName, timer: 1400, showConfirmButton: false });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Ekspor Excel', err.message, 'error');
  }
}