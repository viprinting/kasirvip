// ==========================================
// KELOLA STOK & HARGA BARANG (KHUSUS ADMINISTRATOR)
// ==========================================

let filterStokMenipisOnly = false;

function renderStokAdmin() {
  const container = document.getElementById('menu-container');
  if (!container) return;

  const totalItem = allProducts.length;
  const totalUnit = allProducts.reduce((s, p) => s + (Number(p.stok) || 0), 0);
  const lowStockCount = allProducts.filter(p => (Number(p.stok) || 0) <= 5).length;

  const categories = [...new Set(
    allProducts.map(p => String(p.kategori || '').trim().toUpperCase()).filter(Boolean)
  )].sort();

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Header & Ringkasan Stok -->
      <div class="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-black text-slate-800">Manajemen Stok & Harga</h2>
            <p class="text-xs text-slate-400">Kelola katalog barang, harga bertingkat & stok fisik</p>
          </div>
          <button onclick="openModalTambahBarang()"
                  class="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 active:scale-95 transition-all">
            <i data-lucide="package-plus" class="w-4 h-4"></i> Tambah Barang
          </button>
        </div>

        <div class="grid grid-cols-3 gap-2.5">
          <div class="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <p class="text-[10px] font-bold text-slate-400 uppercase">Total Item</p>
            <p class="text-base sm:text-lg font-black text-slate-800 mt-0.5">${totalItem}</p>
          </div>
          <div class="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <p class="text-[10px] font-bold text-emerald-600 uppercase">Total Qty Stok</p>
            <p class="text-base sm:text-lg font-black text-emerald-900 mt-0.5">${totalUnit.toLocaleString('id-ID')}</p>
          </div>
          <button type="button" onclick="toggleFilterStokMenipis()"
                  class="p-3 rounded-2xl text-left border transition-all ${filterStokMenipisOnly ? 'bg-amber-500 text-white border-amber-500' : 'bg-amber-50/70 border-amber-100 text-amber-900'}">
            <p class="text-[10px] font-bold uppercase ${filterStokMenipisOnly ? 'text-amber-100' : 'text-amber-600'}">Stok &le; 5</p>
            <p class="text-base sm:text-lg font-black mt-0.5">${lowStockCount} Item</p>
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div class="relative sm:col-span-2">
            <i data-lucide="search" class="absolute left-3.5 top-3 w-4 h-4 text-slate-400"></i>
            <input type="text" id="stok-admin-search" oninput="filterStokAdminList()"
                   placeholder="Cari nama barang, kategori, atau barcode..."
                   class="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500">
          </div>
          <select id="stok-admin-kat-filter" onchange="filterStokAdminList()"
                  class="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none">
            <option value="">Semua Kategori</option>
            ${categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
          </select>
        </div>
      </div>

      <!-- Daftar Barang -->
      <div id="stok-admin-list" class="space-y-2.5"></div>
    </div>
  `;

  filterStokAdminList();
  if (window.lucide) lucide.createIcons();
}

function toggleFilterStokMenipis() {
  filterStokMenipisOnly = !filterStokMenipisOnly;
  renderStokAdmin();
}

function filterStokAdminList() {
  const listEl = document.getElementById('stok-admin-list');
  if (!listEl) return;

  const q = (document.getElementById('stok-admin-search')?.value || '').trim().toUpperCase();
  const katFilter = (document.getElementById('stok-admin-kat-filter')?.value || '').trim().toUpperCase();

  const filtered = allProducts.filter(p => {
    const nama = String(p.nama_barang || '').toUpperCase();
    const kat = String(p.kategori || '').toUpperCase();
    const kode = String(p.kode_barang || p.barcode || '').toUpperCase();
    const stok = Number(p.stok) || 0;

    if (filterStokMenipisOnly && stok > 5) return false;
    if (katFilter && kat !== katFilter) return false;
    if (q && !nama.includes(q) && !kat.includes(q) && !kode.includes(q)) return false;
    return true;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="bg-white rounded-3xl p-10 text-center text-xs text-slate-400 border border-slate-100">
        Tidak ada barang yang cocok dengan filter pencarian.
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered.map(p => {
    const stok = Number(p.stok) || 0;
    const hargaUmum = Number(p.harga_umum ?? p.harga ?? 0);
    const hargaAgen = Number(p.harga_agen ?? 0);
    const hargaGrosir = Number(p.harga_grosir ?? 0);
    const hargaBeli = Number(p.harga_beli ?? p.modal ?? 0);

    return `
      <div class="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 uppercase">${escapeHtml(p.kategori || 'UMUM')}</span>
            ${p.kode_barang ? `<span class="text-[10px] font-mono text-slate-400">#${escapeHtml(p.kode_barang)}</span>` : ''}
          </div>
          <p class="font-black text-slate-800 text-xs sm:text-sm uppercase">${escapeHtml(p.nama_barang)}</p>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            <span>Umum: <strong class="text-blue-600">${formatRupiah(hargaUmum)}</strong></span>
            ${hargaAgen > 0 ? `<span>Agen: <strong class="text-amber-600">${formatRupiah(hargaAgen)}</strong></span>` : ''}
            ${hargaGrosir > 0 ? `<span>Grosir: <strong class="text-purple-600">${formatRupiah(hargaGrosir)}</strong></span>` : ''}
            ${hargaBeli > 0 ? `<span>Modal: <strong class="text-slate-700">${formatRupiah(hargaBeli)}</strong></span>` : ''}
          </div>
        </div>

        <div class="flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
          <button type="button" onclick="openStockOpnameModal(${p.id})"
                  class="px-3 py-1.5 rounded-xl ${stok <= 5 ? 'bg-red-50 text-red-600 border-red-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'} border text-xs font-black flex items-center gap-1.5">
            <span>Stok: ${stok}</span>
            <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5"></i>
          </button>

          <button type="button" onclick="openEditBarangModal(${p.id})" title="Edit Harga & Detail"
                  class="p-2 rounded-xl bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200">
            <i data-lucide="edit-3" class="w-4 h-4"></i>
          </button>

          <button type="button" onclick="deleteBarangAdmin(${p.id}, '${escapeHtml(p.nama_barang).replace(/'/g, "\\'")}')" title="Hapus Barang"
                  class="p-2 rounded-xl bg-slate-50 hover:bg-red-50 text-slate-600 hover:text-red-600 border border-slate-200">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');

  if (window.lucide) lucide.createIcons();
}

// ==========================================
// MODAL TAMBAH BARANG BARU (DARI INDEX.HTML)
// ==========================================
function openModalTambahBarang() {
  const modal = document.getElementById('modal-tambah-barang');
  if (!modal) return;

  document.getElementById('add-nama-barang').value = '';
  document.getElementById('add-kategori-barang').value = '';
  document.getElementById('add-harga-umum').value = '';
  document.getElementById('add-stok-awal').value = '0';
  document.getElementById('warning-nama-barang')?.classList.add('hidden');
  document.getElementById('btn-simpan-barang').disabled = false;

  modal.classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
  setTimeout(() => document.getElementById('add-nama-barang')?.focus(), 80);
}

function closeModalTambahBarang() {
  const modal = document.getElementById('modal-tambah-barang');
  if (modal) modal.classList.add('hidden');
}

function cekNamaBarang() {
  const input = document.getElementById('add-nama-barang');
  const warning = document.getElementById('warning-nama-barang');
  const btn = document.getElementById('btn-simpan-barang');
  if (!input || !warning || !btn) return;

  const val = input.value.trim().toUpperCase();
  const isDuplicate = val.length > 0 && allProducts.some(
    p => String(p.nama_barang || '').trim().toUpperCase() === val
  );

  if (isDuplicate) {
    warning.classList.remove('hidden');
    btn.disabled = true;
    btn.classList.add('opacity-50', 'cursor-not-allowed');
  } else {
    warning.classList.add('hidden');
    btn.disabled = false;
    btn.classList.remove('opacity-50', 'cursor-not-allowed');
  }
}

async function simpanBarangBaru() {
  const nama_barang = (document.getElementById('add-nama-barang')?.value || '').trim().toUpperCase();
  const kategori = (document.getElementById('add-kategori-barang')?.value || 'UMUM').trim().toUpperCase() || 'UMUM';
  const harga_umum = Number(document.getElementById('add-harga-umum')?.value) || 0;
  const stok = Number(document.getElementById('add-stok-awal')?.value) || 0;

  if (!nama_barang) {
    Swal.fire('Nama Wajib Diisi', 'Masukkan nama barang terlebih dahulu.', 'warning');
    return;
  }

  showLoading(true);
  try {
    const payload = {
      nama_barang,
      kategori,
      harga_umum,
      stok
    };

    const { error } = await supabaseClient.from('stok').insert([payload]);
    if (error) throw error;

    closeModalTambahBarang();
    await fetchAllData(false);
    showLoading(false);

    Swal.fire({
      icon: 'success',
      title: 'Barang Ditambahkan',
      text: `${nama_barang} berhasil masuk ke database stok.`,
      timer: 1400,
      showConfirmButton: false
    });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Menyimpan Barang', err.message, 'error');
  }
}

// ==========================================
// EDIT BARANG & STOK OPNAME
// ==========================================
function openEditBarangModal(id) {
  const prod = allProducts.find(p => p.id === id);
  if (!prod) return;

  const html = `
    <div class="flex justify-between items-center mb-4">
      <h3 class="text-lg font-black text-slate-800">Edit Detail Barang</h3>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <div class="space-y-3">
      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">NAMA BARANG *</label>
        <input type="text" id="edit-brg-nama" value="${escapeHtml(prod.nama_barang)}"
               class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-bold uppercase outline-none focus:ring-2 focus:ring-blue-500">
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">KATEGORI</label>
          <input type="text" id="edit-brg-kat" value="${escapeHtml(prod.kategori || '')}"
                 class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-bold uppercase outline-none focus:ring-2 focus:ring-blue-500">
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">KODE / BARCODE</label>
          <input type="text" id="edit-brg-kode" value="${escapeHtml(prod.kode_barang || prod.barcode || '')}"
                 class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-mono uppercase outline-none focus:ring-2 focus:ring-blue-500">
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">HARGA MODAL / BELI</label>
          <input type="number" id="edit-brg-beli" value="${Number(prod.harga_beli ?? prod.modal ?? 0)}"
                 class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500">
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">HARGA UMUM</label>
          <input type="number" id="edit-brg-umum" value="${Number(prod.harga_umum ?? prod.harga ?? 0)}"
                 class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-bold text-blue-600 outline-none focus:ring-2 focus:ring-blue-500">
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">HARGA AGEN</label>
          <input type="number" id="edit-brg-agen" value="${Number(prod.harga_agen ?? 0)}"
                 class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-bold text-amber-600 outline-none focus:ring-2 focus:ring-blue-500">
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-500 mb-1">HARGA GROSIR</label>
          <input type="number" id="edit-brg-grosir" value="${Number(prod.harga_grosir ?? 0)}"
                 class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-bold text-purple-600 outline-none focus:ring-2 focus:ring-blue-500">
        </div>
      </div>

      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">JUMLAH STOK</label>
        <input type="number" id="edit-brg-stok" value="${Number(prod.stok ?? 0)}"
               class="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-black outline-none focus:ring-2 focus:ring-blue-500">
      </div>

      <div class="pt-3 flex gap-2">
        <button onclick="closeGeneralModal()" class="flex-1 py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100">Batal</button>
        <button onclick="updateBarangAdmin(${prod.id})" class="flex-1 py-2.5 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700">Simpan Perubahan</button>
      </div>
    </div>
  `;
  openGeneralModal(html);
}

async function updateBarangAdmin(id) {
  const nama_barang = (document.getElementById('edit-brg-nama')?.value || '').trim().toUpperCase();
  const kategori = (document.getElementById('edit-brg-kat')?.value || 'UMUM').trim().toUpperCase();
  const kode_barang = (document.getElementById('edit-brg-kode')?.value || '').trim().toUpperCase();
  const harga_beli = Number(document.getElementById('edit-brg-beli')?.value) || 0;
  const harga_umum = Number(document.getElementById('edit-brg-umum')?.value) || 0;
  const harga_agen = Number(document.getElementById('edit-brg-agen')?.value) || 0;
  const harga_grosir = Number(document.getElementById('edit-brg-grosir')?.value) || 0;
  const stok = Number(document.getElementById('edit-brg-stok')?.value) || 0;

  if (!nama_barang) {
    Swal.fire('Nama Wajib Diisi', 'Nama barang tidak boleh kosong.', 'warning');
    return;
  }

  showLoading(true);
  try {
    const payload = {
      nama_barang,
      kategori,
      kode_barang,
      harga_beli,
      harga_umum,
      harga_agen,
      harga_grosir,
      stok
    };

    // Bersihkan kolom jika ada kolom opsional yang tidak ada di skema Supabase
    for (let attempt = 0; attempt < 5; attempt++) {
      const { error } = await supabaseClient.from('stok').update(payload).eq('id', id);
      if (!error) break;
      const match = String(error.message || '').match(/Could not find the '([^']+)' column/);
      if (match && match[1] && Object.prototype.hasOwnProperty.call(payload, match[1])) {
        delete payload[match[1]];
        continue;
      }
      throw error;
    }

    closeGeneralModal();
    await fetchAllData(false);
    showLoading(false);
    Swal.fire({ icon: 'success', title: 'Data Barang Diperbarui', timer: 1200, showConfirmButton: false });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Memperbarui', err.message, 'error');
  }
}

function openStockOpnameModal(id) {
  const prod = allProducts.find(p => p.id === id);
  if (!prod) return;

  const html = `
    <div class="flex justify-between items-center mb-4">
      <div>
        <h3 class="text-lg font-black text-slate-800">Penyesuaian Stok</h3>
        <p class="text-xs text-slate-400 uppercase">${escapeHtml(prod.nama_barang)}</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <div class="space-y-3">
      <div class="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex justify-between items-center">
        <span class="text-xs font-bold text-slate-500">Stok Tercatat Saat Ini</span>
        <span class="text-base font-black text-slate-800">${Number(prod.stok) || 0}</span>
      </div>

      <div>
        <label class="block text-[11px] font-bold text-slate-500 mb-1">STOK FISIK BARU</label>
        <input type="number" id="opname-stok-baru" value="${Number(prod.stok) || 0}" min="0"
               class="w-full p-3 border border-slate-200 rounded-xl text-base font-black text-blue-600 outline-none focus:ring-2 focus:ring-blue-500">
      </div>

      <div class="pt-2 flex gap-2">
        <button onclick="closeGeneralModal()" class="flex-1 py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100">Batal</button>
        <button onclick="simpanStockOpname(${prod.id})" class="flex-1 py-2.5 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700">Update Stok</button>
      </div>
    </div>
  `;
  openGeneralModal(html);
}

async function simpanStockOpname(id) {
  const stokBaru = Number(document.getElementById('opname-stok-baru')?.value);
  if (isNaN(stokBaru) || stokBaru < 0) {
    Swal.fire('Angka Tidak Valid', 'Masukkan jumlah stok 0 atau lebih.', 'warning');
    return;
  }

  showLoading(true);
  try {
    const { error } = await supabaseClient.from('stok').update({ stok: stokBaru }).eq('id', id);
    if (error) throw error;

    closeGeneralModal();
    await fetchAllData(false);
    showLoading(false);
    Swal.fire({ icon: 'success', title: 'Stok Diperbarui', timer: 1000, showConfirmButton: false });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Update Stok', err.message, 'error');
  }
}

async function deleteBarangAdmin(id, nama) {
  const confirm = await Swal.fire({
    title: 'Hapus Barang?',
    text: `Barang "${nama}" akan dihapus dari katalog stok.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#ef4444',
    confirmButtonText: 'Ya, Hapus',
    cancelButtonText: 'Batal'
  });
  if (!confirm.isConfirmed) return;

  showLoading(true);
  try {
    const { error } = await supabaseClient.from('stok').delete().eq('id', id);
    if (error) throw error;

    await fetchAllData(false);
    showLoading(false);
    Swal.fire({ icon: 'success', title: 'Barang Dihapus', timer: 1000, showConfirmButton: false });
  } catch (err) {
    showLoading(false);
    Swal.fire('Gagal Menghapus', err.message, 'error');
  }
}