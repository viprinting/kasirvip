// ==========================================
// KONFIGURASI SUPABASE & STATE GLOBAL
// ==========================================
// Ganti URL dan KEY di bawah ini sesuai dengan file index (15).html Anda
const SUPABASE_URL = 'https://YOUR_PROJECT_ID.supabase.co';
const SUPABASE_KEY = 'YOUR_SUPABASE_ANON_KEY';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// PIN Login Administrator (ubah sesuai kebutuhan)
const ADMIN_PIN = '1234';

// State Global Aplikasi
let currentTab = 'penjualan';
let allProducts = [];
let allTransactions = [];
let allPelanggan = [];
let pendingOrdersList = [];

let currentTargetInputId = null;
let activeActionMenu = null;
let isDetailChanged = false;
let currentSelectedDetailTrx = null;
let html5QrCode = null;

let lastCustomerName = '';
let lastCustomerType = 'UMUM';
let isModePintas = localStorage.getItem('modePintas') === 'true';

// ==========================================
// HELPER FORMATTING & WAKTU (WITA)
// ==========================================
function formatRupiah(angka) {
  const num = Number(angka) || 0;
  const isNeg = num < 0;
  const formatted = Math.abs(Math.round(num)).toLocaleString('id-ID');
  return isNeg ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

function parseRupiah(val) {
  if (typeof val === 'number') return val;
  if (!val) return 0;
  const cleaned = String(val).replace(/[^0-9-]/g, '');
  return parseInt(cleaned, 10) || 0;
}

function getTodayWITA() {
  const now = new Date();
  const witaString = now.toLocaleString('en-CA', { timeZone: 'Asia/Makassar' });
  return witaString.split(',')[0].trim();
}

function getNowTimeWITA() {
  const now = new Date();
  return now.toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Makassar',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).replace('.', ':');
}

function formatTanggalIndo(dateStr) {
  if (!dateStr) return '-';
  const parts = String(dateStr).split('T')[0].split('-');
  if (parts.length !== 3) return dateStr;
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const idxBulan = parseInt(parts[1], 10) - 1;
  return `${parts[2]} ${bulan[idxBulan] || parts[1]} ${parts[0]}`;
}

function escapeHtml(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function showLoading(show = true) {
  const el = document.getElementById('loading-overlay');
  if (el) el.style.display = show ? 'flex' : 'none';
}