// ==========================================
// IDENTITAS TOKO, ROLE, SALDO HEADER & NAVIGASI
// ==========================================

function getActiveShop() {
  return localStorage.getItem('shopName') || '';
}

function getActiveShopAddress() {
  return localStorage.getItem('shopAddress') || '';
}

function isAdminRole() {
  return getActiveShop() === 'Administrator';
}

function selectShop(name, address) {
  localStorage.setItem('shopName', name);
  localStorage.setItem('shopAddress', address);
  document.getElementById('shop-selector').style.display = 'none';
  initAppUI();
}

async function loginAdmin() {
  const { value: pin } = await Swal.fire({
    title: 'Login Administrator',
    input: 'password',
    inputLabel: 'Masukkan PIN Akses Penuh',
    inputPlaceholder: '••••',
    inputAttributes: {
      maxlength: 10,
      autocapitalize: 'off',
      autocorrect: 'off'
    },
    showCancelButton: true,
    confirmButtonText: 'Masuk',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#1e293b'
  });

  if (!pin) return;
  if (pin !== ADMIN_PIN) {
    Swal.fire('PIN Salah', 'PIN Administrator tidak sesuai.', 'error');
    return;
  }

  localStorage.setItem('shopName', 'Administrator');
  localStorage.setItem('shopAddress', 'Akses Penuh');
  document.getElementById('shop-selector').style.display = 'none';
  initAppUI();
}

async function resetShop() {
  const res = await Swal.fire({
    title: 'Ganti Akun / Toko?',
    text: 'Anda akan kembali ke layar pemilihan identitas toko.',
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Ya, Ganti',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#ef4444'
  });

  if (res.isConfirmed) {
    localStorage.removeItem('shopName');
    localStorage.removeItem('shopAddress');
    document.getElementById('shop-selector').style.display = 'flex';
    if (window.lucide) lucide.createIcons();
  }
}

function applyModePintas() {
  if (isModePintas) {
    document.body.classList.add('mode-pintas-active');
  } else {
    document.body.classList.remove('mode-pintas-active');
  }
}

function toggleModePintas() {
  isModePintas = !isModePintas;
  localStorage.setItem('modePintas', isModePintas ? 'true' : 'false');
  applyModePintas();
  closeGeneralModal();
  if (currentTab === 'penjualan' && typeof renderKasirForm === 'function') {
    renderKasirForm('penjualan');
  }
}

function initAppUI() {
  const shopName = getActiveShop();
  if (!shopName) return;

  // Update badge identitas pada Header
  const idNameEl = document.getElementById('identity-name');
  const idIconWrap = document.getElementById('identity-icon-wrapper');
  if (idNameEl) idNameEl.textContent = shopName;

  if (idIconWrap) {
    let badgeHtml = `<i data-lucide="user" class="w-3.5 h-3.5 text-slate-500"></i>`;
    if (shopName === 'Muflih Print') {
      badgeHtml = `<span class="text-[11px] font-black text-orange-600">M</span>`;
    } else if (shopName === 'Vi Printing') {
      badgeHtml = `<span class="text-[11px] font-black text-purple-600">V</span>`;
    } else if (shopName === 'BLIMI') {
      badgeHtml = `<span class="text-[11px] font-black text-blue-600">B</span>`;
    } else if (shopName === 'Administrator') {
      badgeHtml = `<i data-lucide="shield-check" class="w-3.5 h-3.5 text-slate-800"></i>`;
    }
    idIconWrap.innerHTML = badgeHtml;
  }

  // Atur visibilitas tab berdasarkan role
  const navPenjualan = document.getElementById('nav-penjualan');
  const navStok = document.getElementById('nav-stok');
  const navPelanggan = document.getElementById('nav-pelanggan');

  if (isAdminRole()) {
    // Batasan Admin: tidak melakukan transaksi penjualan, akses penuh ke menu lainnya
    if (navPenjualan) navPenjualan.classList.add('opacity-50');
    if (navStok) {
      navStok.classList.remove('hidden');
      navStok.classList.add('flex');
    }
    if (navPelanggan) {
      navPelanggan.classList.remove('hidden');
      navPelanggan.classList.add('flex');
    }
    if (currentTab === 'penjualan') {
      currentTab = 'pembelian';
    }
  } else {
    if (navPenjualan) navPenjualan.classList.remove('opacity-50');
    if (navStok) {
      navStok.classList.add('hidden');
      navStok.classList.remove('flex');
    }
    if (navPelanggan) {
      navPelanggan.classList.add('hidden');
      navPelanggan.classList.remove('flex');
    }
    if (currentTab === 'stok' || currentTab === 'pelanggan') {
      currentTab = 'penjualan';
    }
  }

  applyModePintas();
  if (window.lucide) lucide.createIcons();

  // Render skeleton saldo terlebih dahulu, lalu muat data dari Supabase
  renderBalanceSkeleton();
  fetchAllData(true);
}

function renderBalanceSkeleton() {
  const container = document.getElementById('balance-container');
  if (!container) return;
  container.innerHTML = `
    <div class="flex gap-2 w-full animate-pulse">
      <div class="h-10 bg-slate-100 rounded-xl flex-1"></div>
      <div class="h-10 bg-slate-100 rounded-xl flex-1"></div>
    </div>
  `;
}

// ==========================================
// AMBIL DATA DARI SUPABASE & HITUNG SALDO
// ==========================================
async function fetchAllData(withLoader = false) {
  if (withLoader) showLoading(true);
  try {
    const [resStok, resTrx, resPelanggan] = await Promise.all([
      supabaseClient.from('stok').select('*').order('nama_barang', { ascending: true }),
      supabaseClient.from('transaksi').select('*').order('id', { ascending: false }),
      supabaseClient.from('pelanggan').select('*').order('nama', { ascending: true })
    ]);

    if (resStok.error) throw resStok.error;
    if (resTrx.error) throw resTrx.error;

    allProducts = resStok.data || [];
    allTransactions = resTrx.data || [];
    allPelanggan = (resPelanggan && !resPelanggan.error) ? (resPelanggan.data || []) : [];

    // Filter pesanan online / pending
    pendingOrdersList = allTransactions.filter(t => {
      const status = String(t.status || '').toUpperCase();
      return status === 'PENDING' || status === 'ONLINE';
    });

    updateHeaderBalances();
    updatePendingBadge();
    renderActiveTab();
  } catch (err) {
    console.error('Gagal memuat data:', err);
    Swal.fire('Koneksi Bermasalah', err.message || 'Gagal mengambil data dari Supabase.', 'error');
  } finally {
    if (withLoader) showLoading(false);
  }
}

function updateHeaderBalances() {
  const container = document.getElementById('balance-container');
  if (!container) return;

  const shopName = getActiveShop();
  const isAdmin = isAdminRole();

  let saldoCash = 0;
  let saldoRekening = 0;

  allTransactions.forEach(t => {
    const status = String(t.status || '').toUpperCase();
    if (status === 'BATAL' || status === 'PENDING' || status === 'ONLINE') return;

    const tokoTrx = String(t.toko || '').trim();
    if (!isAdmin && tokoTrx && tokoTrx.toLowerCase() !== shopName.toLowerCase()) {
      return;
    }

    const kat = String(t.kat || t.kategori || '').toUpperCase();
    const metode = String(t.metode || '').toUpperCase();
    const nominal = Number(t.dp ?? t.bayar ?? t.total ?? 0) || 0;

    if (kat === 'PENJUALAN' || kat === 'PELUNASAN PIUTANG' || kat === 'PEMASUKAN') {
      if (metode.includes('REK') || metode.includes('TRANSFER') || metode.includes('QRIS')) {
        saldoRekening += nominal;
      } else {
        saldoCash += nominal;
      }
    } else if (kat === 'PEMBELIAN' || kat === 'OPERASIONAL' || kat === 'PELUNASAN UTANG' || kat === 'REFUND') {
      if (metode.includes('REK') || metode.includes('TRANSFER') || metode.includes('QRIS')) {
        saldoRekening -= nominal;
      } else {
        saldoCash -= nominal;
      }
    } else if (kat === 'TRANSFER') {
      // Transfer internal antar akun kas
      const arah = String(t.keterangan || '').toUpperCase();
      if (arah.includes('CASH KE REKENING')) {
        saldoCash -= nominal;
        saldoRekening += nominal;
      } else if (arah.includes('REKENING KE CASH')) {
        saldoRekening -= nominal;
        saldoCash += nominal;
      }
    }
  });

  // Label khusus sesuai pengaturan BLIMI & toko lainnya
  const labelCash = shopName === 'BLIMI' ? 'Cash' : (isAdmin ? 'Total Cash' : `Cash ${shopName}`);
  const labelRek = 'Rekening';

  container.innerHTML = `
    <div class="grid grid-cols-2 gap-2 w-full">
      <div class="bg-emerald-50/80 border border-emerald-100 px-2.5 py-1.5 rounded-xl flex items-center justify-between">
        <div>
          <p class="text-[8px] font-bold text-emerald-600 uppercase tracking-wider leading-none">${escapeHtml(labelCash)}</p>
          <p class="text-xs sm:text-sm font-black text-emerald-950 mt-0.5 leading-tight">${formatRupiah(saldoCash)}</p>
        </div>
        <div class="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 hidden sm:flex items-center justify-center">
          <i data-lucide="banknote" class="w-3.5 h-3.5"></i>
        </div>
      </div>

      <div class="bg-blue-50/80 border border-blue-100 px-2.5 py-1.5 rounded-xl flex items-center justify-between">
        <div>
          <p class="text-[8px] font-bold text-blue-600 uppercase tracking-wider leading-none">${escapeHtml(labelRek)}</p>
          <p class="text-xs sm:text-sm font-black text-blue-950 mt-0.5 leading-tight">${formatRupiah(saldoRekening)}</p>
        </div>
        <div class="w-6 h-6 rounded-lg bg-blue-500/10 text-blue-600 hidden sm:flex items-center justify-center">
          <i data-lucide="landmark" class="w-3.5 h-3.5"></i>
        </div>
      </div>
    </div>
  `;

  if (window.lucide) lucide.createIcons();
}

function updatePendingBadge() {
  const badge = document.getElementById('pending-badge');
  const tooltip = document.getElementById('pending-tooltip');
  const countText = document.getElementById('pending-count-text');

  const count = pendingOrdersList.length;
  if (!badge) return;

  if (count > 0) {
    badge.textContent = count;
    badge.classList.remove('hidden');
    if (countText) countText.textContent = count;
    if (tooltip) {
      tooltip.classList.remove('hidden');
      setTimeout(() => {
        tooltip.classList.add('hidden');
      }, 5000);
    }
  } else {
    badge.classList.add('hidden');
    if (tooltip) tooltip.classList.add('hidden');
  }
}

// ==========================================
// NAVIGASI TAB & RENDER KONTEN UTAMA
// ==========================================
function changeTab(tabName) {
  if (tabName === 'penjualan' && isAdminRole()) {
    Swal.fire({
      icon: 'info',
      title: 'Akses Dibatasi',
      text: 'Akun Administrator tidak melakukan input transaksi penjualan. Silakan pilih identitas toko untuk kasir penjualan.',
      confirmButtonColor: '#2563eb'
    });
    return;
  }

  currentTab = tabName;

  // Reset active class pada seluruh tombol nav
  const navIds = ['penjualan', 'pembelian', 'operasional', 'stok', 'pelanggan', 'riwayat', 'lainnya'];
  navIds.forEach(id => {
    const btn = document.getElementById(`nav-${id}`);
    if (btn) btn.classList.remove('nav-active');
  });

  const activeBtn = document.getElementById(`nav-${tabName}`);
  if (activeBtn) activeBtn.classList.add('nav-active');

  renderActiveTab();
}

function renderActiveTab() {
  const menuContainer = document.getElementById('menu-container');
  const riwayatContainer = document.getElementById('riwayat-container');
  if (!menuContainer || !riwayatContainer) return;

  if (currentTab === 'riwayat') {
    menuContainer.classList.add('hidden');
    riwayatContainer.classList.remove('hidden');
    if (typeof renderRiwayatPage === 'function') {
      renderRiwayatPage();
    }
    return;
  }

  riwayatContainer.classList.add('hidden');
  menuContainer.classList.remove('hidden');

  if (currentTab === 'penjualan' || currentTab === 'pembelian') {
    if (typeof renderKasirForm === 'function') {
      renderKasirForm(currentTab);
    }
  } else if (currentTab === 'operasional') {
    if (typeof renderOperasionalForm === 'function') {
      renderOperasionalForm();
    }
  } else if (currentTab === 'stok') {
    if (typeof renderStokAdmin === 'function') {
      renderStokAdmin();
    }
  } else if (currentTab === 'pelanggan') {
    if (typeof renderPelangganPage === 'function') {
      renderPelangganPage();
    }
  }
}

// ==========================================
// MENU LAINNYA & GENERAL MODAL
// ==========================================
function handleNavLainnya() {
  const pendingCount = pendingOrdersList.length;
  const shopName = getActiveShop();

  const html = `
    <div class="flex justify-between items-center mb-5">
      <div>
        <h3 class="text-lg font-black text-slate-800">Menu Lainnya</h3>
        <p class="text-xs text-slate-400">Kelola utang, piutang, transfer & pesanan</p>
      </div>
      <button onclick="closeGeneralModal()" class="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500">
        <i data-lucide="x" class="w-5 h-5"></i>
      </button>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
      <button onclick="closeGeneralModal(); if(typeof showMultiPiutangModal==='function') showMultiPiutangModal();"
              class="p-4 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200/60 flex flex-col items-center text-center gap-2 transition-all active:scale-95">
        <div class="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-sm">
          <i data-lucide="hand-coins" class="w-5 h-5"></i>
        </div>
        <span class="text-xs font-bold text-amber-950">Piutang Pelanggan</span>
      </button>

      <button onclick="closeGeneralModal(); if(typeof showMultiUtangModal==='function') showMultiUtangModal();"
              class="p-4 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200/60 flex flex-col items-center text-center gap-2 transition-all active:scale-95">
        <div class="w-11 h-11 rounded-2xl bg-rose-500 text-white flex items-center justify-center shadow-sm">
          <i data-lucide="receipt" class="w-5 h-5"></i>
        </div>
        <span class="text-xs font-bold text-rose-950">Utang Supplier</span>
      </button>

      <button onclick="closeGeneralModal(); if(typeof showTransferForm==='function') showTransferForm();"
              class="p-4 rounded-2xl bg-blue-50 hover:bg-blue-100 border border-blue-200/60 flex flex-col items-center text-center gap-2 transition-all active:scale-95">
        <div class="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
          <i data-lucide="arrow-left-right" class="w-5 h-5"></i>
        </div>
        <span class="text-xs font-bold text-blue-950">Transfer Saldo</span>
      </button>

      <button onclick="closeGeneralModal(); if(typeof fetchPendingOrders==='function') fetchPendingOrders();"
              class="relative p-4 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/60 flex flex-col items-center text-center gap-2 transition-all active:scale-95">
        ${pendingCount > 0 ? `<span class="absolute top-2.5 right-2.5 bg-indigo-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">${pendingCount}</span>` : ''}
        <div class="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
          <i data-lucide="clock" class="w-5 h-5"></i>
        </div>
        <span class="text-xs font-bold text-indigo-950">Pesanan Pending</span>
      </button>

      <button onclick="closeGeneralModal(); if(typeof fetchCancelList==='function') fetchCancelList();"
              class="p-4 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex flex-col items-center text-center gap-2 transition-all active:scale-95">
        <div class="w-11 h-11 rounded-2xl bg-slate-700 text-white flex items-center justify-center shadow-sm">
          <i data-lucide="rotate-ccw" class="w-5 h-5"></i>
        </div>
        <span class="text-xs font-bold text-slate-800">Riwayat Batal</span>
      </button>

      <button onclick="toggleModePintas()"
              class="p-4 rounded-2xl ${isModePintas ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-emerald-50 text-emerald-950 border-emerald-200/60'} border flex flex-col items-center text-center gap-2 transition-all active:scale-95">
        <div class="w-11 h-11 rounded-2xl ${isModePintas ? 'bg-white/20 text-white' : 'bg-emerald-600 text-white'} flex items-center justify-center shadow-sm">
          <i data-lucide="zap" class="w-5 h-5"></i>
        </div>
        <span class="text-xs font-bold">Mode Pintas: ${isModePintas ? 'ON' : 'OFF'}</span>
      </button>
    </div>

    <div class="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
      <span class="text-[11px] font-semibold text-slate-400">Toko Aktif: <strong class="text-slate-700">${escapeHtml(shopName)}</strong></span>
      <button onclick="closeGeneralModal(); fetchAllData(true);" class="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1">
        <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Sinkronkan Data
      </button>
    </div>
  `;

  openGeneralModal(html);
}

function openGeneralModal(htmlContent) {
  const modal = document.getElementById('general-modal');
  const content = document.getElementById('modalContent');
  if (!modal || !content) return;

  content.innerHTML = htmlContent;
  content.scrollTop = 0;
  modal.classList.remove('hidden');

  if (window.lucide) lucide.createIcons();
  setTimeout(handleModalScroll, 50);
}

function closeGeneralModal() {
  const modal = document.getElementById('general-modal');
  if (modal) modal.classList.add('hidden');
}

function handleModalScroll() {
  const content = document.getElementById('modalContent');
  const indicator = document.getElementById('scroll-indicator');
  if (!content || !indicator) return;

  const isScrollable = content.scrollHeight > content.clientHeight + 10;
  const isAtBottom = content.scrollTop + content.clientHeight >= content.scrollHeight - 15;

  if (isScrollable && !isAtBottom) {
    indicator.classList.remove('opacity-0', 'scale-75');
    indicator.classList.add('opacity-100', 'scale-100');
  } else {
    indicator.classList.add('opacity-0', 'scale-75');
    indicator.classList.remove('opacity-100', 'scale-100');
  }
}

// ==========================================
// SUPABASE REALTIME SUBSCRIPTION
// ==========================================
function setupSupabaseRealtime() {
  if (!supabaseClient || SUPABASE_URL.includes('YOUR_PROJECT_ID')) return;

  supabaseClient
    .channel('pos-realtime-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'transaksi' }, () => {
      fetchAllData(false);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stok' }, () => {
      fetchAllData(false);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pelanggan' }, () => {
      fetchAllData(false);
    })
    .subscribe();
}

// ==========================================
// INISIALISASI SAAT HALAMAN DIMUAT
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  if (window.lucide) lucide.createIcons();

  const savedShop = getActiveShop();
  if (savedShop) {
    document.getElementById('shop-selector').style.display = 'none';
    initAppUI();
  }

  setupSupabaseRealtime();
});