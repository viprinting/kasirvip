// ============================================================================
// js/pengaturan-admin.js
// UI Khusus Administrator dengan 3 sub-tab CRUD langsung ke Supabase:
//   1. Kelola Toko / Cabang (tabel toko)
//   2. Kelola Metode Pembayaran & Dompet (tabel metode_pembayaran)
//   3. Pengaturan Global (tabel app_settings) + ganti password SHA-256
// ============================================================================

const _cfgState = {
  activeSubTab: 'toko', // 'toko' | 'metode' | 'global'
  tokoRows: [],
  metodeRows: [],
  settingsMap: {},
  isSaving: false
};

function _cfgEsc(v) {
  if (typeof escapeHtml === 'function') return escapeHtml(v);
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function _cfgAttr(v) {
  if (typeof escapeAttr === 'function') return escapeAttr(v);
  return _cfgEsc(v).replace(/`/g, '&#96;');
}
function _cfgToast(type, msg, dur = 2800) {
  if (typeof toast === 'function') toast(type, msg, dur);
  else console.log(`[pengaturan:${type}] ${msg}`);
}
function _cfgIsAdmin() {
  if (typeof isAdminMode !== 'undefined' && isAdminMode) return true;
  const shop = (typeof activeShopConfig !== 'undefined') ? activeShopConfig : null;
  return Boolean(shop && shop.is_admin);
}

async function _cfgSha256(plainText) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(plainText || '')));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function _cfgRefreshAppConfig() {
  if (typeof window.loadAppSettings === 'function') {
    await window.loadAppSettings({ force: true });
  }
  window.dispatchEvent(new CustomEvent('appConfigUpdated'));
}

async function showPengaturanAdmin(targetId = 'menu-container', subTab = null) {
  const container = document.getElementById(targetId || 'menu-container');
  if (!container) return;

  if (!_cfgIsAdmin()) {
    container.innerHTML = [
      '<div class="modern-card p-8 text-center space-y-2">',
      '  <div class="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto"><i data-lucide="shield-alert" class="w-6 h-6"></i></div>',
      '  <h2 class="text-base font-black text-slate-800">Akses Khusus Administrator</h2>',
      '  <p class="text-xs text-slate-500">Halaman pengaturan toko, dompet, dan konfigurasi global hanya dapat dibuka dalam mode Administrator.</p>',
      '</div>'
    ].join('\n');
    if (typeof refreshIcons === 'function') refreshIcons(container);
    return;
  }

  if (subTab) _cfgState.activeSubTab = subTab;
  await _cfgLoadAll();
  _renderPengaturanAdmin(container);
}

async function _cfgLoadAll() {
  if (!supabaseClient) return;
  try {
    const [tokoRes, metRes, setRes] = await Promise.all([
      supabaseClient.from('toko').select('*').order('urutan', { ascending: true }),
      supabaseClient.from('metode_pembayaran').select('*').order('urutan', { ascending: true }),
      supabaseClient.from('app_settings').select('*')
    ]);
    if (!tokoRes.error && Array.isArray(tokoRes.data)) _cfgState.tokoRows = tokoRes.data;
    if (!metRes.error && Array.isArray(metRes.data)) _cfgState.metodeRows = metRes.data;
    if (!setRes.error && Array.isArray(setRes.data)) {
      const map = {};
      setRes.data.forEach((r) => { if (r && r.key) map[r.key] = (r.value_json !== undefined ? r.value_json : r.value); });
      _cfgState.settingsMap = map;
    }
  } catch (err) {
    _cfgToast('error', err.message || 'Gagal memuat pengaturan.', 3500);
  }
}

function _renderPengaturanAdmin(container) {
  const tab = _cfgState.activeSubTab;
  const tabBtn = (id, label, icon) => {
    const active = tab === id;
    return `<button type="button" onclick="showPengaturanAdmin('menu-container', '${id}')" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition-all ${active ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}"><i data-lucide="${icon}" class="w-3.5 h-3.5"></i><span>${label}</span></button>`;
  };

  let bodyHtml = '';
  if (tab === 'toko') bodyHtml = _cfgRenderTokoTab();
  else if (tab === 'metode') bodyHtml = _cfgRenderMetodeTab();
  else bodyHtml = _cfgRenderGlobalTab();

  container.innerHTML = [
    '<div id="section-pengaturan-admin" class="space-y-4">',
    '  <div class="modern-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">',
    '    <div>',
    '      <h2 class="text-base sm:text-lg font-black text-slate-800 flex items-center gap-2"><i data-lucide="settings-2" class="w-5 h-5 text-indigo-600"></i><span>Pengaturan Administrator</span></h2>',
    '      <p class="text-xs text-slate-500 mt-0.5">Seluruh perubahan disimpan langsung ke Supabase &amp; menyinkronkan perangkat lain</p>',
    '    </div>',
    '    <button type="button" onclick="paksaUpdateSemuaPerangkat()" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold"><i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i><span>Paksa Update Perangkat</span></button>',
    '  </div>',
    `  <div class="flex flex-wrap gap-2">${tabBtn('toko', 'Kelola Toko / Cabang', 'store')}${tabBtn('metode', 'Metode Pembayaran & Dompet', 'wallet')}${tabBtn('global', 'Pengaturan Global', 'sliders')}</div>`,
    bodyHtml,
    '</div>'
  ].join('\n');

  if (typeof refreshIcons === 'function') refreshIcons(container);
}

// ============================================================================
// SUB-TAB 1: KELOLA TOKO / CABANG
// ============================================================================
function _cfgRenderTokoTab() {
  const rows = _cfgState.tokoRows.map((t) => {
    const aktif = t.is_aktif !== false;
    return [
      '<div class="modern-card p-4 space-y-2">',
      '  <div class="flex items-start justify-between gap-2">',
      '    <div>',
      `      <p class="text-sm font-black text-slate-800">${_cfgEsc(t.label_tampil || t.nama || t.kode)} <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${_cfgEsc(t.kode)}</span></p>`,
      `      <p class="text-[11px] text-slate-500 mt-0.5">${_cfgEsc(t.alamat || '-')} • ${_cfgEsc(t.telepon || '-')}</p>`,
      '    </div>',
      `    <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${aktif ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'}">${aktif ? 'AKTIF' : 'NONAKTIF'}</span>`,
      '  </div>',
      '  <div class="flex flex-wrap gap-1 text-[10px] font-bold">',
      `    <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-600">Urutan: ${t.urutan ?? 0}</span>`,
      `    <span class="px-2 py-0.5 rounded bg-blue-50 text-blue-700">Cash: ${_cfgEsc(t.default_cash_metode || '-')}</span>`,
      t.is_mode_pintas ? '<span class="px-2 py-0.5 rounded bg-amber-50 text-amber-700">Mode Pintas</span>' : '',
      t.is_jenis_orderan ? '<span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">Jenis Orderan</span>' : '',
      t.is_bendahara ? '<span class="px-2 py-0.5 rounded bg-purple-50 text-purple-700">Bendahara</span>' : '',
      '  </div>',
      '  <div class="flex justify-end gap-1.5 pt-1">',
      `    <button type="button" onclick="_cfgToggleTokoAktif('${_cfgAttr(t.kode)}', ${!aktif})" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold">${aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>`,
      `    <button type="button" onclick="_cfgEditTokoForm('${_cfgAttr(t.kode)}')" class="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-700 text-white text-[11px] font-bold">Edit</button>`,
      '  </div>',
      '</div>'
    ].join('\n');
  }).join('\n');

  return [
    '<div class="space-y-3">',
    '  <div class="flex justify-end"><button type="button" onclick="_cfgEditTokoForm(null)" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black"><i data-lucide="plus" class="w-4 h-4"></i><span>Tambah Cabang</span></button></div>',
    `  <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">${rows || '<div class="modern-card p-6 text-center text-xs text-slate-400">Belum ada data cabang.</div>'}</div>`,
    '</div>'
  ].join('\n');
}

async function _cfgToggleTokoAktif(kode, nextVal) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient.from('toko').update({ is_aktif: nextVal }).eq('kode', kode);
  if (error) { _cfgToast('error', error.message); return; }
  _cfgToast('success', `Cabang ${kode} ${nextVal ? 'diaktifkan' : 'dinonaktifkan'}.`);
  await _cfgRefreshAppConfig();
  showPengaturanAdmin('menu-container', 'toko');
}

function _cfgEditTokoForm(kode) {
  const t = kode ? _cfgState.tokoRows.find((r) => String(r.kode) === String(kode)) : null;
  if (typeof _ensureAdminModalHost === 'function') _ensureAdminModalHost();
  document.getElementById('adm-modal-title').innerHTML = t ? `Edit Cabang (${_cfgEsc(t.kode)})` : 'Tambah Cabang Baru';
  document.getElementById('adm-modal-body').innerHTML = [
    '<div class="grid grid-cols-2 gap-2.5">',
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Kode *</label><input id="tk-kode" value="${_cfgAttr(t?.kode || '')}" ${t ? 'readonly' : ''} class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase"></div>`,
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Inisial</label><input id="tk-inisial" value="${_cfgAttr(t?.inisial || '')}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold uppercase"></div>`,
    '</div>',
    `<div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Label Tampil / Nama *</label><input id="tk-label" value="${_cfgAttr(t?.label_tampil || t?.nama || '')}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"></div>`,
    `<div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Alamat</label><input id="tk-alamat" value="${_cfgAttr(t?.alamat || '')}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"></div>`,
    '<div class="grid grid-cols-2 gap-2.5">',
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Telepon / WA</label><input id="tk-telp" value="${_cfgAttr(t?.telepon || '')}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"></div>`,
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Metode Cash Default</label><input id="tk-cash" value="${_cfgAttr(t?.default_cash_metode || '')}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"></div>`,
    '</div>',
    '<div class="grid grid-cols-2 gap-2.5">',
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Warna</label><input id="tk-warna" value="${_cfgAttr(t?.warna || 'blue')}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"></div>`,
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Urutan</label><input type="number" id="tk-urutan" value="${Number(t?.urutan ?? 1)}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"></div>`,
    '</div>',
    `<div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Filter Kategori (pisah koma)</label><input id="tk-kat-filter" value="${_cfgAttr(Array.isArray(t?.kategori_filter) ? t.kategori_filter.join(', ') : (t?.kategori_filter || ''))}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"></div>`,
    `<div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Daftar Jenis Orderan (pisah koma)</label><input id="tk-jenis-list" value="${_cfgAttr(Array.isArray(t?.jenis_orderan_list) ? t.jenis_orderan_list.join(', ') : (t?.jenis_orderan_list || ''))}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"></div>`,
    '<div class="flex flex-wrap gap-4 pt-1 text-xs font-bold text-slate-700">',
    `  <label class="flex items-center gap-1.5"><input type="checkbox" id="tk-pintas" ${t?.is_mode_pintas ? 'checked' : ''}><span>Mode Pintas</span></label>`,
    `  <label class="flex items-center gap-1.5"><input type="checkbox" id="tk-jenis" ${t?.is_jenis_orderan ? 'checked' : ''}><span>Jenis Orderan</span></label>`,
    `  <label class="flex items-center gap-1.5"><input type="checkbox" id="tk-bend" ${t?.is_bendahara ? 'checked' : ''}><span>Bendahara</span></label>`,
    '</div>'
  ].join('\n');
  document.getElementById('adm-modal-footer').innerHTML = [
    '<button type="button" onclick="_admCloseModal()" class="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-bold">Batal</button>',
    '<button type="button" onclick="_cfgSaveToko()" class="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black">Simpan Cabang</button>'
  ].join('\n');
  if (typeof _admOpenModal === 'function') _admOpenModal();
}

async function _cfgSaveToko() {
  if (!supabaseClient) return;
  const kode = String(document.getElementById('tk-kode')?.value || '').trim().toUpperCase();
  const label = String(document.getElementById('tk-label')?.value || '').trim();
  if (!kode || !label) { _cfgToast('warning', 'Kode dan Label Tampil wajib diisi.'); return; }
  const payload = {
    kode,
    inisial: String(document.getElementById('tk-inisial')?.value || kode.slice(0, 2)).trim().toUpperCase(),
    label_tampil: label,
    nama: label,
    alamat: String(document.getElementById('tk-alamat')?.value || '').trim() || null,
    telepon: String(document.getElementById('tk-telp')?.value || '').trim() || null,
    default_cash_metode: String(document.getElementById('tk-cash')?.value || '').trim() || null,
    warna: String(document.getElementById('tk-warna')?.value || 'blue').trim(),
    urutan: parseInt(document.getElementById('tk-urutan')?.value || '1', 10) || 1,
    kategori_filter: String(document.getElementById('tk-kat-filter')?.value || '').split(',').map((s) => s.trim()).filter(Boolean),
    jenis_orderan_list: String(document.getElementById('tk-jenis-list')?.value || '').split(',').map((s) => s.trim()).filter(Boolean),
    is_mode_pintas: Boolean(document.getElementById('tk-pintas')?.checked),
    is_jenis_orderan: Boolean(document.getElementById('tk-jenis')?.checked),
    is_bendahara: Boolean(document.getElementById('tk-bend')?.checked),
    is_aktif: true
  };
  const { error } = await supabaseClient.from('toko').upsert(payload, { onConflict: 'kode' });
  if (error) { _cfgToast('error', error.message); return; }
  if (typeof _admCloseModal === 'function') _admCloseModal();
  _cfgToast('success', `Cabang ${label} tersimpan.`);
  await _cfgRefreshAppConfig();
  showPengaturanAdmin('menu-container', 'toko');
}

// ============================================================================
// SUB-TAB 2: KELOLA METODE PEMBAYARAN & DOMPET
// ============================================================================
function _cfgRenderMetodeTab() {
  const rows = _cfgState.metodeRows.map((m) => {
    const aktif = m.is_aktif !== false;
    return [
      '<div class="modern-card p-4 space-y-2">',
      '  <div class="flex items-start justify-between gap-2">',
      '    <div>',
      `      <p class="text-sm font-black text-slate-800">${_cfgEsc(m.label_tampil || m.nama_db)} <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${_cfgEsc(m.nama_db)}</span></p>`,
      `      <p class="text-[11px] font-mono text-slate-500 mt-0.5">saldo_field_key: <b>${_cfgEsc(m.saldo_field_key || '-')}</b> • Toko: ${_cfgEsc(m.toko_kode || 'SEMUA')}</p>`,
      '    </div>',
      `    <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${aktif ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'}">${aktif ? 'AKTIF' : 'NONAKTIF'}</span>`,
      '  </div>',
      '  <div class="flex flex-wrap gap-1 text-[10px] font-bold">',
      m.butuh_referensi ? '<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800">Butuh Referensi</span>' : '',
      m.is_bendahara ? '<span class="px-2 py-0.5 rounded bg-purple-100 text-purple-800">Bendahara</span>' : '',
      `    <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-600">Urutan: ${m.urutan ?? 0}</span>`,
      '  </div>',
      '  <div class="flex justify-end gap-1.5 pt-1">',
      `    <button type="button" onclick="_cfgToggleMetodeAktif('${_cfgAttr(m.nama_db)}', ${!aktif})" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold">${aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>`,
      `    <button type="button" onclick="_cfgEditMetodeForm('${_cfgAttr(m.nama_db)}')" class="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-700 text-white text-[11px] font-bold">Edit</button>`,
      '  </div>',
      '</div>'
    ].join('\n');
  }).join('\n');

  return [
    '<div class="space-y-3">',
    '  <div class="flex justify-end"><button type="button" onclick="_cfgEditMetodeForm(null)" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black"><i data-lucide="plus" class="w-4 h-4"></i><span>Tambah Dompet</span></button></div>',
    `  <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">${rows || '<div class="modern-card p-6 text-center text-xs text-slate-400">Belum ada metode pembayaran.</div>'}</div>`,
    '</div>'
  ].join('\n');
}

async function _cfgToggleMetodeAktif(namaDb, nextVal) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient.from('metode_pembayaran').update({ is_aktif: nextVal }).eq('nama_db', namaDb);
  if (error) { _cfgToast('error', error.message); return; }
  _cfgToast('success', `Metode ${namaDb} ${nextVal ? 'diaktifkan' : 'dinonaktifkan'}.`);
  await _cfgRefreshAppConfig();
  showPengaturanAdmin('menu-container', 'metode');
}

function _cfgEditMetodeForm(namaDb) {
  const m = namaDb ? _cfgState.metodeRows.find((r) => String(r.nama_db) === String(namaDb)) : null;
  if (typeof _ensureAdminModalHost === 'function') _ensureAdminModalHost();
  document.getElementById('adm-modal-title').innerHTML = m ? `Edit Dompet (${_cfgEsc(m.nama_db)})` : 'Tambah Metode / Dompet';
  document.getElementById('adm-modal-body').innerHTML = [
    '<div class="grid grid-cols-2 gap-2.5">',
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">nama_db *</label><input id="mt-db" value="${_cfgAttr(m?.nama_db || '')}" ${m ? 'readonly' : ''} class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"></div>`,
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">saldo_field_key</label><input id="mt-saldo-key" value="${_cfgAttr(m?.saldo_field_key || '')}" placeholder="cth: saldo_bca" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"></div>`,
    '</div>',
    '<div class="grid grid-cols-2 gap-2.5">',
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Label Tampil *</label><input id="mt-label" value="${_cfgAttr(m?.label_tampil || '')}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"></div>`,
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Label Singkat</label><input id="mt-singkat" value="${_cfgAttr(m?.label_singkat || '')}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"></div>`,
    '</div>',
    '<div class="grid grid-cols-3 gap-2">',
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Ikon Lucide</label><input id="mt-ikon" value="${_cfgAttr(m?.ikon || 'wallet')}" class="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"></div>`,
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Warna</label><input id="mt-warna" value="${_cfgAttr(m?.warna || 'blue')}" class="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"></div>`,
    `  <div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Urutan</label><input type="number" id="mt-urutan" value="${Number(m?.urutan ?? 1)}" class="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"></div>`,
    '</div>',
    `<div><label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Relasi Kode Toko (opsional)</label><input id="mt-toko" value="${_cfgAttr(m?.toko_kode || '')}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono uppercase"></div>`,
    '<div class="flex flex-wrap gap-4 pt-1 text-xs font-bold text-slate-700">',
    `  <label class="flex items-center gap-1.5"><input type="checkbox" id="mt-ref" ${m?.butuh_referensi ? 'checked' : ''}><span>Butuh Referensi</span></label>`,
    `  <label class="flex items-center gap-1.5"><input type="checkbox" id="mt-bend" ${m?.is_bendahara ? 'checked' : ''}><span>Khusus Bendahara</span></label>`,
    '</div>'
  ].join('\n');
  document.getElementById('adm-modal-footer').innerHTML = [
    '<button type="button" onclick="_admCloseModal()" class="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-bold">Batal</button>',
    '<button type="button" onclick="_cfgSaveMetode()" class="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black">Simpan Dompet</button>'
  ].join('\n');
  if (typeof _admOpenModal === 'function') _admOpenModal();
}

async function _cfgSaveMetode() {
  if (!supabaseClient) return;
  const namaDb = String(document.getElementById('mt-db')?.value || '').trim();
  const label = String(document.getElementById('mt-label')?.value || '').trim();
  if (!namaDb || !label) { _cfgToast('warning', 'nama_db dan Label Tampil wajib diisi.'); return; }
  const payload = {
    nama_db: namaDb,
    label_tampil: label,
    label_singkat: String(document.getElementById('mt-singkat')?.value || label).trim(),
    saldo_field_key: String(document.getElementById('mt-saldo-key')?.value || '').trim() || null,
    ikon: String(document.getElementById('mt-ikon')?.value || 'wallet').trim(),
    warna: String(document.getElementById('mt-warna')?.value || 'blue').trim(),
    urutan: parseInt(document.getElementById('mt-urutan')?.value || '1', 10) || 1,
    toko_kode: String(document.getElementById('mt-toko')?.value || '').trim().toUpperCase() || null,
    butuh_referensi: Boolean(document.getElementById('mt-ref')?.checked),
    is_bendahara: Boolean(document.getElementById('mt-bend')?.checked),
    is_aktif: true
  };
  const { error } = await supabaseClient.from('metode_pembayaran').upsert(payload, { onConflict: 'nama_db' });
  if (error) { _cfgToast('error', error.message); return; }
  if (typeof _admCloseModal === 'function') _admCloseModal();
  _cfgToast('success', `Metode ${label} tersimpan.`);
  await _cfgRefreshAppConfig();
  showPengaturanAdmin('menu-container', 'metode');
}

// ============================================================================
// SUB-TAB 3: PENGATURAN GLOBAL + GANTI PASSWORD ADMIN SHA-256
// ============================================================================
function _cfgVal(key, fallback = '') {
  const v = _cfgState.settingsMap[key];
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function _cfgRenderGlobalTab() {
  const inp = (id, label, val, placeholder = '') =>
    `<div><label for="${id}" class="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">${label}</label><input id="${id}" value="${_cfgAttr(val)}" placeholder="${_cfgAttr(placeholder)}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500"></div>`;

  const shortcutOn = _cfgVal('enable_admin_shortcut', 'true') !== 'false';

  return [
    '<div class="grid grid-cols-1 lg:grid-cols-12 gap-4">',
    '  <div class="lg:col-span-8 modern-card p-4 sm:p-5 space-y-3">',
    '    <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Konfigurasi Aplikasi Global</h3>',
    '    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">',
    inp('sg-title', 'Judul Aplikasi', _cfgVal('app_title', '')),
    inp('sg-version', 'Versi Aplikasi', _cfgVal('app_version', '1.0.0')),
    inp('sg-logo', 'URL Logo', _cfgVal('logo_url', '')),
    inp('sg-panduan', 'URL Panduan PDF', _cfgVal('panduan_pdf_url', '')),
    inp('sg-creator', 'Creator Label', _cfgVal('creator_label', '')),
    inp('sg-apps-script', 'Apps Script Webhook URL', _cfgVal('apps_script_url', '')),
    inp('sg-max-toko', 'Batas Maksimal Toko', _cfgVal('max_shops', '10')),
    inp('sg-fallback-kode', 'Fallback Kode Toko', _cfgVal('fallback_shop_kode', '')),
    '    </div>',
    inp('sg-hidden-kw', 'Hidden Keywords Non-Admin (pisah koma)', _cfgVal('hidden_keywords_non_admin', '')),
    inp('sg-special-items', 'Special Single Items (pisah koma)', _cfgVal('special_single_items', '')),
    inp('sg-nota-cfg', 'Konfigurasi Nota (JSON)', _cfgVal('nota_config', '{}')),
    inp('sg-excel-cfg', 'Konfigurasi Excel (JSON)', _cfgVal('excel_config', '{}')),
    `    <label class="flex items-center gap-2 text-xs font-bold text-slate-700 pt-1 cursor-pointer"><input type="checkbox" id="sg-shortcut" class="w-4 h-4 accent-indigo-600" ${shortcutOn ? 'checked' : ''}><span>Aktifkan shortcut keyboard Ctrl+M</span></label>`,
    '    <div class="pt-2"><button type="button" onclick="_cfgSaveGlobal()" class="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm">Simpan Pengaturan Global</button></div>',
    '  </div>',
    '  <div class="lg:col-span-4 modern-card p-4 sm:p-5 space-y-3">',
    '    <h3 class="text-xs font-extrabold uppercase tracking-wider text-rose-600">Ganti Password Admin (SHA-256)</h3>',
    '    <p class="text-[11px] text-slate-500">Password hanya disimpan dalam bentuk hash SHA-256 di tabel <code>app_settings</code>.</p>',
    '    <input type="password" id="sg-pw-baru" placeholder="Password admin baru" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none">',
    '    <input type="password" id="sg-pw-konf" placeholder="Ulangi password baru" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none">',
    '    <button type="button" onclick="_cfgSaveAdminPassword()" class="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-700 text-white text-xs font-black">Perbarui Hash Password</button>',
    '  </div>',
    '</div>'
  ].join('\n');
}

async function _cfgSaveGlobal() {
  if (_cfgState.isSaving || !supabaseClient) return;
  const parseMaybeJson = (raw, fallback) => {
    const t = String(raw || '').trim();
    if (!t) return fallback;
    try { return JSON.parse(t); } catch (_) { return fallback; }
  };
  const nowIso = new Date().toISOString();
  const entries = [
    { key: 'app_title', value_json: String(document.getElementById('sg-title')?.value || '').trim(), updated_at: nowIso },
    { key: 'app_version', value_json: String(document.getElementById('sg-version')?.value || '1.0.0').trim(), updated_at: nowIso },
    { key: 'logo_url', value_json: String(document.getElementById('sg-logo')?.value || '').trim(), updated_at: nowIso },
    { key: 'panduan_pdf_url', value_json: String(document.getElementById('sg-panduan')?.value || '').trim(), updated_at: nowIso },
    { key: 'creator_label', value_json: String(document.getElementById('sg-creator')?.value || '').trim(), updated_at: nowIso },
    { key: 'apps_script_url', value_json: String(document.getElementById('sg-apps-script')?.value || '').trim(), updated_at: nowIso },
    { key: 'max_shops', value_json: parseInt(document.getElementById('sg-max-toko')?.value || '10', 10) || 10, updated_at: nowIso },
    { key: 'fallback_shop_kode', value_json: String(document.getElementById('sg-fallback-kode')?.value || '').trim().toUpperCase(), updated_at: nowIso },
    { key: 'hidden_keywords_non_admin', value_json: String(document.getElementById('sg-hidden-kw')?.value || '').split(',').map((s) => s.trim()).filter(Boolean), updated_at: nowIso },
    { key: 'special_single_items', value_json: String(document.getElementById('sg-special-items')?.value || '').split(',').map((s) => s.trim()).filter(Boolean), updated_at: nowIso },
    { key: 'nota_config', value_json: parseMaybeJson(document.getElementById('sg-nota-cfg')?.value, {}), updated_at: nowIso },
    { key: 'excel_config', value_json: parseMaybeJson(document.getElementById('sg-excel-cfg')?.value, {}), updated_at: nowIso },
    { key: 'enable_admin_shortcut', value_json: Boolean(document.getElementById('sg-shortcut')?.checked), updated_at: nowIso }
  ];

  _cfgState.isSaving = true;
  if (typeof showLoading === 'function') showLoading('Menyimpan pengaturan global...');
  try {
    const { error } = await supabaseClient.from('app_settings').upsert(entries, { onConflict: 'key' });
    if (error) throw error;
    _cfgToast('success', 'Pengaturan global berhasil disimpan.');
    await _cfgRefreshAppConfig();
    showPengaturanAdmin('menu-container', 'global');
  } catch (err) {
    _cfgToast('error', err.message, 4000);
  } finally {
    _cfgState.isSaving = false;
    if (typeof hideLoading === 'function') hideLoading();
  }
}

async function _cfgSaveAdminPassword() {
  if (!supabaseClient) return;
  const p1 = String(document.getElementById('sg-pw-baru')?.value || '');
  const p2 = String(document.getElementById('sg-pw-konf')?.value || '');
  if (p1.length < 6) { _cfgToast('warning', 'Password minimal 6 karakter.'); return; }
  if (p1 !== p2) { _cfgToast('warning', 'Konfirmasi password tidak cocok.'); return; }
  const hash = await _cfgSha256(p1);
  const { error } = await supabaseClient
    .from('app_settings')
    .upsert({ key: 'admin_password_hash', value_json: hash, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) { _cfgToast('error', error.message); return; }
  document.getElementById('sg-pw-baru').value = '';
  document.getElementById('sg-pw-konf').value = '';
  _cfgToast('success', 'Password Admin (SHA-256) berhasil diperbarui.');
  await _cfgRefreshAppConfig();
}

window.showPengaturanAdmin = showPengaturanAdmin;
window._cfgToggleTokoAktif = _cfgToggleTokoAktif;
window._cfgEditTokoForm = _cfgEditTokoForm;
window._cfgSaveToko = _cfgSaveToko;
window._cfgToggleMetodeAktif = _cfgToggleMetodeAktif;
window._cfgEditMetodeForm = _cfgEditMetodeForm;
window._cfgSaveMetode = _cfgSaveMetode;
window._cfgSaveGlobal = _cfgSaveGlobal;
window._cfgSaveAdminPassword = _cfgSaveAdminPassword;