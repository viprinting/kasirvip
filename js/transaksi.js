// ==========================================
// TRANSAKSI: PENJUALAN, PEMBELIAN, OPERASIONAL & REFUND
// ==========================================

let operasionalItems = [];
let opPaymentMethod = 'CASH';

function generateNoNota(prefix = 'TRX') {
  const now = new Date();
  const wita = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Makassar' }));
  const yy = String(wita.getFullYear()).slice(-2);
  const mm = String(wita.getMonth() + 1).padStart(2, '0');
  const dd = String(wita.getDate()).padStart(2, '0');
  const hh = String(wita.getHours()).padStart(2, '0');
  const min = String(wita.getMinutes()).padStart(2, '0');
  const sec = String(wita.getSeconds()).padStart(2, '0');
  const rand = Math.floor(10 + Math.random() * 90);
  return `${prefix}-${yy}${mm}${dd}-${hh}${min}${sec}${rand}`;
}

// Helper insert aman terhadap perbedaan kolom opsional di Supabase
async function safeInsertTransaksi(payload) {
  const dataToInsert = { ...payload };
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data, error } = await supabaseClient
      .from('transaksi')
      .insert([dataToInsert])
      .select()
      .single();

    if (!error) return data;

    const msg = String(error.message || '');
    const match = msg.match(/Could not find the '([^']+)' column/);
    if (match && match[1] && Object.prototype.hasOwnProperty.call(dataToInsert, match[1])) {
      delete dataToInsert[match[1]];
      continue;
    }
    throw error;
  }
  throw new Error('Gagal menyimpan transaksi setelah beberapa percobaan.');
}

async function safeUpdateTransaksi(id, payload) {
  const dataToUpdate = { ...payload };
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data, error } = await supabaseClient
      .from('transaksi')
      .update(dataToUpdate)
      .eq('id', id)
      .select()
      .single();

    if (!error) return data;

    const msg = String(error.message || '');
    const match = msg.match(/Could not find the '([^']+)' column/);
    if (match && match[1] && Object.prototype.hasOwnProperty.call(dataToUpdate, match[1])) {
      delete dataToUpdate[match[1]];
      continue;
    }
    throw error;
  }
  throw new Error('Gagal memperbarui transaksi.');
}

// Pembaruan stok otomatis (-1 untuk Penjualan, +1 untuk Pembelian/Batal Jual)
async function adjustStockLevels(items, deltaSign = -1) {
  if (!Array.isArray(items) || items.length === 0) return;

  for (const item of items) {
    const namaItem = String(item.nama || '').trim().toUpperCase();
    const qty = Number(item.qty) || 0;
    if (!namaItem || qty <= 0) continue;

    const prod = allProducts.find(
      p => String(p.nama_barang || '').trim().toUpperCase() === namaItem
    );
    if (!prod || prod.id === undefined) continue;

    const currentStok = Number(prod.stok) || 0;
    const newStok = Math.max(0, currentStok + (deltaSign * qty));

    const updatePayload = { stok: newStok };
    if (deltaSign > 0 && Number(item.harga) > 0 && kasirMode === 'pembelian') {
      updatePayload.harga_beli = Number(item.harga);
    }

    await supabaseClient
      .from('stok')
      .update(updatePayload)
      .eq('id', prod.id);
  }
}

function parseTransactionItems(trx) {
  if (!trx) return [];
  if (Array.isArray(trx.items)) return trx.items;
  if (typeof trx.items === 'string' && trx.items.trim()) {
    try {
      const parsed = JSON.parse(trx.items);
      if (Array.isArray(parsed)) return parsed;
    } catch (_) {
      return [];
    }
  }
  return [];
}

// ==========================================
// 1. SIMPAN PENJUALAN
// ==========================================
async function savePenjualan() {
  const payload = getKasirPayload();
  if (payload.items.length === 0) {
    tutupKonfirmasi();
    Swal.fire('Keranjang Kosong', 'Tambahkan minimal satu item terlebih dahulu.', 'warning');
    return;
  }

  tutupKonfirmasi();
  showLoading(true);

  try {
    const isLunas = payload.metode !== 'PIUTANG' && payload.dp >= payload.total;
    const statusTrx = isLunas ? 'LUNAS' : 'BELUM LUNAS';
    const noNota = generateNoNota('INV');

    const ketGabungan = [
      payload.jenisOrderan && payload.jenisOrderan !== 'LANGSUNG' ? `[${payload.jenisOrderan}]` : '',
      payload.keterangan
    ].filter(Boolean).join(' ');

    const dbPayload = {
      no_nota: noNota,
      tanggal: payload.tanggal,
      jam: getNowTimeWITA(),
      kat: 'Penjualan',
      toko: payload.toko,
      pelanggan: payload.pelanggan || 'UMUM',
      jenis_order: payload.jenisOrderan,
      items: JSON.stringify(payload.items),
      subtotal: payload.subtotal,
      diskon: payload.diskon,
      total: payload.total,
      dp: payload.dp,
      sisa: payload.sisaTagihan,
      metode: payload.metode,
      status: statusTrx,
      keterangan: ketGabungan
    };

    const savedTrx = await safeInsertTransaksi(dbPayload);
    await adjustStockLevels(payload.items, -1);

    // Tampilkan tombol cepat transaksi baru untuk pelanggan yang sama
    const floatingBtn = document.getElementById('floating-new-trx');
    const floatingName = document.getElementById('floating-customer-name');
    if (floatingBtn && floatingName && payload.pelanggan && payload.pelanggan !== 'UMUM') {
      lastCustomerName = payload.pelanggan;
      lastCustomerType = payload.tipePelanggan || 'UMUM';
      floatingName.textContent = payload.pelanggan;
      floatingBtn.classList.remove('hidden');
    }

    kasirItems = [createEmptyKasirRow()];
    renderKasirForm('penjualan');
    await fetchAllData(false);

    showLoading(false);

    const result = await Swal.fire({
      icon: 'success',
      title: 'Penjualan Tersimpan!',
      html: `
        <p class="text-xs text-slate-500">No. Nota: <strong class="text-slate-800">${noNota}</strong></p>
        <p class="text-sm font-black text-blue-600 mt-1">${formatRupiah(payload.total)} (${statusTrx})</p>
      `,
      showCancelButton: true,
      confirmButtonText: 'Lihat / Cetak Nota',
      cancelButtonText: 'Selesai',
      confirmButtonColor: '#2563eb'
    });

    if (result.isConfirmed && savedTrx) {
      if (typeof showDetail === 'function') {
        showDetail(savedTrx.id);
      } else if (typeof shareNotaJPG === 'function') {
        shareNotaJPG(savedTrx);
      }
    }
  } catch (err) {
    showLoading(false);
    console.error('Error savePenjualan:', err);
    Swal.fire('Gagal Menyimpan Penjualan', err.message || 'Terjadi kesalahan.', 'error');
  }
}

// ==========================================
// 2. SIMPAN PEMBELIAN / KULAKAN
// ==========================================
async function savePembelian() {
  const payload = getKasirPayload();
  if (payload.items.length === 0) {
    Swal.fire('Daftar Kosong', 'Tambahkan minimal satu barang pembelian.', 'warning');
    return;
  }

  const supplier = payload.pelanggan && payload.pelanggan !== 'UMUM'
    ? payload.pelanggan
    : 'SUPPLIER UMUM';

  showLoading(true);
  try {
    const isLunas = payload.metode !== 'UTANG' && payload.dp >= payload.total;
    const statusTrx = isLunas ? 'LUNAS' : 'BELUM LUNAS';
    const noNota = generateNoNota('PO');

    const dbPayload = {
      no_nota: noNota,
      tanggal: payload.tanggal,
      jam: getNowTimeWITA(),
      kat: 'Pembelian',
      toko: payload.toko,
      pelanggan: supplier,
      items: JSON.stringify(payload.items),
      subtotal: payload.subtotal,
      diskon: payload.diskon,
      total: payload.total,
      dp: payload.dp,
      sisa: payload.sisaTagihan,
      metode: payload.metode,
      status: statusTrx,
      keterangan: payload.keterangan
    };

    await safeInsertTransaksi(dbPayload);
    await adjustStockLevels(payload.items, +1);

    kasirItems = [createEmptyKasirRow()];
    renderKasirForm('pembelian');
    await fetchAllData(false);

    showLoading(false);
    Swal.fire({
      icon: 'success',
      title: 'Pembelian Tercatat',
      text: `Stok barang otomatis diperbarui (${statusTrx}).`,
      timer: 1600,
      showConfirmButton: false
    });
  } catch (err) {
    showLoading(false);
    console.error('Error savePembelian:', err);
    Swal.fire('Gagal Menyimpan Pembelian', err.message || 'Terjadi kesalahan.', 'error');
  }
}

// ==========================================
// 3. FORM & SIMPAN OPERASIONAL (MULTI-ITEM)
// ==========================================
function createEmptyOpRow() {
  return {
    nama: '',
    kategori: 'OPERASIONAL UMUM',
    nominal: 0,
    catatan: ''
  };
}

function renderOperasionalForm() {
  if (operasionalItems.length === 0) {
    operasionalItems = [createEmptyOpRow()];
  }
  opPaymentMethod = 'CASH';

  const container = document.getElementById('menu-container');
  if (!container) return;

  const shopName = getActiveShop();

  container.innerHTML = `
    <div class="space-y-4">
      <div class="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100 space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <i data-lucide="calculator" class="w-5 h-5"></i>
            </div>
            <div>
              <h2 class="text-base sm:text-lg font-black text-slate-800">Biaya & Operasional</h2>
              <p class="text-[11px] text-slate-400">Catat pengeluaran listrik, gaji, perawatan & kebutuhan toko</p>
            </div>
          </div>
          <button type="button" onclick="resetOperasionalForm()"
                  class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-600 text-[11px] font-bold flex items-center gap-1">
            <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i> Reset
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Tanggal</label>
            <input type="date" id="op-tanggal" value="${getTodayWITA()}"
                   class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-rose-500">
          </div>
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Alokasi Toko</label>
            <select id="op-toko" class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
              <option value="${escapeHtml(shopName)}" selected>${escapeHtml(shopName)}</option>
              ${isAdminRole() ? `
                <option value="Muflih Print">Muflih Print</option>
                <option value="Vi Printing">Vi Printing</option>
                <option value="BLIMI">BLIMI</option>
              ` : ''}
            </select>
          </div>
        </div>
      </div>

      <!-- Daftar Item Pengeluaran -->
      <div class="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-black uppercase tracking-wider text-slate-500">Rincian Pengeluaran</h3>
          <button type="button" onclick="addOpRow()"
                  class="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Tambah Baris
          </button>
        </div>

        <div id="op-items-container" class="space-y-3"></div>
      </div>

      <!-- Sumber Dana & Total -->
      <div class="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100 space-y-4">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1.5">Sumber Dana Pembayaran</label>
          <div class="grid grid-cols-2 gap-2.5">
            <button type="button" id="btn-op-cash" onclick="selectOpPayment('CASH')"
                    class="p-3 rounded-xl border border-emerald-500 bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center justify-center gap-2 transition-all">
              <i data-lucide="banknote" class="w-4 h-4"></i> Cash / Tunai
            </button>
            <button type="button" id="btn-op-rek" onclick="selectOpPayment('REKENING')"
                    class="p-3 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-xs flex items-center justify-center gap-2 transition-all">
              <i data-lucide="landmark" class="w-4 h-4"></i> Rekening / QRIS
            </button>
          </div>
        </div>

        <div class="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-100 flex justify-between items-center">
          <span class="text-xs font-black uppercase text-rose-900">Total Pengeluaran</span>
          <span id="op-total-text" class="text-lg font-black text-rose-600">Rp 0</span>
        </div>

        <button type="button" onclick="saveOperasional()"
                class="w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-rose-500/20 flex items-center justify-center gap-2 active:scale-95 transition-all">
          <i data-lucide="check-circle" class="w-4 h-4"></i> Simpan Pengeluaran
        </button>
      </div>
    </div>
  `;

  renderOpRows();
  recalculateOperasional();
  if (window.lucide) lucide.createIcons();
}

function selectOpPayment(method) {
  opPaymentMethod = method;
  const btnCash = document.getElementById('btn-op-cash');
  const btnRek = document.getElementById('btn-op-rek');
  if (btnCash && btnRek) {
    if (method === 'CASH') {
      btnCash.className = 'p-3 rounded-xl border border-emerald-500 bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center justify-center gap-2 transition-all';
      btnRek.className = 'p-3 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-xs flex items-center justify-center gap-2 transition-all';
    } else {
      btnRek.className = 'p-3 rounded-xl border border-blue-500 bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center gap-2 transition-all';
      btnCash.className = 'p-3 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-xs flex items-center justify-center gap-2 transition-all';
    }
  }
}

function renderOpRows() {
  const container = document.getElementById('op-items-container');
  if (!container) return;

  const kategoriList = [
    'OPERASIONAL UMUM',
    'LISTRIK / AIR / INTERNET',
    'GAJI / UPAH / KONSUMSI',
    'SERVICE / SPAREPART MESIN',
    'ATK / PERLENGKAPAN',
    'TRANSPORT / ONGKIR',
    'SEWA / PAJAK / LAINNYA'
  ];

  container.innerHTML = operasionalItems.map((item, idx) => `
    <div class="p-3 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
      <div class="flex items-center gap-2">
        <input type="text" value="${escapeHtml(item.nama)}"
               oninput="updateOpRow(${idx}, 'nama', this.value)"
               placeholder="Nama pengeluaran (misal: Token Listrik / Makan Siang)..."
               class="flex-1 p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold uppercase text-slate-800 outline-none focus:ring-2 focus:ring-rose-500">
        <button type="button" onclick="removeOpRow(${idx})"
                class="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-red-500 shrink-0">
          <i data-lucide="trash-2" class="w-4 h-4"></i>
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <select onchange="updateOpRow(${idx}, 'kategori', this.value)"
                class="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none">
          ${kategoriList.map(k => `<option value="${k}" ${item.kategori === k ? 'selected' : ''}>${k}</option>`).join('')}
        </select>

        <input type="number" min="0" value="${item.nominal || ''}"
               oninput="updateOpRow(${idx}, 'nominal', this.value)"
               placeholder="Nominal (Rp)"
               class="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-black text-rose-600 outline-none focus:ring-2 focus:ring-rose-500">
      </div>

      <input type="text" value="${escapeHtml(item.catatan)}"
             oninput="updateOpRow(${idx}, 'catatan', this.value)"
             placeholder="Keterangan tambahan (opsional)..."
             class="w-full px-3 py-1.5 bg-white border border-slate-200/80 rounded-lg text-[11px] text-slate-600 outline-none">
    </div>
  `).join('');

  if (window.lucide) lucide.createIcons();
}

function addOpRow() {
  operasionalItems.push(createEmptyOpRow());
  renderOpRows();
}

function removeOpRow(idx) {
  if (operasionalItems.length === 1) {
    operasionalItems[0] = createEmptyOpRow();
  } else {
    operasionalItems.splice(idx, 1);
  }
  renderOpRows();
  recalculateOperasional();
}

function updateOpRow(idx, field, val) {
  if (!operasionalItems[idx]) return;
  if (field === 'nominal') {
    operasionalItems[idx].nominal = parseFloat(val) || 0;
    recalculateOperasional();
  } else {
    operasionalItems[idx][field] = val;
  }
}

function recalculateOperasional() {
  const total = operasionalItems.reduce((sum, i) => sum + (Number(i.nominal) || 0), 0);
  const el = document.getElementById('op-total-text');
  if (el) el.textContent = formatRupiah(total);
  return total;
}

function resetOperasionalForm() {
  operasionalItems = [createEmptyOpRow()];
  renderOperasionalForm();
}

async function saveOperasional() {
  const validRows = operasionalItems.filter(
    i => String(i.nama || '').trim() !== '' && (Number(i.nominal) || 0) > 0
  );

  if (validRows.length === 0) {
    Swal.fire('Data Belum Lengkap', 'Isi minimal satu nama pengeluaran dan nominalnya.', 'warning');
    return;
  }

  const tanggal = document.getElementById('op-tanggal')?.value || getTodayWITA();
  const toko = document.getElementById('op-toko')?.value || getActiveShop();
  const totalBiaya = validRows.reduce((s, i) => s + (Number(i.nominal) || 0), 0);

  const formattedItems = validRows.map(r => ({
    nama: String(r.nama).trim().toUpperCase(),
    kategori: r.kategori,
    qty: 1,
    harga: Number(r.nominal),
    subtotal: Number(r.nominal),
    catatan: r.catatan || ''
  }));

  const ringkasanKet = validRows
    .map(r => `${String(r.nama).trim().toUpperCase()}${r.catatan ? ` (${r.catatan})` : ''}`)
    .join(', ');

  showLoading(true);
  try {
    const dbPayload = {
      no_nota: generateNoNota('OPR'),
      tanggal,
      jam: getNowTimeWITA(),
      kat: 'Operasional',
      toko,
      pelanggan: validRows[0].kategori,
      items: JSON.stringify(formattedItems),
      subtotal: totalBiaya,
      diskon: 0,
      total: totalBiaya,
      dp: totalBiaya,
      sisa: 0,
      metode: opPaymentMethod,
      status: 'LUNAS',
      keterangan: ringkasanKet
    };

    await safeInsertTransaksi(dbPayload);

    operasionalItems = [createEmptyOpRow()];
    renderOperasionalForm();
    await fetchAllData(false);

    showLoading(false);
    Swal.fire({
      icon: 'success',
      title: 'Pengeluaran Tersimpan',
      text: `Total ${formatRupiah(totalBiaya)} dicatat dari ${opPaymentMethod}.`,
      timer: 1600,
      showConfirmButton: false
    });
  } catch (err) {
    showLoading(false);
    console.error('Error saveOperasional:', err);
    Swal.fire('Gagal Menyimpan', err.message || 'Terjadi kesalahan.', 'error');
  }
}

// ==========================================
// 4. REFUND / RETUR TRANSAKSI
// ==========================================
function openRefundModal(trxId) {
  const trx = allTransactions.find(t => t.id === trxId);
  if (!trx) return;

  const maxRefund = Number(trx.dp ?? trx.total ?? 0) || 0;
  const html = `
    <div class="flex justify-between items-center mb-4">
      <div>
        <h3 class="text-lg font-black text-slate-800">Refund / Retur Transaksi</h3>
        <p class="text-xs text-slate-400">Nota: ${escapeHtml(trx.no_nota || '#' + trx.id)} • ${escapeHtml(trx.pelanggan || 'UMUM')}</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <div class="space-y-3">
      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">NOMINAL REFUND (Maks: ${formatRupiah(maxRefund)})</label>
        <input type="number" id="refund-nominal" value="${maxRefund}" max="${maxRefund}" min="1"
               class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-black text-rose-600 outline-none focus:ring-2 focus:ring-rose-500">
      </div>

      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">SUMBER DANA PENGEMBALIAN</label>
        <select id="refund-metode" class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-bold bg-white outline-none">
          <option value="CASH">CASH / TUNAI</option>
          <option value="REKENING">REKENING / TRANSFER</option>
        </select>
      </div>

      <label class="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
        <input type="checkbox" id="refund-restore-stock" checked class="w-4 h-4 text-blue-600 rounded">
        <span class="text-xs font-semibold text-slate-700">Kembalikan stok barang ke gudang/toko</span>
      </label>

      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">ALASAN REFUND</label>
        <input type="text" id="refund-alasan" placeholder="Contoh: Salah ukuran / batal cetak..."
               class="w-full p-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-rose-500">
      </div>

      <div class="pt-3 flex gap-2">
        <button onclick="closeGeneralModal()" class="flex-1 py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100">Batal</button>
        <button onclick="prosesRefund(${trx.id})" class="flex-1 py-2.5 rounded-xl font-bold text-white bg-rose-600 hover:bg-rose-700">Proses Refund</button>
      </div>
    </div>
  `;
  openGeneralModal(html);
}

async function prosesRefund(trxId) {
  const trx = allTransactions.find(t => t.id === trxId);
  if (!trx) return;

  const nominal = Number(document.getElementById('refund-nominal')?.value) || 0;
  const metode = document.getElementById('refund-metode')?.value || 'CASH';
  const restoreStock = document.getElementById('refund-restore-stock')?.checked || false;
  const alasan = (document.getElementById('refund-alasan')?.value || '').trim();

  if (nominal <= 0) {
    Swal.fire('Nominal Tidak Valid', 'Masukkan nominal refund lebih dari 0.', 'warning');
    return;
  }

  showLoading(true);
  try {
    const dbPayload = {
      no_nota: generateNoNota('RFD'),
      tanggal: getTodayWITA(),
      jam: getNowTimeWITA(),
      kat: 'Refund',
      toko: trx.toko || getActiveShop(),
      pelanggan: trx.pelanggan || 'UMUM',
      items: trx.items || '[]',
      subtotal: nominal,
      diskon: 0,
      total: nominal,
      dp: nominal,
      sisa: 0,
      metode,
      status: 'LUNAS',
      keterangan: `Refund Nota ${trx.no_nota || '#' + trx.id}${alasan ? ': ' + alasan : ''}`
    };

    await safeInsertTransaksi(dbPayload);

    if (restoreStock) {
      const items = parseTransactionItems(trx);
      await adjustStockLevels(items, +1);
    }

    closeGeneralModal();
    await fetchAllData(false);
    showLoading(false);

    Swal.fire({
      icon: 'success',
      title: 'Refund Berhasil',
      text: `Dana ${formatRupiah(nominal)} dikembalikan via ${metode}.`,
      timer: 1600,
      showConfirmButton: false
    });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Proses Refund', err.message, 'error');
  }
}

// ==========================================
// 5. BATALKAN & HAPUS TRANSAKSI
// ==========================================
async function batalkanTransaksi(trxId) {
  const trx = allTransactions.find(t => t.id === trxId);
  if (!trx) return;

  const confirm = await Swal.fire({
    title: 'Batalkan Transaksi?',
    text: `Transaksi ${trx.no_nota || '#' + trx.id} akan ditandai BATAL dan stok/saldo disesuaikan.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#f59e0b',
    confirmButtonText: 'Ya, Batalkan',
    cancelButtonText: 'Kembali'
  });
  if (!confirm.isConfirmed) return;

  showLoading(true);
  try {
    const prevStatus = String(trx.status || '').toUpperCase();
    await safeUpdateTransaksi(trx.id, { status: 'BATAL' });

    if (prevStatus !== 'BATAL' && prevStatus !== 'PENDING' && prevStatus !== 'ONLINE') {
      const kat = String(trx.kat || '').toUpperCase();
      const items = parseTransactionItems(trx);
      if (kat === 'PENJUALAN') {
        await adjustStockLevels(items, +1);
      } else if (kat === 'PEMBELIAN') {
        await adjustStockLevels(items, -1);
      }
    }

    closeGeneralModal();
    await fetchAllData(false);
    showLoading(false);
    Swal.fire({ icon: 'success', title: 'Transaksi Dibatalkan', timer: 1300, showConfirmButton: false });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Membatalkan', err.message, 'error');
  }
}

async function hapusTransaksiPermanen(trxId) {
  const trx = allTransactions.find(t => t.id === trxId);
  if (!trx) return;

  const confirm = await Swal.fire({
    title: 'Hapus Permanen?',
    text: `Data transaksi ${trx.no_nota || '#' + trx.id} akan dihapus permanen dari database!`,
    icon: 'error',
    showCancelButton: true,
    confirmButtonColor: '#ef4444',
    confirmButtonText: 'Ya, Hapus Permanen',
    cancelButtonText: 'Batal'
  });
  if (!confirm.isConfirmed) return;

  showLoading(true);
  try {
    const prevStatus = String(trx.status || '').toUpperCase();
    if (prevStatus !== 'BATAL' && prevStatus !== 'PENDING' && prevStatus !== 'ONLINE') {
      const kat = String(trx.kat || '').toUpperCase();
      const items = parseTransactionItems(trx);
      if (kat === 'PENJUALAN') {
        await adjustStockLevels(items, +1);
      } else if (kat === 'PEMBELIAN') {
        await adjustStockLevels(items, -1);
      }
    }

    const { error } = await supabaseClient.from('transaksi').delete().eq('id', trx.id);
    if (error) throw error;

    closeGeneralModal();
    await fetchAllData(false);
    showLoading(false);
    Swal.fire({ icon: 'success', title: 'Transaksi Dihapus', timer: 1200, showConfirmButton: false });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Menghapus', err.message, 'error');
  }
}