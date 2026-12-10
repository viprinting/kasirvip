// ==========================================
// MANAJEMEN PELANGGAN & HARGA KHUSUS
// ==========================================

let selectedCustomerTier = 'UMUM';

function getCustomerTierByName(nama) {
  if (!nama) return 'UMUM';
  const clean = String(nama).trim().toUpperCase();
  const found = allPelanggan.find(p => String(p.nama || '').trim().toUpperCase() === clean);
  if (!found) return 'UMUM';
  const tipe = String(found.tipe || found.kategori || found.level || 'UMUM').toUpperCase();
  if (tipe.includes('GROSIR')) return 'GROSIR';
  if (tipe.includes('AGEN') || tipe.includes('RESELLER')) return 'AGEN';
  return 'UMUM';
}

function getProductPriceForContext(product, mode = 'penjualan', tier = 'UMUM') {
  if (!product) return 0;

  if (mode === 'pembelian') {
    return Number(product.harga_beli ?? product.modal ?? 0) || 0;
  }

  let basePrice = Number(product.harga_umum ?? product.harga ?? 0) || 0;

  if (tier === 'AGEN' && Number(product.harga_agen) > 0) {
    basePrice = Number(product.harga_agen);
  } else if (tier === 'GROSIR' && Number(product.harga_grosir) > 0) {
    basePrice = Number(product.harga_grosir);
  }

  // Penyesuaian harga kategori Undangan khusus Vi Printing (-Rp500 dari harga database)
  const shopName = getActiveShop();
  const kat = String(product.kategori || '').toUpperCase();
  const namaBarang = String(product.nama_barang || '').toUpperCase();
  if (shopName === 'Vi Printing' && (kat.includes('UNDANGAN') || namaBarang.includes('UNDANGAN'))) {
    basePrice = Math.max(0, basePrice - 500);
  }

  return basePrice;
}

// ==========================================
// MODAL PILIH PELANGGAN (KASIR)
// ==========================================
function openModalPelanggan() {
  const modal = document.getElementById('modalPelanggan');
  const searchInput = document.getElementById('searchModalPelanggan');
  if (!modal) return;

  modal.classList.remove('hidden');
  if (searchInput) {
    searchInput.value = '';
    setTimeout(() => searchInput.focus(), 80);
  }
  filterModalPelanggan();
}

function closeModalPelanggan() {
  const modal = document.getElementById('modalPelanggan');
  if (modal) modal.classList.add('hidden');
}

function filterModalPelanggan() {
  const input = document.getElementById('searchModalPelanggan');
  const listEl = document.getElementById('listDaftarPelanggan');
  const btnManual = document.getElementById('btn-manual-pelanggan');
  const manualText = document.getElementById('manual-text-pelanggan');
  if (!listEl) return;

  const query = (input ? input.value : '').trim();
  const qUpper = query.toUpperCase();

  // Opsi default Pelanggan Umum
  let itemsHtml = `
    <li>
      <button type="button" onclick="setKasirPelanggan('UMUM', 'UMUM')"
              class="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-blue-50 flex items-center justify-between transition-colors border-b border-slate-100">
        <div>
          <p class="font-bold text-slate-800 text-sm">UMUM</p>
          <p class="text-[11px] text-slate-400">Pelanggan Reguler / Walk-in</p>
        </div>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">UMUM</span>
      </button>
    </li>
  `;

  const filtered = allPelanggan.filter(p => {
    const nama = String(p.nama || '').toUpperCase();
    const hp = String(p.no_hp || p.telepon || '').toUpperCase();
    return nama.includes(qUpper) || hp.includes(qUpper);
  });

  filtered.forEach(p => {
    const nama = String(p.nama || '').trim();
    const hp = String(p.no_hp || p.telepon || '').trim();
    const tipe = String(p.tipe || p.kategori || 'UMUM').toUpperCase();
    const badgeColor = tipe.includes('GROSIR')
      ? 'bg-purple-100 text-purple-700'
      : (tipe.includes('AGEN') ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700');

    itemsHtml += `
      <li>
        <button type="button" onclick="setKasirPelanggan('${escapeHtml(nama).replace(/'/g, "\\'")}', '${escapeHtml(tipe).replace(/'/g, "\\'")}')"
                class="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-blue-50 flex items-center justify-between transition-colors">
          <div>
            <p class="font-bold text-slate-800 text-sm uppercase">${escapeHtml(nama)}</p>
            <p class="text-[11px] text-slate-400">${hp ? escapeHtml(hp) : 'Tanpa nomor HP'}</p>
          </div>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeColor}">${escapeHtml(tipe)}</span>
        </button>
      </li>
    `;
  });

  if (filtered.length === 0 && query !== '') {
    itemsHtml += `
      <li class="py-6 text-center text-xs text-slate-400">
        Tidak ditemukan di daftar pelanggan tersimpan.
      </li>
    `;
  }

  listEl.innerHTML = itemsHtml;

  if (btnManual && manualText) {
    if (query.length > 0) {
      manualText.textContent = query.toUpperCase();
      btnManual.classList.remove('hidden');
    } else {
      btnManual.classList.add('hidden');
    }
  }
}

function pilihPelangganManual() {
  const input = document.getElementById('searchModalPelanggan');
  const val = (input ? input.value : '').trim().toUpperCase();
  if (!val) {
    setKasirPelanggan('UMUM', 'UMUM');
    return;
  }
  const existingTier = getCustomerTierByName(val);
  setKasirPelanggan(val, existingTier);
}

function setKasirPelanggan(nama, tier = 'UMUM') {
  const inputPelanggan = document.getElementById('kasir-pelanggan');
  const badgeTier = document.getElementById('kasir-tier-badge');

  selectedCustomerTier = tier || getCustomerTierByName(nama);
  lastCustomerName = nama;
  lastCustomerType = selectedCustomerTier;

  if (inputPelanggan) inputPelanggan.value = nama;
  if (badgeTier) {
    badgeTier.textContent = selectedCustomerTier;
    badgeTier.className = 'text-[10px] font-black px-2 py-0.5 rounded-md ' +
      (selectedCustomerTier === 'GROSIR'
        ? 'bg-purple-100 text-purple-700'
        : selectedCustomerTier === 'AGEN'
          ? 'bg-amber-100 text-amber-700'
          : 'bg-slate-100 text-slate-600');
  }

  closeModalPelanggan();

  // Perbarui harga item di keranjang jika sedang mode penjualan
  if (currentTab === 'penjualan' && typeof refreshCartPricesByTier === 'function') {
    refreshCartPricesByTier();
  }
}

function newTrxSameCustomer() {
  const floating = document.getElementById('floating-new-trx');
  if (floating) floating.classList.add('hidden');

  if (currentTab !== 'penjualan') {
    changeTab('penjualan');
  } else if (typeof renderKasirForm === 'function') {
    renderKasirForm('penjualan');
  }

  if (lastCustomerName) {
    setTimeout(() => {
      setKasirPelanggan(lastCustomerName, lastCustomerType);
    }, 50);
  }
}

// ==========================================
// HALAMAN KELOLA PELANGGAN (KHUSUS ADMIN)
// ==========================================
function renderPelangganPage() {
  const container = document.getElementById('menu-container');
  if (!container) return;

  container.innerHTML = `
    <div class="bg-white rounded-3xl p-5 shadow-sm border border-slate-100 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-black text-slate-800">Data Pelanggan</h2>
          <p class="text-xs text-slate-400">Kelola daftar pelanggan & kategori harga khusus</p>
        </div>
        <button onclick="openFormPelangganModal()" class="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 active:scale-95 transition-all">
          <i data-lucide="user-plus" class="w-4 h-4"></i> Tambah Pelanggan
        </button>
      </div>

      <div class="relative">
        <i data-lucide="search" class="absolute left-3.5 top-3 w-4 h-4 text-slate-400"></i>
        <input type="text" id="filter-pelanggan-admin" oninput="renderPelangganListAdmin()"
               placeholder="Cari nama atau nomor telepon pelanggan..."
               class="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500">
      </div>

      <div id="admin-pelanggan-list" class="space-y-2"></div>
    </div>
  `;

  renderPelangganListAdmin();
  if (window.lucide) lucide.createIcons();
}

function renderPelangganListAdmin() {
  const listEl = document.getElementById('admin-pelanggan-list');
  const filterInput = document.getElementById('filter-pelanggan-admin');
  if (!listEl) return;

  const q = (filterInput ? filterInput.value : '').trim().toUpperCase();
  const filtered = allPelanggan.filter(p => {
    const nama = String(p.nama || '').toUpperCase();
    const hp = String(p.no_hp || p.telepon || '').toUpperCase();
    return nama.includes(q) || hp.includes(q);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="text-center py-10 text-slate-400 text-xs">
        Belum ada data pelanggan yang sesuai.
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(p => {
    const tipe = String(p.tipe || p.kategori || 'UMUM').toUpperCase();
    const hp = p.no_hp || p.telepon || '-';
    const alamat = p.alamat || '';
    return `
      <div class="p-3.5 rounded-2xl border border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <p class="font-bold text-slate-800 text-sm uppercase truncate">${escapeHtml(p.nama)}</p>
            <span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 shrink-0">${escapeHtml(tipe)}</span>
          </div>
          <p class="text-xs text-slate-500 mt-0.5">${escapeHtml(hp)} ${alamat ? '• ' + escapeHtml(alamat) : ''}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="openFormPelangganModal(${p.id})" class="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-blue-600">
            <i data-lucide="edit-3" class="w-4 h-4"></i>
          </button>
          <button onclick="deletePelanggan(${p.id}, '${escapeHtml(p.nama).replace(/'/g, "\\'")}')" class="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-red-600">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');

  if (window.lucide) lucide.createIcons();
}

function openFormPelangganModal(id = null) {
  const existing = id ? allPelanggan.find(p => p.id === id) : null;
  const html = `
    <div class="flex justify-between items-center mb-4">
      <h3 class="text-lg font-black text-slate-800">${existing ? 'Edit Pelanggan' : 'Tambah Pelanggan Baru'}</h3>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>
    <div class="space-y-3">
      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">NAMA PELANGGAN *</label>
        <input type="text" id="pel-nama" value="${existing ? escapeHtml(existing.nama) : ''}" class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-bold uppercase outline-none focus:ring-2 focus:ring-blue-500">
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">TIPE HARGA</label>
          <select id="pel-tipe" class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500 bg-white">
            <option value="UMUM" ${(!existing || (existing.tipe || '').toUpperCase() === 'UMUM') ? 'selected' : ''}>UMUM</option>
            <option value="AGEN" ${(existing && (existing.tipe || '').toUpperCase() === 'AGEN') ? 'selected' : ''}>AGEN / RESELLER</option>
            <option value="GROSIR" ${(existing && (existing.tipe || '').toUpperCase() === 'GROSIR') ? 'selected' : ''}>GROSIR</option>
          </select>
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">NO. WHATSAPP / HP</label>
          <input type="text" id="pel-hp" value="${existing ? escapeHtml(existing.no_hp || existing.telepon || '') : ''}" class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500" placeholder="08xxxxxxxxxx">
        </div>
      </div>
      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">ALAMAT / CATATAN</label>
        <input type="text" id="pel-alamat" value="${existing ? escapeHtml(existing.alamat || '') : ''}" class="w-full p-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500">
      </div>
      <div class="pt-3 flex gap-2">
        <button onclick="closeGeneralModal()" class="flex-1 py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100">Batal</button>
        <button onclick="savePelanggan(${existing ? existing.id : 'null'})" class="flex-1 py-2.5 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700">Simpan</button>
      </div>
    </div>
  `;
  openGeneralModal(html);
}

async function savePelanggan(id = null) {
  const nama = (document.getElementById('pel-nama')?.value || '').trim().toUpperCase();
  const tipe = document.getElementById('pel-tipe')?.value || 'UMUM';
  const no_hp = (document.getElementById('pel-hp')?.value || '').trim();
  const alamat = (document.getElementById('pel-alamat')?.value || '').trim();

  if (!nama) {
    Swal.fire('Nama Wajib Diisi', 'Silakan masukkan nama pelanggan.', 'warning');
    return;
  }

  showLoading(true);
  try {
    const payload = { nama, tipe, no_hp, alamat };
    let res;
    if (id) {
      res = await supabaseClient.from('pelanggan').update(payload).eq('id', id);
    } else {
      res = await supabaseClient.from('pelanggan').insert([payload]);
    }
    if (res.error) throw res.error;

    closeGeneralModal();
    await fetchAllData(false);
    Swal.fire({ icon: 'success', title: 'Tersimpan', timer: 1200, showConfirmButton: false });
  } catch (err) {
    Swal.fire('Gagal Menyimpan', err.message, 'error');
  } finally {
    showLoading(false);
  }
}

async function deletePelanggan(id, nama) {
  const confirm = await Swal.fire({
    title: 'Hapus Pelanggan?',
    text: `Data pelanggan "${nama}" akan dihapus permanen.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#ef4444',
    confirmButtonText: 'Ya, Hapus',
    cancelButtonText: 'Batal'
  });
  if (!confirm.isConfirmed) return;

  showLoading(true);
  try {
    const { error } = await supabaseClient.from('pelanggan').delete().eq('id', id);
    if (error) throw error;
    await fetchAllData(false);
    Swal.fire({ icon: 'success', title: 'Dihapus', timer: 1000, showConfirmButton: false });
  } catch (err) {
    Swal.fire('Gagal Menghapus', err.message, 'error');
  } finally {
    showLoading(false);
  }
}