// ============================================================================
// js/realtime-app.js
// Realtime Supabase (transaksi, piutang, utang, stok, pelanggan, toko,
// metode_pembayaran, app_settings) dengan pemetaan saldo_field_key dinamis,
// syncDataAfterDisconnect, checkPendingOrdersCount, updatePendingNotification,
// handleNavLainnya, checkAppVersionOnWake, smart keyboard detector,
// changeTab (logo/panduan/versi/creator dari appConfig + tab Pengaturan Admin),
// showMenuAction, tooltips, dan bootstrap DOMContentLoaded.
// ============================================================================

const _rtState = {
  channel: null,
  connected: false,
  lastVersion: null,
  pendingCount: 0,
  balanceTimer: null,
  configTimer: null,
  isBooted: false
};

function _rtIsAdmin() {
  if (typeof isAdminMode !== 'undefined' && isAdminMode) return true;
  const shop = (typeof activeShopConfig !== 'undefined') ? activeShopConfig : null;
  return Boolean(shop && shop.is_admin);
}

function _rtGetSetting(key, fallback = '') {
  if (typeof getSetting === 'function') return getSetting(key, fallback);
  if (typeof appConfig !== 'undefined' && appConfig && appConfig.settings) {
    const v = appConfig.settings[key];
    return (v !== undefined && v !== null) ? v : fallback;
  }
  return fallback;
}

function _rtToast(type, msg, dur = 2600) {
  if (typeof toast === 'function') toast(type, msg, dur);
  else console.log(`[realtime:${type}] ${msg}`);
}

function _rtEsc(v) {
  if (typeof escapeHtml === 'function') return escapeHtml(v);
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function _rtAttr(v) {
  if (typeof escapeAttr === 'function') return escapeAttr(v);
  return _rtEsc(v).replace(/`/g, '&#96;');
}

function _rtGetSaldoFieldMap() {
  const map = {};
  const list = (typeof getPaymentMethods === 'function')
    ? getPaymentMethods({ includeInactive: false, includeBendahara: true })
    : ((typeof appConfig !== 'undefined' && Array.isArray(appConfig?.metode_pembayaran)) ? appConfig.metode_pembayaran : []);

  list.forEach((m) => {
    if (!m || !m.nama_db) return;
    const key = String(m.saldo_field_key || m.nama_db).trim();
    if (key) map[String(m.nama_db).trim()] = key;
  });
  return map;
}

function _rtScheduleBalanceRefresh() {
  clearTimeout(_rtState.balanceTimer);
  _rtState.balanceTimer = setTimeout(() => {
    if (typeof window.fetchBalances === 'function') {
      window.fetchBalances({ silent: true, saldoFieldMap: _rtGetSaldoFieldMap() }).catch(() => {});
    }
  }, 350);
}

function _rtScheduleConfigRefresh(tableName) {
  clearTimeout(_rtState.configTimer);
  _rtState.configTimer = setTimeout(async () => {
    try {
      if (typeof window.loadAppSettings === 'function') {
        await window.loadAppSettings({ force: true });
      }
      _rtApplyBrandingFromConfig();
      window.dispatchEvent(new CustomEvent('appConfigUpdated', { detail: { table: tableName } }));
      if (tableName === 'app_settings') {
        checkAppVersionOnWake({ silent: true });
      }
    } catch (err) {
      console.warn('[realtime] refresh config gagal:', err);
    }
  }, 450);
}

// ============================================================================
// SUPABASE REALTIME
// ============================================================================
function setupSupabaseRealtime() {
  if (!supabaseClient || typeof supabaseClient.channel !== 'function') return null;

  if (_rtState.channel) {
    try { supabaseClient.removeChannel(_rtState.channel); } catch (_) {}
    _rtState.channel = null;
  }

  const saldoMap = _rtGetSaldoFieldMap();
  window.saldoFieldKeyMap = saldoMap;

  const ch = supabaseClient.channel('kasir-modern-realtime');

  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'transaksi' }, (payload) => {
    _rtScheduleBalanceRefresh();
    window.dispatchEvent(new CustomEvent('realtimeTransaksi', { detail: payload }));
    if (document.getElementById('section-riwayat') && typeof window.fetchRiwayat === 'function') {
      window.fetchRiwayat({ silent: true }).catch(() => {});
    }
  });

  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'piutang' }, () => {
    _rtScheduleBalanceRefresh();
    checkPendingOrdersCount();
    if (document.getElementById('section-piutang') && typeof window.fetchPiutangList === 'function') {
      window.fetchPiutangList({ showLoading: false, silent: true });
    }
  });

  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'utang' }, () => {
    _rtScheduleBalanceRefresh();
    if (document.getElementById('section-utang') && typeof window.fetchUtangList === 'function') {
      window.fetchUtangList({ showLoading: false, silent: true });
    }
  });

  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'stok' }, () => {
    if (document.getElementById('section-kelola-stok') && typeof window.fetchKelolaStok === 'function') {
      window.fetchKelolaStok({ render: true });
    } else if (typeof window.fetchStok === 'function') {
      window.fetchStok({ silent: true });
    }
  });

  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'pelanggan' }, () => {
    if (document.getElementById('section-kelola-pelanggan') && typeof window.fetchKelolaPelanggan === 'function') {
      window.fetchKelolaPelanggan({ render: true });
    }
  });

  // Sinkronisasi konfigurasi otomatis antar perangkat
  ['toko', 'metode_pembayaran', 'app_settings'].forEach((cfgTable) => {
    ch.on('postgres_changes', { event: '*', schema: 'public', table: cfgTable }, () => {
      _rtScheduleConfigRefresh(cfgTable);
    });
  });

  ch.subscribe((status) => {
    const wasConnected = _rtState.connected;
    _rtState.connected = (status === 'SUBSCRIBED');
    if (status === 'SUBSCRIBED' && !wasConnected) {
      syncDataAfterDisconnect();
    }
  });

  _rtState.channel = ch;
  return ch;
}

async function syncDataAfterDisconnect() {
  if (!navigator.onLine || !supabaseClient) return false;
  try {
    if (typeof window.loadAppSettings === 'function') {
      await window.loadAppSettings({ force: true });
    }
    _rtApplyBrandingFromConfig();
    _rtScheduleBalanceRefresh();
    await checkPendingOrdersCount();
    return true;
  } catch (err) {
    console.warn('[realtime] syncDataAfterDisconnect gagal:', err);
    return false;
  }
}

// ============================================================================
// PENDING ORDERS BADGE & NOTIFICATION
// ============================================================================
async function checkPendingOrdersCount() {
  if (!supabaseClient) return _rtState.pendingCount;
  try {
    const pendingTbl = String(_rtGetSetting('pending_orders_table', '') || '').trim();
    if (pendingTbl) {
      const { count, error } = await supabaseClient
        .from(pendingTbl)
        .select('id', { count: 'exact', head: true })
        .not('status', 'in', '(SELESAI,BATAL,CANCEL,DIHAPUS)');
      if (!error && typeof count === 'number') {
        _rtState.pendingCount = count;
        updatePendingNotification(count);
        return count;
      }
    }
    const { count, error } = await supabaseClient
      .from('piutang')
      .select('id', { count: 'exact', head: true })
      .gt('sisa', 0);
    if (!error && typeof count === 'number') {
      _rtState.pendingCount = count;
      updatePendingNotification(count);
      return count;
    }
  } catch (err) {
    console.warn('[realtime] checkPendingOrdersCount error:', err);
  }
  return _rtState.pendingCount;
}

function updatePendingNotification(count = 0) {
  const n = Math.max(0, Number(count || 0));
  document.querySelectorAll('[data-pending-badge], #pending-badge, #nav-pending-badge').forEach((el) => {
    el.textContent = n > 99 ? '99+' : String(n);
    el.classList.toggle('hidden', n <= 0);
  });
}

// ============================================================================
// BRANDING & VERSION CHECK ON WAKE
// ============================================================================
function _rtApplyBrandingFromConfig() {
  const title = String(_rtGetSetting('app_title', '') || '').trim();
  const logoUrl = String(_rtGetSetting('logo_url', '') || '').trim();
  const version = String(_rtGetSetting('app_version', '') || '').trim();
  const creator = String(_rtGetSetting('creator_label', '') || '').trim();

  if (title) document.title = title;
  if (version && !_rtState.lastVersion) _rtState.lastVersion = version;

  document.querySelectorAll('[data-app-title]').forEach((el) => { if (title) el.textContent = title; });
  document.querySelectorAll('[data-app-version]').forEach((el) => { if (version) el.textContent = version; });
  document.querySelectorAll('[data-app-creator]').forEach((el) => { if (creator) el.textContent = creator; });
  if (logoUrl) {
    document.querySelectorAll('[data-app-logo]').forEach((el) => {
      if (el.tagName === 'IMG') el.src = logoUrl;
    });
  }
}

async function checkAppVersionOnWake(options = {}) {
  if (!supabaseClient || !navigator.onLine) return false;
  try {
    const { data, error } = await supabaseClient
      .from('app_settings')
      .select('value')
      .eq('key', 'app_version')
      .maybeSingle();
    if (error || !data) return false;
    const remoteVer = String(data.value || '').trim();
    if (!remoteVer) return false;

    if (!_rtState.lastVersion) {
      _rtState.lastVersion = remoteVer;
      return false;
    }
    if (remoteVer !== _rtState.lastVersion) {
      _rtState.lastVersion = remoteVer;
      if (!options.silent) {
        _rtToast('info', `Versi baru tersedia (${remoteVer}). Memuat ulang aplikasi...`, 2200);
      }
      setTimeout(() => {
        if ('caches' in window) {
          caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).finally(() => location.reload());
        } else {
          location.reload();
        }
      }, 1500);
      return true;
    }
  } catch (_) {}
  return false;
}

// ============================================================================
// SMART KEYBOARD DETECTOR & TOOLTIPS
// ============================================================================
function _rtInitKeyboardDetector() {
  document.addEventListener('keydown', (e) => {
    const enabled = String(_rtGetSetting('enable_admin_shortcut', 'true')) !== 'false';
    if (!enabled) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      if (typeof window.showAdminLoginModal === 'function') {
        window.showAdminLoginModal();
      } else if (typeof window.toggleAdminMode === 'function') {
        window.toggleAdminMode();
      }
    }
    if (e.key === 'Escape') {
      document.querySelectorAll('[id^="modal-"]').forEach((m) => {
        if (!m.classList.contains('hidden')) {
          m.classList.add('hidden');
          m.style.display = 'none';
        }
      });
    }
  });
}

function initTooltips() {
  document.querySelectorAll('[data-tooltip]').forEach((el) => {
    if (!el.getAttribute('title')) {
      el.setAttribute('title', el.getAttribute('data-tooltip') || '');
    }
  });
}

// ============================================================================
// NAVIGASI UTAMA: changeTab, handleNavLainnya, showMenuAction
// ============================================================================
function _rtSetActiveNavButton(tabName) {
  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    const isMatch = btn.getAttribute('data-nav-tab') === tabName;
    btn.classList.toggle('active', isMatch);
    btn.setAttribute('aria-current', isMatch ? 'page' : 'false');
  });
}

function changeTab(tabName) {
  const tab = String(tabName || '').trim().toLowerCase();
  _rtSetActiveNavButton(tab);
  const container = document.getElementById('menu-container');
  if (!container) return;

  if (tab === 'utang' && typeof window.fetchUtangList === 'function') {
    window.fetchUtangList({ showLoading: true });
    return;
  }
  if (tab === 'piutang' && typeof window.fetchPiutangList === 'function') {
    window.fetchPiutangList({ showLoading: true });
    return;
  }
  if (tab === 'transfer' && typeof window.showTransferForm === 'function') {
    window.showTransferForm();
    return;
  }
  if (tab === 'cancel' && typeof window.fetchCancelList === 'function') {
    window.fetchCancelList({ showLoading: true });
    return;
  }
  if (tab === 'pending' && typeof window.fetchPendingOrders === 'function') {
    window.fetchPendingOrders({ showLoading: true });
    return;
  }
  if (tab === 'stok' && typeof window.fetchKelolaStok === 'function') {
    window.fetchKelolaStok();
    return;
  }
  if (tab === 'pelanggan' && typeof window.fetchKelolaPelanggan === 'function') {
    window.fetchKelolaPelanggan();
    return;
  }
  if (tab === 'pengaturan' && typeof window.showPengaturanAdmin === 'function') {
    window.showPengaturanAdmin();
    return;
  }
  if (tab === 'riwayat' && typeof window.fetchRiwayat === 'function') {
    window.fetchRiwayat();
    return;
  }
  if (tab === 'lainnya') {
    handleNavLainnya();
    return;
  }
  if (tab === 'panduan') {
    const panduanUrl = String(_rtGetSetting('panduan_pdf_url', '') || '').trim();
    if (panduanUrl) {
      window.open(panduanUrl, '_blank', 'noopener');
    } else {
      _rtToast('info', 'URL panduan PDF belum diatur di Pengaturan Global.');
    }
    return;
  }
  if (tab === 'penjualan' && typeof window.showPenjualanForm === 'function') {
    window.showPenjualanForm();
    return;
  }
  if (tab === 'pembelian' && typeof window.showPembelianForm === 'function') {
    window.showPembelianForm();
    return;
  }

  _rtApplyBrandingFromConfig();
}

function handleNavLainnya() {
  const container = document.getElementById('menu-container');
  if (!container) return;

  const title = String(_rtGetSetting('app_title', 'Kasir Modern') || 'Kasir Modern');
  const version = String(_rtGetSetting('app_version', '1.0.0') || '1.0.0');
  const creator = String(_rtGetSetting('creator_label', '') || '');
  const logoUrl = String(_rtGetSetting('logo_url', '') || '');
  const panduanUrl = String(_rtGetSetting('panduan_pdf_url', '') || '');

  const tile = (label, desc, icon, color, action) => [
    `<button type="button" onclick="${action}" class="modern-card p-4 text-left hover:shadow-md transition-all flex items-start gap-3">`,
    `  <div class="w-10 h-10 rounded-xl ${color} flex items-center justify-center shrink-0"><i data-lucide="${icon}" class="w-5 h-5"></i></div>`,
    `  <div class="min-w-0"><p class="text-sm font-black text-slate-800">${_rtEsc(label)}</p><p class="text-[11px] text-slate-500 mt-0.5">${_rtEsc(desc)}</p></div>`,
    '</button>'
  ].join('\n');

  container.innerHTML = [
    '<div id="section-lainnya" class="space-y-4">',
    '  <div class="modern-card p-4 sm:p-5 flex items-center gap-3.5">',
    logoUrl
      ? `    <img src="${_rtAttr(logoUrl)}" alt="Logo" class="w-12 h-12 rounded-2xl object-contain bg-slate-50 border border-slate-200 p-1">`
      : '    <div class="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0"><i data-lucide="layout-grid" class="w-6 h-6"></i></div>',
    '    <div class="min-w-0">',
    `      <h2 class="text-base font-black text-slate-800 truncate">${_rtEsc(title)}</h2>`,
    `      <p class="text-xs text-slate-500">Versi ${_rtEsc(version)}${creator ? ' • ' + _rtEsc(creator) : ''}</p>`,
    '    </div>',
    '  </div>',
    '  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">',
    tile('Utang Supplier', 'Catat & lunasi utang satuan / multi-pay', 'credit-card', 'bg-rose-100 text-rose-600', "changeTab('utang')"),
    tile('Piutang Pelanggan', 'Pantau tagihan DP & pelunasan', 'hand-coins', 'bg-amber-100 text-amber-600', "changeTab('piutang')"),
    tile('Transfer Dompet', 'Pindah buku saldo antar rekening', 'arrow-left-right', 'bg-indigo-100 text-indigo-600', "changeTab('transfer')"),
    tile('Pesanan Pending', 'Antrean order belum selesai / DP', 'clock', 'bg-blue-100 text-blue-600', "changeTab('pending')"),
    tile('Riwayat Cancel', 'Arsip audit transaksi dibatalkan', 'ban', 'bg-slate-200 text-slate-700', "changeTab('cancel')"),
    tile('Kelola Stok', 'Tambah barang, edit harga & kategori', 'package', 'bg-emerald-100 text-emerald-600', "changeTab('stok')"),
    tile('Kelola Pelanggan', 'Edit data & warna badge member', 'users', 'bg-teal-100 text-teal-600', "changeTab('pelanggan')"),
    _rtIsAdmin() ? tile('Pengaturan Admin', 'Kelola cabang, dompet & global', 'settings-2', 'bg-purple-100 text-purple-600', "changeTab('pengaturan')") : '',
    panduanUrl ? tile('Panduan PDF', 'Buka dokumen petunjuk penggunaan', 'book-open', 'bg-sky-100 text-sky-600', "changeTab('panduan')") : '',
    '  </div>',
    '</div>'
  ].join('\n');

  if (typeof refreshIcons === 'function') refreshIcons(container);
}

function showMenuAction(action) {
  changeTab(action);
}

// ============================================================================
// BOOTSTRAP DOMContentLoaded (loadAppSettings() terlebih dahulu)
// ============================================================================
async function _rtBootstrapApp() {
  if (_rtState.isBooted) return;
  _rtState.isBooted = true;

  try {
    if (typeof window.loadAppSettings === 'function') {
      await window.loadAppSettings({ force: false });
    }
  } catch (err) {
    console.warn('[realtime] loadAppSettings saat boot gagal:', err);
  }

  _rtApplyBrandingFromConfig();
  _rtInitKeyboardDetector();
  initTooltips();
  setupSupabaseRealtime();
  checkPendingOrdersCount();

  window.addEventListener('online', () => {
    _rtToast('success', 'Koneksi kembali online. Menyinkronkan data...');
    syncDataAfterDisconnect();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkAppVersionOnWake({ silent: false });
      checkPendingOrdersCount();
    }
  });

  if (typeof refreshIcons === 'function') refreshIcons();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', _rtBootstrapApp);
} else {
  _rtBootstrapApp();
}

window.setupSupabaseRealtime = setupSupabaseRealtime;
window.syncDataAfterDisconnect = syncDataAfterDisconnect;
window.checkPendingOrdersCount = checkPendingOrdersCount;
window.updatePendingNotification = updatePendingNotification;
window.handleNavLainnya = handleNavLainnya;
window.checkAppVersionOnWake = checkAppVersionOnWake;
window.changeTab = changeTab;
window.showMenuAction = showMenuAction;
window.initTooltips = initTooltips;