// ==========================================
// KEUANGAN: MULTI-PIUTANG, MULTI-UTANG, TRANSFER, PENDING & BATAL
// ==========================================

function getUnpaidTransactions(kategoriTarget = 'PENJUALAN') {
  const shopName = getActiveShop();
  const isAdmin = isAdminRole();

  return allTransactions.filter(t => {
    const status = String(t.status || '').toUpperCase();
    if (status === 'BATAL' || status === 'PENDING' || status === 'ONLINE' || status === 'LUNAS') return false;

    const kat = String(t.kat || t.kategori || '').toUpperCase();
    if (kat !== kategoriTarget) return false;

    const tokoTrx = String(t.toko || '').trim();
    if (!isAdmin && tokoTrx && tokoTrx.toLowerCase() !== shopName.toLowerCase()) return false;

    const total = Number(t.total) || 0;
    const dp = Number(t.dp) || 0;
    const sisa = Number(t.sisa) || Math.max(0, total - dp);
    return sisa > 0 || status === 'BELUM LUNAS';
  });
}

// ==========================================
// 1. MULTI-PIUTANG PELANGGAN
// ==========================================
function showMultiPiutangModal() {
  const list = getUnpaidTransactions('PENJUALAN');
  const customers = [...new Set(list.map(t => String(t.pelanggan || 'UMUM').toUpperCase()))].sort();

  const html = `
    <div class="flex justify-between items-center mb-4">
      <div>
        <h3 class="text-lg font-black text-slate-800">Piutang Pelanggan</h3>
        <p class="text-xs text-slate-400">Pilih satu atau beberapa nota untuk pelunasan sekaligus</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <div class="space-y-3">
      <select id="filter-pelanggan-piutang" onchange="filterMultiPiutangList()"
              class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
        <option value="">Semua Pelanggan (${list.length} Nota)</option>
        ${customers.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
      </select>

      <div id="multi-piutang-list" class="space-y-2 max-h-[260px] overflow-y-auto pr-1"></div>

      <div class="p-3 rounded-2xl bg-amber-50 border border-amber-100 flex justify-between items-center">
        <span class="text-xs font-bold text-amber-900">Total Nota Dipilih</span>
        <span id="multi-piutang-selected-total" class="text-base font-black text-amber-700">Rp 0</span>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Nominal Bayar (Rp)</label>
          <input type="number" id="multi-piutang-bayar" min="0" value="0"
                 class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-black text-emerald-700 outline-none">
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Metode Terima</label>
          <select id="multi-piutang-metode" class="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-bold bg-white outline-none">
            <option value="CASH">CASH / TUNAI</option>
            <option value="REKENING">REKENING / TRANSFER / QRIS</option>
          </select>
        </div>
      </div>

      <button type="button" onclick="prosesMultiPiutang()"
              class="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs uppercase tracking-wider shadow-md">
        Simpan Pelunasan Piutang
      </button>
    </div>
  `;

  openGeneralModal(html);
  filterMultiPiutangList();
}

function filterMultiPiutangList() {
  const container = document.getElementById('multi-piutang-list');
  const filterPel = document.getElementById('filter-pelanggan-piutang')?.value || '';
  if (!container) return;

  const list = getUnpaidTransactions('PENJUALAN').filter(t => {
    if (!filterPel) return true;
    return String(t.pelanggan || 'UMUM').toUpperCase() === filterPel;
  });

  if (list.length === 0) {
    container.innerHTML = `<p class="text-center text-xs text-slate-400 py-8">Tidak ada piutang yang belum lunas.</p>`;
    calcMultiPiutangTotal();
    return;
  }

  container.innerHTML = list.map(t => {
    const total = Number(t.total) || 0;
    const dp = Number(t.dp) || 0;
    const sisa = Number(t.sisa) || Math.max(0, total - dp);
    return `
      <label class="p-3 rounded-xl border border-slate-200 bg-white hover:bg-amber-50/40 flex items-center justify-between gap-2.5 cursor-pointer">
        <div class="flex items-center gap-2.5 min-w-0">
          <input type="checkbox" class="chk-multi-piutang w-4 h-4 text-amber-600 rounded"
                 data-id="${t.id}" data-sisa="${sisa}" onchange="calcMultiPiutangTotal()">
          <div class="min-w-0">
            <p class="text-xs font-black text-slate-800 uppercase truncate">${escapeHtml(t.pelanggan || 'UMUM')}</p>
            <p class="text-[10px] text-slate-400">${escapeHtml(t.no_nota || '#' + t.id)} • ${formatTanggalIndo(t.tanggal)}</p>
          </div>
        </div>
        <div class="text-right shrink-0">
          <p class="text-xs font-black text-amber-600">${formatRupiah(sisa)}</p>
          <p class="text-[9px] text-slate-400">Total: ${formatRupiah(total)}</p>
        </div>
      </label>
    `;
  }).join('');

  calcMultiPiutangTotal();
}

function calcMultiPiutangTotal() {
  const checkboxes = document.querySelectorAll('.chk-multi-piutang:checked');
  let sum = 0;
  checkboxes.forEach(cb => {
    sum += Number(cb.getAttribute('data-sisa')) || 0;
  });

  const totalEl = document.getElementById('multi-piutang-selected-total');
  const bayarInput = document.getElementById('multi-piutang-bayar');
  if (totalEl) totalEl.textContent = formatRupiah(sum);
  if (bayarInput) bayarInput.value = sum;
}

async function prosesMultiPiutang() {
  const checked = Array.from(document.querySelectorAll('.chk-multi-piutang:checked'));
  if (checked.length === 0) {
    Swal.fire('Pilih Nota', 'Centang minimal satu nota piutang terlebih dahulu.', 'warning');
    return;
  }

  let danaTersedia = Number(document.getElementById('multi-piutang-bayar')?.value) || 0;
  const metode = document.getElementById('multi-piutang-metode')?.value || 'CASH';

  if (danaTersedia <= 0) {
    Swal.fire('Nominal Kosong', 'Masukkan nominal pembayaran lebih dari 0.', 'warning');
    return;
  }

  showLoading(true);
  try {
    let totalTerbayar = 0;
    const notaList = [];
    const pelangganSet = new Set();

    for (const cb of checked) {
      if (danaTersedia <= 0) break;
      const id = Number(cb.getAttribute('data-id'));
      const trx = allTransactions.find(t => t.id === id);
      if (!trx) continue;

      const total = Number(trx.total) || 0;
      const dpLama = Number(trx.dp) || 0;
      const sisaLama = Number(trx.sisa) || Math.max(0, total - dpLama);
      const bayarNotaIni = Math.min(danaTersedia, sisaLama);

      const dpBaru = dpLama + bayarNotaIni;
      const sisaBaru = Math.max(0, total - dpBaru);
      const statusBaru = sisaBaru === 0 ? 'LUNAS' : 'BELUM LUNAS';

      await safeUpdateTransaksi(trx.id, {
        dp: dpBaru,
        sisa: sisaBaru,
        status: statusBaru
      });

      danaTersedia -= bayarNotaIni;
      totalTerbayar += bayarNotaIni;
      notaList.push(trx.no_nota || `#${trx.id}`);
      pelangganSet.add(trx.pelanggan || 'UMUM');
    }

    const namaPelanggan = pelangganSet.size === 1 ? [...pelangganSet][0] : 'MULTI PELANGGAN';

    await safeInsertTransaksi({
      no_nota: generateNoNota('PIU'),
      tanggal: getTodayWITA(),
      jam: getNowTimeWITA(),
      kat: 'Pelunasan Piutang',
      toko: getActiveShop(),
      pelanggan: namaPelanggan,
      items: '[]',
      subtotal: totalTerbayar,
      diskon: 0,
      total: totalTerbayar,
      dp: totalTerbayar,
      sisa: 0,
      metode,
      status: 'LUNAS',
      keterangan: `Pelunasan Piutang (${notaList.join(', ')})`
    });

    closeGeneralModal();
    await fetchAllData(false);
    showLoading(false);

    Swal.fire({
      icon: 'success',
      title: 'Pelunasan Piutang Berhasil',
      text: `Total diterima: ${formatRupiah(totalTerbayar)}`,
      timer: 1500,
      showConfirmButton: false
    });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Proses Piutang', err.message, 'error');
  }
}

// ==========================================
// 2. MULTI-UTANG SUPPLIER
// ==========================================
function showMultiUtangModal() {
  const list = getUnpaidTransactions('PEMBELIAN');
  const suppliers = [...new Set(list.map(t => String(t.pelanggan || 'SUPPLIER UMUM').toUpperCase()))].sort();

  const html = `
    <div class="flex justify-between items-center mb-4">
      <div>
        <h3 class="text-lg font-black text-slate-800">Utang Supplier</h3>
        <p class="text-xs text-slate-400">Pilih tagihan pembelian untuk dibayarkan</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <div class="space-y-3">
      <select id="filter-supplier-utang" onchange="filterMultiUtangList()"
              class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
        <option value="">Semua Supplier (${list.length} Tagihan)</option>
        ${suppliers.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
      </select>

      <div id="multi-utang-list" class="space-y-2 max-h-[260px] overflow-y-auto pr-1"></div>

      <div class="p-3 rounded-2xl bg-rose-50 border border-rose-100 flex justify-between items-center">
        <span class="text-xs font-bold text-rose-900">Total Tagihan Dipilih</span>
        <span id="multi-utang-selected-total" class="text-base font-black text-rose-700">Rp 0</span>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Nominal Bayar (Rp)</label>
          <input type="number" id="multi-utang-bayar" min="0" value="0"
                 class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-black text-rose-700 outline-none">
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Sumber Dana</label>
          <select id="multi-utang-metode" class="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-bold bg-white outline-none">
            <option value="CASH">CASH / TUNAI</option>
            <option value="REKENING">REKENING / TRANSFER</option>
          </select>
        </div>
      </div>

      <button type="button" onclick="prosesMultiUtang()"
              class="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider shadow-md">
        Simpan Pembayaran Utang
      </button>
    </div>
  `;

  openGeneralModal(html);
  filterMultiUtangList();
}

function filterMultiUtangList() {
  const container = document.getElementById('multi-utang-list');
  const filterSup = document.getElementById('filter-supplier-utang')?.value || '';
  if (!container) return;

  const list = getUnpaidTransactions('PEMBELIAN').filter(t => {
    if (!filterSup) return true;
    return String(t.pelanggan || 'SUPPLIER UMUM').toUpperCase() === filterSup;
  });

  if (list.length === 0) {
    container.innerHTML = `<p class="text-center text-xs text-slate-400 py-8">Tidak ada utang pembelian yang belum lunas.</p>`;
    calcMultiUtangTotal();
    return;
  }

  container.innerHTML = list.map(t => {
    const total = Number(t.total) || 0;
    const dp = Number(t.dp) || 0;
    const sisa = Number(t.sisa) || Math.max(0, total - dp);
    return `
      <label class="p-3 rounded-xl border border-slate-200 bg-white hover:bg-rose-50/40 flex items-center justify-between gap-2.5 cursor-pointer">
        <div class="flex items-center gap-2.5 min-w-0">
          <input type="checkbox" class="chk-multi-utang w-4 h-4 text-rose-600 rounded"
                 data-id="${t.id}" data-sisa="${sisa}" onchange="calcMultiUtangTotal()">
          <div class="min-w-0">
            <p class="text-xs font-black text-slate-800 uppercase truncate">${escapeHtml(t.pelanggan || 'SUPPLIER UMUM')}</p>
            <p class="text-[10px] text-slate-400">${escapeHtml(t.no_nota || '#' + t.id)} • ${formatTanggalIndo(t.tanggal)}</p>
          </div>
        </div>
        <div class="text-right shrink-0">
          <p class="text-xs font-black text-rose-600">${formatRupiah(sisa)}</p>
          <p class="text-[9px] text-slate-400">Total: ${formatRupiah(total)}</p>
        </div>
      </label>
    `;
  }).join('');

  calcMultiUtangTotal();
}

function calcMultiUtangTotal() {
  const checkboxes = document.querySelectorAll('.chk-multi-utang:checked');
  let sum = 0;
  checkboxes.forEach(cb => {
    sum += Number(cb.getAttribute('data-sisa')) || 0;
  });

  const totalEl = document.getElementById('multi-utang-selected-total');
  const bayarInput = document.getElementById('multi-utang-bayar');
  if (totalEl) totalEl.textContent = formatRupiah(sum);
  if (bayarInput) bayarInput.value = sum;
}

async function prosesMultiUtang() {
  const checked = Array.from(document.querySelectorAll('.chk-multi-utang:checked'));
  if (checked.length === 0) {
    Swal.fire('Pilih Tagihan', 'Centang minimal satu tagihan utang terlebih dahulu.', 'warning');
    return;
  }

  let danaTersedia = Number(document.getElementById('multi-utang-bayar')?.value) || 0;
  const metode = document.getElementById('multi-utang-metode')?.value || 'CASH';

  if (danaTersedia <= 0) {
    Swal.fire('Nominal Kosong', 'Masukkan nominal pembayaran lebih dari 0.', 'warning');
    return;
  }

  showLoading(true);
  try {
    let totalTerbayar = 0;
    const notaList = [];
    const supplierSet = new Set();

    for (const cb of checked) {
      if (danaTersedia <= 0) break;
      const id = Number(cb.getAttribute('data-id'));
      const trx = allTransactions.find(t => t.id === id);
      if (!trx) continue;

      const total = Number(trx.total) || 0;
      const dpLama = Number(trx.dp) || 0;
      const sisaLama = Number(trx.sisa) || Math.max(0, total - dpLama);
      const bayarNotaIni = Math.min(danaTersedia, sisaLama);

      const dpBaru = dpLama + bayarNotaIni;
      const sisaBaru = Math.max(0, total - dpBaru);
      const statusBaru = sisaBaru === 0 ? 'LUNAS' : 'BELUM LUNAS';

      await safeUpdateTransaksi(trx.id, {
        dp: dpBaru,
        sisa: sisaBaru,
        status: statusBaru
      });

      danaTersedia -= bayarNotaIni;
      totalTerbayar += bayarNotaIni;
      notaList.push(trx.no_nota || `#${trx.id}`);
      supplierSet.add(trx.pelanggan || 'SUPPLIER UMUM');
    }

    const namaSupplier = supplierSet.size === 1 ? [...supplierSet][0] : 'MULTI SUPPLIER';

    await safeInsertTransaksi({
      no_nota: generateNoNota('UTG'),
      tanggal: getTodayWITA(),
      jam: getNowTimeWITA(),
      kat: 'Pelunasan Utang',
      toko: getActiveShop(),
      pelanggan: namaSupplier,
      items: '[]',
      subtotal: totalTerbayar,
      diskon: 0,
      total: totalTerbayar,
      dp: totalTerbayar,
      sisa: 0,
      metode,
      status: 'LUNAS',
      keterangan: `Pelunasan Utang (${notaList.join(', ')})`
    });

    closeGeneralModal();
    await fetchAllData(false);
    showLoading(false);

    Swal.fire({
      icon: 'success',
      title: 'Pembayaran Utang Berhasil',
      text: `Total dibayarkan: ${formatRupiah(totalTerbayar)}`,
      timer: 1500,
      showConfirmButton: false
    });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Proses Utang', err.message, 'error');
  }
}

// ==========================================
// 3. TRANSFER SALDO INTERNAL (CASH <-> REKENING)
// ==========================================
function showTransferForm() {
  const html = `
    <div class="flex justify-between items-center mb-4">
      <div>
        <h3 class="text-lg font-black text-slate-800">Transfer Saldo Kas</h3>
        <p class="text-xs text-slate-400">Setor tunai, tarik tunai, atau rekonsiliasi mutasi bank</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <div class="space-y-3">
      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">ARAH PERALIHAN SALDO</label>
        <select id="tf-arah" class="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-black bg-white outline-none focus:ring-2 focus:ring-blue-500">
          <option value="CASH KE REKENING">CASH KE REKENING (Setor Tunai ke Bank)</option>
          <option value="REKENING KE CASH">REKENING KE CASH (Tarik Tunai / Selisih Mutasi)</option>
        </select>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">TANGGAL</label>
          <input type="date" id="tf-tanggal" value="${getTodayWITA()}"
                 class="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-bold outline-none">
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">NOMINAL (RP)</label>
          <input type="number" id="tf-nominal" min="1" placeholder="0"
                 class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-black text-blue-600 outline-none focus:ring-2 focus:ring-blue-500">
        </div>
      </div>

      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">CATATAN / KETERANGAN</label>
        <input type="text" id="tf-catatan" placeholder="Contoh: Setor kas harian ke BCA / penyesuaian transfer..."
               class="w-full p-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500">
      </div>

      <div class="pt-2 flex gap-2">
        <button onclick="closeGeneralModal()" class="flex-1 py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100">Batal</button>
        <button onclick="saveTransferSaldo()" class="flex-1 py-2.5 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700">Simpan Transfer</button>
      </div>
    </div>
  `;
  openGeneralModal(html);
}

async function saveTransferSaldo() {
  const arah = document.getElementById('tf-arah')?.value || 'CASH KE REKENING';
  const tanggal = document.getElementById('tf-tanggal')?.value || getTodayWITA();
  const nominal = Number(document.getElementById('tf-nominal')?.value) || 0;
  const catatan = (document.getElementById('tf-catatan')?.value || '').trim();

  if (nominal <= 0) {
    Swal.fire('Nominal Tidak Valid', 'Masukkan nominal transfer lebih dari 0.', 'warning');
    return;
  }

  const ketFinal = catatan ? `${arah} - ${catatan}` : arah;

  showLoading(true);
  try {
    await safeInsertTransaksi({
      no_nota: generateNoNota('TRF'),
      tanggal,
      jam: getNowTimeWITA(),
      kat: 'Transfer',
      toko: getActiveShop(),
      pelanggan: arah,
      items: '[]',
      subtotal: nominal,
      diskon: 0,
      total: nominal,
      dp: nominal,
      sisa: 0,
      metode: 'TRANSFER',
      status: 'LUNAS',
      keterangan: ketFinal
    });

    closeGeneralModal();
    await fetchAllData(false);
    showLoading(false);

    Swal.fire({
      icon: 'success',
      title: 'Transfer Saldo Tercatat',
      text: `${arah}: ${formatRupiah(nominal)}`,
      timer: 1400,
      showConfirmButton: false
    });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Menyimpan Transfer', err.message, 'error');
  }
}

// ==========================================
// 4. PESANAN PENDING / ONLINE
// ==========================================
function fetchPendingOrders() {
  const shopName = getActiveShop();
  const isAdmin = isAdminRole();

  const orders = pendingOrdersList.filter(t => {
    if (isAdmin) return true;
    const tokoTrx = String(t.toko || '').trim();
    return !tokoTrx || tokoTrx.toLowerCase() === shopName.toLowerCase();
  });

  const listHtml = orders.length > 0
    ? orders.map(t => {
        const items = parseTransactionItems(t);
        const itemSummary = items.length > 0
          ? items.map(i => `${i.nama} (${i.qty})`).join(', ')
          : (t.keterangan || '-');

        return `
          <div class="p-3.5 rounded-2xl border border-indigo-100 bg-indigo-50/40 space-y-2.5">
            <div class="flex justify-between items-start gap-2">
              <div>
                <span class="text-[9px] font-black px-2 py-0.5 rounded bg-indigo-600 text-white uppercase">${escapeHtml(t.status || 'PENDING')}</span>
                <p class="font-black text-slate-800 text-xs sm:text-sm uppercase mt-1">${escapeHtml(t.pelanggan || 'PELANGGAN ONLINE')}</p>
                <p class="text-[11px] text-slate-600 mt-0.5">${escapeHtml(itemSummary)}</p>
                <p class="text-[10px] text-slate-400 mt-0.5">${formatTanggalIndo(t.tanggal)} • ${escapeHtml(t.toko || '')}</p>
              </div>
              <span class="font-black text-sm text-indigo-700 shrink-0">${formatRupiah(t.total)}</span>
            </div>

            <div class="flex gap-2 pt-1">
              <button onclick="batalkanTransaksi(${t.id})" class="flex-1 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-red-600 text-[11px] font-bold">
                Tolak / Batal
              </button>
              <button onclick="konfirmasiPendingOrder(${t.id}, 'CASH')" class="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-[11px] font-bold">
                Terima (Cash)
              </button>
              <button onclick="konfirmasiPendingOrder(${t.id}, 'REKENING')" class="flex-1 py-2 rounded-xl bg-blue-600 text-white text-[11px] font-bold">
                Terima (Rek)
              </button>
            </div>
          </div>
        `;
      }).join('')
    : `<div class="text-center py-10 text-xs text-slate-400">Tidak ada pesanan pending saat ini.</div>`;

  const html = `
    <div class="flex justify-between items-center mb-4">
      <div>
        <h3 class="text-lg font-black text-slate-800">Pesanan Pending / Online</h3>
        <p class="text-xs text-slate-400">Konfirmasi pesanan masuk menjadi transaksi aktif</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>
    <div class="space-y-2.5 max-h-[60vh] overflow-y-auto">${listHtml}</div>
  `;

  openGeneralModal(html);
}

async function konfirmasiPendingOrder(trxId, metode = 'CASH') {
  const trx = allTransactions.find(t => t.id === trxId);
  if (!trx) return;

  const total = Number(trx.total) || 0;
  showLoading(true);
  try {
    await safeUpdateTransaksi(trx.id, {
      status: 'LUNAS',
      metode,
      dp: total,
      sisa: 0
    });

    const items = parseTransactionItems(trx);
    await adjustStockLevels(items, -1);

    closeGeneralModal();
    await fetchAllData(false);
    showLoading(false);

    Swal.fire({
      icon: 'success',
      title: 'Pesanan Diproses',
      text: `Pesanan masuk ke riwayat penjualan (${metode}).`,
      timer: 1400,
      showConfirmButton: false
    });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Memproses Pesanan', err.message, 'error');
  }
}

// ==========================================
// 5. RIWAYAT TRANSAKSI BATAL
// ==========================================
function fetchCancelList() {
  const shopName = getActiveShop();
  const isAdmin = isAdminRole();

  const canceled = allTransactions.filter(t => {
    if (String(t.status || '').toUpperCase() !== 'BATAL') return false;
    if (isAdmin) return true;
    const tokoTrx = String(t.toko || '').trim();
    return !tokoTrx || tokoTrx.toLowerCase() === shopName.toLowerCase();
  });

  const listHtml = canceled.length > 0
    ? canceled.map(t => `
        <div class="p-3 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="text-[9px] font-black px-1.5 py-0.5 rounded bg-red-100 text-red-700">BATAL</span>
              <span class="text-[10px] font-mono text-slate-400">${escapeHtml(t.no_nota || '#' + t.id)}</span>
            </div>
            <p class="font-bold text-slate-800 text-xs uppercase mt-1 truncate">${escapeHtml(t.pelanggan || 'UMUM')} • ${formatRupiah(t.total)}</p>
            <p class="text-[10px] text-slate-400">${formatTanggalIndo(t.tanggal)} • ${escapeHtml(t.keterangan || '-')}</p>
          </div>
          <button onclick="hapusTransaksiPermanen(${t.id})" title="Hapus Permanen"
                  class="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-red-600 shrink-0">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      `).join('')
    : `<div class="text-center py-10 text-xs text-slate-400">Tidak ada riwayat transaksi yang dibatalkan.</div>`;

  const html = `
    <div class="flex justify-between items-center mb-4">
      <div>
        <h3 class="text-lg font-black text-slate-800">Riwayat Transaksi Batal</h3>
        <p class="text-xs text-slate-400">Daftar transaksi yang telah dibatalkan</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>
    <div class="space-y-2 max-h-[60vh] overflow-y-auto">${listHtml}</div>
  `;

  openGeneralModal(html);
}