// ==========================================
// FORM KASIR (PENJUALAN & PEMBELIAN), KERANJANG & SCANNER
// ==========================================

let kasirItems = [];
let kasirMode = 'penjualan';
let selectedPaymentMethod = 'CASH';
let activeProductRowIndex = null;

function createEmptyKasirRow() {
  return {
    nama: '',
    kategori: '-',
    qty: 1,
    harga: 0,
    catatan: '',
    subtotal: 0
  };
}

function generatePaymentMethodHTML(mode = 'penjualan') {
  const methods = [
    { id: 'CASH', label: 'Cash', icon: 'banknote', border: 'border-emerald-500 bg-emerald-50', text: 'text-emerald-700' },
    { id: 'REKENING', label: 'Transfer / QRIS', icon: 'landmark', border: 'border-blue-500 bg-blue-50', text: 'text-blue-700' },
    {
      id: mode === 'penjualan' ? 'PIUTANG' : 'UTANG',
      label: mode === 'penjualan' ? 'Piutang / Tempo' : 'Utang Supplier',
      icon: 'clock',
      border: 'border-amber-500 bg-amber-50',
      text: 'text-amber-700'
    }
  ];

  return `
    <div class="grid grid-cols-3 gap-2">
      ${methods.map(m => {
        const isActive = selectedPaymentMethod === m.id;
        const activeClass = isActive ? `${m.border} ring-2 ring-offset-1 ring-slate-200` : 'border-slate-200 bg-white hover:bg-slate-50';
        const textClass = isActive ? m.text : 'text-slate-600';
        return `
          <button type="button" onclick="selectPaymentMethod('${m.id}')"
                  class="p-2.5 rounded-xl border text-center transition-all ${activeClass} flex flex-col items-center justify-center gap-1 active:scale-95">
            <i data-lucide="${m.icon}" class="w-4 h-4 ${textClass}"></i>
            <span class="text-[11px] font-bold ${textClass} leading-tight">${m.label}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

function selectPaymentMethod(method) {
  selectedPaymentMethod = method;
  const wrapper = document.getElementById('payment-method-wrapper');
  if (wrapper) {
    wrapper.innerHTML = generatePaymentMethodHTML(kasirMode);
    if (window.lucide) lucide.createIcons();
  }

  const dpInput = document.getElementById('kasir-dp');
  const total = getKasirTotals().total;
  if (dpInput) {
    if (method === 'PIUTANG' || method === 'UTANG') {
      dpInput.value = 0;
    } else if (Number(dpInput.value) === 0 && total > 0) {
      dpInput.value = total;
    }
  }
  recalculateKasir();
}

function renderKasirForm(mode = 'penjualan') {
  kasirMode = mode;
  selectedPaymentMethod = 'CASH';
  selectedCustomerTier = 'UMUM';

  if (kasirItems.length === 0) {
    kasirItems = [createEmptyKasirRow()];
  }

  const container = document.getElementById('menu-container');
  if (!container) return;

  const isJual = mode === 'penjualan';
  const accentColor = isJual ? 'blue' : 'orange';
  const shopName = getActiveShop();

  container.innerHTML = `
    <div id="section-form-kasir" class="space-y-4">
      <!-- Header Form -->
      <div class="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100 space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-2xl bg-${accentColor}-50 text-${accentColor}-600 flex items-center justify-center">
              <i data-lucide="${isJual ? 'shopping-bag' : 'truck'}" class="w-5 h-5"></i>
            </div>
            <div>
              <h2 class="text-base sm:text-lg font-black text-slate-800">${isJual ? 'Transaksi Penjualan' : 'Pembelian / Kulakan'}</h2>
              <p class="text-[11px] text-slate-400">${escapeHtml(shopName)} • Input item & pembayaran</p>
            </div>
          </div>
          <button type="button" onclick="resetKasirForm()" title="Reset Form"
                  class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-600 text-[11px] font-bold flex items-center gap-1 transition-colors">
            <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i> Reset
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Tanggal</label>
            <input type="date" id="kasir-tanggal" value="${getTodayWITA()}"
                   class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-${accentColor}-500">
          </div>

          <div class="sm:col-span-2">
            <div class="flex items-center justify-between mb-1">
              <label class="block text-[10px] font-bold text-slate-400 uppercase">${isJual ? 'Pelanggan' : 'Supplier / Toko'}</label>
              ${isJual ? `<span id="kasir-tier-badge" class="text-[10px] font-black px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">UMUM</span>` : ''}
            </div>
            <div class="flex gap-1.5">
              <input type="text" id="kasir-pelanggan" value="${isJual ? 'UMUM' : ''}"
                     placeholder="${isJual ? 'Nama pelanggan...' : 'Nama supplier / toko...'}"
                     ${isJual ? 'onclick="openModalPelanggan()" readonly' : ''}
                     class="flex-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold uppercase text-slate-800 outline-none focus:ring-2 focus:ring-${accentColor}-500 ${isJual ? 'cursor-pointer' : ''}">
              ${isJual ? `
                <button type="button" onclick="openModalPelanggan()" class="px-3 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 font-bold text-xs flex items-center justify-center">
                  <i data-lucide="users" class="w-4 h-4"></i>
                </button>
              ` : ''}
            </div>
          </div>
        </div>

        ${isJual ? `
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Jenis Orderan</label>
              <select id="kasir-jenis-order" class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
                <option value="LANGSUNG">Langsung / Toko</option>
                <option value="ONLINE / WA">Online / WhatsApp</option>
                <option value="CETAK / PRODUKSI">Order Cetak / Produksi</option>
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Toko / Cabang</label>
              <input type="text" id="kasir-toko" value="${escapeHtml(shopName)}" readonly
                     class="w-full p-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 outline-none">
            </div>
          </div>
        ` : `
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Alokasi Toko</label>
            <select id="kasir-toko" class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
              <option value="${escapeHtml(shopName)}" selected>${escapeHtml(shopName)}</option>
              ${isAdminRole() ? `
                <option value="Muflih Print">Muflih Print</option>
                <option value="Vi Printing">Vi Printing</option>
                <option value="BLIMI">BLIMI</option>
              ` : ''}
            </select>
          </div>
        `}
      </div>

      <!-- Daftar Item Keranjang -->
      <div class="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-black uppercase tracking-wider text-slate-500">Daftar Barang / Jasa</h3>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="bukaScanner()" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1">
              <i data-lucide="scan-line" class="w-3.5 h-3.5 text-blue-600"></i> Scan
            </button>
            <button type="button" onclick="addKasirRow()" class="px-3 py-1.5 rounded-xl bg-${accentColor}-600 hover:bg-${accentColor}-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> Baris
            </button>
          </div>
        </div>

        <div id="kasir-items-container" class="space-y-3"></div>
      </div>

      <!-- Ringkasan & Pembayaran -->
      <div class="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100 space-y-4">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1.5">Metode Pembayaran</label>
          <div id="payment-method-wrapper">
            ${generatePaymentMethodHTML(mode)}
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Diskon (Rp)</label>
            <input type="number" id="kasir-diskon" value="0" min="0" oninput="recalculateKasir(true)"
                   class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-red-600 outline-none focus:ring-2 focus:ring-blue-500">
          </div>
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">${isJual ? 'DP / Dibayar (Rp)' : 'Dibayar (Rp)'}</label>
            <input type="number" id="kasir-dp" value="0" min="0" oninput="recalculateKasir(false)"
                   class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-emerald-700 outline-none focus:ring-2 focus:ring-emerald-500">
          </div>
        </div>

        <div class="hide-on-pintas">
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Catatan Transaksi (Opsional)</label>
          <input type="text" id="kasir-keterangan" placeholder="Contoh: Finishing laminasi doff / ambil sore..."
                 class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500">
        </div>

        <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
          <div class="flex justify-between text-xs text-slate-500">
            <span>Subtotal</span>
            <span id="kasir-subtotal-text" class="font-bold text-slate-700">Rp 0</span>
          </div>
          <div class="flex justify-between text-xs text-slate-500">
            <span>Sisa / Kembalian</span>
            <span id="kasir-sisa-text" class="font-bold text-slate-700">Rp 0</span>
          </div>
          <div class="flex justify-between items-center pt-1.5 border-t border-slate-200">
            <span class="text-xs font-black uppercase text-slate-700">Total Akhir</span>
            <span id="kasir-total-text" class="text-lg font-black text-${accentColor}-600">Rp 0</span>
          </div>
        </div>
      </div>

      <!-- Action Bar -->
      <div id="kasir-action-bar" class="bg-white/95 backdrop-blur-md p-3 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-3">
        <div>
          <p class="text-[10px] font-bold text-slate-400 uppercase leading-none">Total Tagihan</p>
          <p id="kasir-bar-total" class="text-base font-black text-slate-800 mt-0.5">Rp 0</p>
        </div>
        <button type="button" onclick="${isJual ? 'bukaKonfirmasiPenjualan()' : 'savePembelian()'}"
                class="px-6 py-3 rounded-xl bg-${accentColor}-600 hover:bg-${accentColor}-700 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-${accentColor}-500/20 flex items-center gap-2 active:scale-95 transition-all">
          <i data-lucide="check-circle" class="w-4 h-4"></i>
          ${isJual ? 'Lanjut Simpan' : 'Simpan Pembelian'}
        </button>
      </div>
    </div>
  `;

  renderKasirRows();
  recalculateKasir(true);
  if (window.lucide) lucide.createIcons();
}

function renderKasirRows() {
  const container = document.getElementById('kasir-items-container');
  if (!container) return;

  container.innerHTML = kasirItems.map((item, idx) => `
    <div class="kasir-item p-3 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2.5">
      <div class="kasir-item-top flex items-center gap-2">
        <div class="relative flex-1">
          <input type="text" value="${escapeHtml(item.nama)}"
                 onclick="openProductModal(${idx})" readonly
                 placeholder="Ketuk untuk pilih barang / jasa..."
                 class="w-full p-2.5 pr-9 bg-white border border-slate-200 rounded-xl text-xs font-bold uppercase text-slate-800 cursor-pointer outline-none focus:ring-2 focus:ring-blue-500">
          <button type="button" onclick="openProductModal(${idx})" class="absolute right-2.5 top-2.5 text-slate-400 hover:text-blue-600">
            <i data-lucide="search" class="w-4 h-4"></i>
          </button>
        </div>

        <button type="button" onclick="removeKasirRow(${idx})"
                class="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-red-500 hover:border-red-200 transition-colors shrink-0">
          <i data-lucide="trash-2" class="w-4 h-4"></i>
        </button>
      </div>

      <div class="kasir-item-bottom grid grid-cols-12 gap-2 items-end">
        <div class="qty-wrapper col-span-5 sm:col-span-4">
          <label class="block text-[9px] font-bold text-slate-400 uppercase mb-1">Qty</label>
          <div class="flex items-center bg-white border border-slate-200 rounded-xl overflow-hidden">
            <button type="button" onclick="stepKasirQty(${idx}, -1)" class="px-2.5 py-2 text-slate-500 hover:bg-slate-100 font-black text-xs">-</button>
            <input type="number" step="any" min="0" value="${item.qty}"
                   oninput="updateKasirRowField(${idx}, 'qty', this.value)"
                   class="qty-input w-full text-center text-xs font-black text-slate-800 outline-none py-2">
            <button type="button" onclick="stepKasirQty(${idx}, 1)" class="px-2.5 py-2 text-slate-500 hover:bg-slate-100 font-black text-xs">+</button>
          </div>
        </div>

        <div class="hide-on-pintas col-span-7 sm:col-span-4">
          <label class="block text-[9px] font-bold text-slate-400 uppercase mb-1">Harga Satuan</label>
          <input type="number" min="0" value="${item.harga}"
                 oninput="updateKasirRowField(${idx}, 'harga', this.value)"
                 class="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500">
        </div>

        <div class="hide-on-pintas col-span-12 sm:col-span-4 flex items-center justify-between sm:justify-end bg-white/80 sm:bg-transparent px-3 py-2 sm:p-0 rounded-xl border sm:border-0 border-slate-100">
          <span class="text-[10px] font-bold text-slate-400 sm:hidden">Subtotal:</span>
          <span id="row-subtotal-${idx}" class="text-xs font-black text-slate-800">${formatRupiah(item.subtotal)}</span>
        </div>

        <div class="hide-on-pintas col-span-12">
          <input type="text" value="${escapeHtml(item.catatan)}"
                 oninput="updateKasirRowField(${idx}, 'catatan', this.value)"
                 placeholder="Ukuran / rincian cetak / keterangan item..."
                 class="w-full px-3 py-1.5 bg-white border border-slate-200/80 rounded-lg text-[11px] text-slate-600 outline-none focus:ring-1 focus:ring-blue-400">
        </div>
      </div>
    </div>
  `).join('');

  if (window.lucide) lucide.createIcons();
}

function addKasirRow() {
  kasirItems.push(createEmptyKasirRow());
  renderKasirRows();
  openProductModal(kasirItems.length - 1);
}

function removeKasirRow(idx) {
  if (kasirItems.length === 1) {
    kasirItems[0] = createEmptyKasirRow();
  } else {
    kasirItems.splice(idx, 1);
  }
  renderKasirRows();
  recalculateKasir(true);
}

function stepKasirQty(idx, delta) {
  if (!kasirItems[idx]) return;
  const current = Number(kasirItems[idx].qty) || 0;
  const next = Math.max(1, current + delta);
  kasirItems[idx].qty = next;
  kasirItems[idx].subtotal = next * (Number(kasirItems[idx].harga) || 0);
  renderKasirRows();
  recalculateKasir(true);
}

function updateKasirRowField(idx, field, value) {
  if (!kasirItems[idx]) return;
  if (field === 'qty' || field === 'harga') {
    kasirItems[idx][field] = parseFloat(value) || 0;
    kasirItems[idx].subtotal = (Number(kasirItems[idx].qty) || 0) * (Number(kasirItems[idx].harga) || 0);
    const subEl = document.getElementById(`row-subtotal-${idx}`);
    if (subEl) subEl.textContent = formatRupiah(kasirItems[idx].subtotal);
    recalculateKasir(true);
  } else {
    kasirItems[idx][field] = value;
  }
}

function refreshCartPricesByTier() {
  kasirItems.forEach(item => {
    const prod = allProducts.find(p => String(p.nama_barang || '').toUpperCase() === String(item.nama || '').toUpperCase());
    if (prod) {
      item.harga = getProductPriceForContext(prod, kasirMode, selectedCustomerTier);
      item.subtotal = (Number(item.qty) || 0) * item.harga;
    }
  });
  renderKasirRows();
  recalculateKasir(true);
}

function getKasirTotals() {
  const subtotal = kasirItems.reduce((sum, item) => sum + (Number(item.subtotal) || 0), 0);
  const diskon = Number(document.getElementById('kasir-diskon')?.value) || 0;
  const total = Math.max(0, subtotal - diskon);
  const dp = Number(document.getElementById('kasir-dp')?.value) || 0;
  const sisa = dp - total; // negatif = kurang bayar (piutang/utang), positif = kembalian
  return { subtotal, diskon, total, dp, sisa };
}

function recalculateKasir(autoSyncDp = false) {
  const { subtotal, diskon, total } = getKasirTotals();
  const dpInput = document.getElementById('kasir-dp');

  if (autoSyncDp && dpInput) {
    if (selectedPaymentMethod === 'PIUTANG' || selectedPaymentMethod === 'UTANG') {
      dpInput.value = 0;
    } else {
      dpInput.value = total;
    }
  }

  const dp = Number(dpInput?.value) || 0;
  const selisih = dp - total;

  const subEl = document.getElementById('kasir-subtotal-text');
  const totEl = document.getElementById('kasir-total-text');
  const barEl = document.getElementById('kasir-bar-total');
  const sisaEl = document.getElementById('kasir-sisa-text');

  if (subEl) subEl.textContent = formatRupiah(subtotal);
  if (totEl) totEl.textContent = formatRupiah(total);
  if (barEl) barEl.textContent = formatRupiah(total);

  if (sisaEl) {
    if (selisih < 0) {
      sisaEl.textContent = `Kurang ${formatRupiah(Math.abs(selisih))}`;
      sisaEl.className = 'font-bold text-amber-600';
    } else if (selisih > 0) {
      sisaEl.textContent = `Kembali ${formatRupiah(selisih)}`;
      sisaEl.className = 'font-bold text-emerald-600';
    } else {
      sisaEl.textContent = 'Lunas (Rp 0)';
      sisaEl.className = 'font-bold text-slate-700';
    }
  }
}

function resetKasirForm() {
  kasirItems = [createEmptyKasirRow()];
  renderKasirForm(kasirMode);
}

function getKasirPayload() {
  const validItems = kasirItems.filter(i => String(i.nama || '').trim() !== '');
  const { subtotal, diskon, total, dp } = getKasirTotals();

  return {
    mode: kasirMode,
    tanggal: document.getElementById('kasir-tanggal')?.value || getTodayWITA(),
    pelanggan: (document.getElementById('kasir-pelanggan')?.value || 'UMUM').trim().toUpperCase(),
    tipePelanggan: selectedCustomerTier,
    jenisOrderan: document.getElementById('kasir-jenis-order')?.value || 'LANGSUNG',
    toko: document.getElementById('kasir-toko')?.value || getActiveShop(),
    metode: selectedPaymentMethod,
    items: validItems,
    subtotal,
    diskon,
    total,
    dp,
    sisaTagihan: Math.max(0, total - dp),
    keterangan: (document.getElementById('kasir-keterangan')?.value || '').trim()
  };
}

// ==========================================
// MODAL PEMILIH BARANG (SHEET STOK)
// ==========================================
function openProductModal(rowIndex) {
  activeProductRowIndex = rowIndex;
  const modal = document.getElementById('product-modal');
  const searchInput = document.getElementById('modal-search');
  if (!modal) return;

  modal.style.display = 'flex';
  if (searchInput) {
    searchInput.value = '';
    setTimeout(() => searchInput.focus(), 80);
  }
  filterProducts();
}

function closeProductModal() {
  const modal = document.getElementById('product-modal');
  if (modal) modal.style.display = 'none';
}

function filterProducts() {
  const searchInput = document.getElementById('modal-search');
  const listEl = document.getElementById('product-list');
  const btnManual = document.getElementById('btn-manual-add');
  const manualText = document.getElementById('manual-text');
  if (!listEl) return;

  const query = (searchInput ? searchInput.value : '').trim().toUpperCase();
  const filtered = allProducts.filter(p => {
    const nama = String(p.nama_barang || '').toUpperCase();
    const kat = String(p.kategori || '').toUpperCase();
    const kode = String(p.kode_barang || p.barcode || '').toUpperCase();
    return nama.includes(query) || kat.includes(query) || kode.includes(query);
  });

  if (btnManual && manualText) {
    if (query.length > 0) {
      manualText.textContent = query;
      btnManual.classList.remove('hidden');
    } else {
      btnManual.classList.add('hidden');
    }
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="text-center py-8 text-xs text-slate-400">
        Barang tidak ditemukan di stok. Klik tombol biru di atas untuk input manual.
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(p => {
    const nama = String(p.nama_barang || '');
    const kategori = String(p.kategori || '-');
    const stok = Number(p.stok ?? 0);
    const harga = getProductPriceForContext(p, kasirMode, selectedCustomerTier);

    return `
      <button type="button"
              onclick="selectProduct('${escapeHtml(nama).replace(/'/g, "\\'")}', '${escapeHtml(kategori).replace(/'/g, "\\'")}', ${harga}, ${stok})"
              class="w-full p-3 rounded-xl border border-slate-100 hover:border-blue-300 hover:bg-blue-50/60 flex items-center justify-between text-left transition-all">
        <div class="min-w-0 flex-1 pr-2">
          <p class="font-bold text-xs sm:text-sm text-slate-800 uppercase truncate">${escapeHtml(nama)}</p>
          <div class="flex items-center gap-2 mt-0.5">
            <span class="text-[10px] font-semibold text-slate-400 uppercase">${escapeHtml(kategori)}</span>
            <span class="text-[10px] font-bold ${stok <= 5 ? 'text-red-500' : 'text-emerald-600'}">Stok: ${stok}</span>
          </div>
        </div>
        <div class="text-right shrink-0">
          <p class="font-black text-xs sm:text-sm text-blue-600">${formatRupiah(harga)}</p>
        </div>
      </button>
    `;
  }).join('');
}

function selectManual() {
  const query = (document.getElementById('modal-search')?.value || '').trim().toUpperCase();
  if (!query) return;
  selectProduct(query, '-', 0, 0);
}

function selectProduct(nama, kategori = '-', harga = 0, stok = 0) {
  if (activeProductRowIndex === null || !kasirItems[activeProductRowIndex]) {
    kasirItems.push(createEmptyKasirRow());
    activeProductRowIndex = kasirItems.length - 1;
  }

  const row = kasirItems[activeProductRowIndex];
  row.nama = String(nama).toUpperCase();
  row.kategori = kategori || '-';
  row.harga = Number(harga) || 0;
  row.qty = Number(row.qty) > 0 ? Number(row.qty) : 1;
  row.subtotal = row.qty * row.harga;

  // Peringatan minimal order 500 pcs untuk undangan custom di Vi Printing
  if (getActiveShop() === 'Vi Printing' &&
      (row.kategori.toUpperCase().includes('UNDANGAN') || row.nama.includes('UNDANGAN')) &&
      row.nama.includes('CUSTOM') &&
      row.qty < 500) {
    row.qty = 500;
    row.subtotal = row.qty * row.harga;
  }

  closeProductModal();
  renderKasirRows();
  recalculateKasir(true);
}

// ==========================================
// KONFIRMASI SEBELUM SIMPAN PENJUALAN
// ==========================================
function bukaKonfirmasiPenjualan() {
  const payload = getKasirPayload();
  if (payload.items.length === 0) {
    Swal.fire('Keranjang Kosong', 'Pilih minimal satu barang atau jasa terlebih dahulu.', 'warning');
    return;
  }

  const modal = document.getElementById('modal-konfirmasi');
  const listEl = document.getElementById('rincian-barang-container');
  if (!modal || !listEl) return;

  listEl.innerHTML = payload.items.map((item, i) => `
    <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex justify-between items-start gap-2">
      <div>
        <p class="text-xs font-bold text-slate-800 uppercase">${i + 1}. ${escapeHtml(item.nama)}</p>
        <p class="text-[11px] text-slate-500">${item.qty} x ${formatRupiah(item.harga)} ${item.catatan ? `(${escapeHtml(item.catatan)})` : ''}</p>
      </div>
      <span class="text-xs font-black text-slate-800 shrink-0">${formatRupiah(item.subtotal)}</span>
    </div>
  `).join('');

  document.getElementById('konfirmasi-jenis').textContent = `${payload.jenisOrderan} (${payload.pelanggan})`;
  document.getElementById('konfirmasi-metode').textContent = payload.metode;
  document.getElementById('konfirmasi-subtotal').textContent = formatRupiah(payload.subtotal);

  const rowDiskon = document.getElementById('row-konfirmasi-diskon');
  if (payload.diskon > 0) {
    rowDiskon.classList.remove('hidden');
    document.getElementById('konfirmasi-diskon').textContent = `- ${formatRupiah(payload.diskon)}`;
  } else {
    rowDiskon.classList.add('hidden');
  }

  document.getElementById('konfirmasi-dp').textContent = formatRupiah(payload.dp);
  document.getElementById('konfirmasi-total').textContent = formatRupiah(payload.total);

  modal.classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
}

function tutupKonfirmasi() {
  const modal = document.getElementById('modal-konfirmasi');
  if (modal) modal.classList.add('hidden');
}

// ==========================================
// SCANNER BARCODE / QR KAMERA
// ==========================================
function bukaScanner(targetInputId = null) {
  currentTargetInputId = targetInputId;
  const modal = document.getElementById('scanner-modal');
  if (!modal) return;
  modal.classList.remove('hidden');

  if (typeof Html5Qrcode === 'undefined') {
    Swal.fire('Library Belum Siap', 'Modul kamera scanner belum termuat.', 'error');
    tutupScanner();
    return;
  }

  html5QrCode = new Html5Qrcode('reader');
  html5QrCode.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 240, height: 160 } },
    (decodedText) => {
      handleScanSuccess(decodedText);
    },
    () => {}
  ).catch(err => {
    console.error('Gagal membuka kamera:', err);
    Swal.fire('Kamera Tidak Tersedia', 'Pastikan izin kamera diaktifkan pada browser Anda.', 'warning');
    tutupScanner();
  });
}

function tutupScanner() {
  const modal = document.getElementById('scanner-modal');
  if (modal) modal.classList.add('hidden');

  if (html5QrCode) {
    html5QrCode.stop().then(() => {
      html5QrCode.clear();
      html5QrCode = null;
    }).catch(() => {
      html5QrCode = null;
    });
  }
}

function handleScanSuccess(code) {
  tutupScanner();
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) return;

  if (currentTargetInputId) {
    const targetEl = document.getElementById(currentTargetInputId);
    if (targetEl) {
      targetEl.value = cleanCode;
      targetEl.dispatchEvent(new Event('input'));
    }
    return;
  }

  // Cari barang berdasarkan kode_barang / barcode atau nama_barang
  const found = allProducts.find(p =>
    String(p.kode_barang || p.barcode || '').trim().toUpperCase() === cleanCode ||
    String(p.nama_barang || '').trim().toUpperCase() === cleanCode
  );

  if (found) {
    const emptyIdx = kasirItems.findIndex(i => !i.nama);
    activeProductRowIndex = emptyIdx !== -1 ? emptyIdx : kasirItems.length;
    if (emptyIdx === -1) kasirItems.push(createEmptyKasirRow());

    const harga = getProductPriceForContext(found, kasirMode, selectedCustomerTier);
    selectProduct(found.nama_barang, found.kategori || '-', harga, found.stok || 0);
    Swal.fire({ icon: 'success', title: found.nama_barang, timer: 900, showConfirmButton: false });
  } else {
    Swal.fire('Kode Tidak Dikenal', `Barcode "${cleanCode}" tidak ditemukan di database stok.`, 'info');
  }
}