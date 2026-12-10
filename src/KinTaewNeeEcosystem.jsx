import React, { useState, useEffect, useMemo } from 'react';

const makeIcon = (paths) => ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    {paths}
  </svg>
);

const Store = makeIcon(
  <>
    <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
    <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" />
    <path d="M2 7h20" />
  </>
);
const ShoppingBag = makeIcon(
  <>
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
    <path d="M3 6h18" />
    <path d="M16 10a4 4 0 0 1-8 0" />
  </>
);
const ShieldCheck = makeIcon(
  <>
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <path d="m9 12 2 2 4-4" />
  </>
);
const UserPlus = makeIcon(
  <>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <line x1="19" x2="19" y1="8" y2="14" />
    <line x1="22" x2="16" y1="11" y2="11" />
  </>
);
const QrCode = makeIcon(
  <>
    <rect width="5" height="5" x="3" y="3" rx="1" />
    <rect width="5" height="5" x="16" y="3" rx="1" />
    <rect width="5" height="5" x="3" y="16" rx="1" />
    <path d="M21 16h-3a2 2 0 0 0-2 2v3" />
    <path d="M21 21v.01" />
    <path d="M12 7v3a2 2 0 0 1-2 2H7" />
    <path d="M3 12h.01" />
    <path d="M12 3h.01" />
    <path d="M12 16v.01" />
    <path d="M16 12h1" />
    <path d="M21 12v.01" />
    <path d="M12 21v-1" />
  </>
);
const CheckCircle2 = makeIcon(
  <>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </>
);
const AlertTriangle = makeIcon(
  <>
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </>
);
const Clock = makeIcon(
  <>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </>
);
const MessageSquare = makeIcon(
  <>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </>
);
const Send = makeIcon(
  <>
    <path d="m22 2-7 20-4-9-9-4Z" />
    <path d="M22 2 11 13" />
  </>
);
const Upload = makeIcon(
  <>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" x2="12" y1="3" y2="15" />
  </>
);
const Eye = makeIcon(
  <>
    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </>
);
const Lock = makeIcon(
  <>
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </>
);
const Search = makeIcon(
  <>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </>
);
const MapPin = makeIcon(
  <>
    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
    <circle cx="12" cy="10" r="3" />
  </>
);
const Plus = makeIcon(
  <>
    <path d="M5 12h14" />
    <path d="M12 5v14" />
  </>
);
const Minus = makeIcon(
  <>
    <path d="M5 12h14" />
  </>
);
const Power = makeIcon(
  <>
    <path d="M12 2v10" />
    <path d="M18.4 6.6a9 9 0 1 1-12.77.04" />
  </>
);
const FileText = makeIcon(
  <>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M10 9H8" />
    <path d="M16 13H8" />
    <path d="M16 17H8" />
  </>
);
const Sparkles = makeIcon(
  <>
    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
  </>
);
const ChevronRight = makeIcon(
  <>
    <path d="m9 18 6-6-6-6" />
  </>
);
const X = makeIcon(
  <>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </>
);
const ImageIcon = makeIcon(
  <>
    <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
  </>
);
const Utensils = makeIcon(
  <>
    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
    <path d="M7 2v20" />
    <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
  </>
);

// ============================================================================
// 1. CRYPTO & EMVCo THAI PROMPTPAY QR UTILITIES (CRC-16/CCITT-FALSE)
// ============================================================================
function crc16Ccitt(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function generatePromptPayPayload(target, amount) {
  const digits = String(target || '').replace(/\D/g, '');
  const isPhone = digits.length === 10 && digits.startsWith('0');
  const accTag = isPhone ? '01' : '02';
  const accVal = isPhone ? `0066${digits.slice(1)}` : digits.padStart(13, '0').slice(0, 13);
  const merchantInfo = `0016A000000677010111${accTag}${String(accVal.length).padStart(2, '0')}${accVal}`;
  const amtStr = Number(amount || 0).toFixed(2);
  const raw =
    `000201010212` +
    `29${String(merchantInfo.length).padStart(2, '0')}${merchantInfo}` +
    `5303764` +
    `54${String(amtStr.length).padStart(2, '0')}${amtStr}` +
    `5802TH6304`;
  return raw + crc16Ccitt(raw);
}

function maskPromptPay(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `xxx-xxx-${digits.slice(-4)}`;
  if (digits.length === 13) return `x-xxxx-xxxxx-${digits.slice(-2)}-x`;
  return 'xxx-xxx-8821';
}

function pseudoSha256(input) {
  let h1 = 0xdeadbeef,
    h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0') +
    '9f86d081884c7d659a2feaa0c55ad015'
  ).slice(0, 64);
}

function calculateTieredFee(monthlyCompletedOrders, billingMode) {
  const dailyAvg = Number((monthlyCompletedOrders / 30).toFixed(1));
  if (billingMode === 'free_beta' || monthlyCompletedOrders <= 0) {
    return {
      fee: 0,
      dailyAvg,
      tierName: billingMode === 'free_beta' ? 'Free Beta (ช่วงเปิดตัว)' : 'พักร้าน (0 ออเดอร์)',
    };
  }
  if (dailyAvg <= 50) return { fee: 250, dailyAvg, tierName: 'Starter (1–50 ออเดอร์/วัน)' };
  if (dailyAvg <= 75) return { fee: 350, dailyAvg, tierName: 'Growth (51–75 ออเดอร์/วัน)' };
  if (dailyAvg <= 100) return { fee: 425, dailyAvg, tierName: 'Pro (76–100 ออเดอร์/วัน)' };
  return { fee: 500, dailyAvg, tierName: 'Max Cap (101+ ออเดอร์/วัน)' };
}

function QrCodeGraphic({ payload, size = 176, badge = 'PromptPay' }) {
  const cells = 21;
  const hashSeed = useMemo(() => {
    let s = 0;
    for (let i = 0; i < payload.length; i++) s = (s * 31 + payload.charCodeAt(i)) >>> 0;
    return s;
  }, [payload]);

  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= cells - 7) || (r >= cells - 7 && c < 7);

  const finderFilled = (r, c) => {
    const lr = r < 7 ? r : r - (cells - 7);
    const lc = c < 7 ? c : c - (cells - 7);
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  return (
    <div className="inline-flex flex-col items-center bg-white p-3 rounded-2xl border-2 border-slate-200 shadow-sm">
      <div className="text-[11px] font-bold tracking-wider uppercase text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full mb-2">
        {badge}
      </div>
      <svg width={size} height={size} viewBox={`0 0 ${cells} ${cells}`} className="rounded">
        <rect width={cells} height={cells} fill="#ffffff" />
        {Array.from({ length: cells }).map((_, r) =>
          Array.from({ length: cells }).map((__, c) => {
            let filled = false;
            if (isFinder(r, c)) {
              filled = finderFilled(r, c);
            } else {
              const bit =
                ((hashSeed ^ (r * 37 + c * 17 + payload.charCodeAt((r + c) % payload.length))) >>>
                  ((r + c) % 8)) &
                1;
              filled = bit === 1;
            }
            return filled ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f172a" /> : null;
          })
        )}
      </svg>
      <div className="mt-2 text-[10px] font-mono text-slate-400 max-w-[180px] truncate">{payload}</div>
    </div>
  );
}

// ============================================================================
// 2. INITIAL SEED DATA (KMUTNB CAMPUS ZONES, BASE MENUS & INGREDIENTS)
// ============================================================================
const ZONES = [
  { id: 'all', name: 'ทุกโซนรอบ มจพ.' },
  { id: 'wongsawang11', name: 'ซอยวงศ์สว่าง 11' },
  { id: 'back_gate', name: 'ประตูหลังมอ' },
  { id: 'pibulsongkhram', name: 'ซอยพิบูลสงคราม' },
];

const INITIAL_STORES = [
  {
    id: 'store-1',
    name: 'กะเพราพริกแห้งป้าณี วงศ์สว่าง 11',
    zone: 'wongsawang11',
    promptpayRaw: '0891234567',
    promptpayName: 'นางณี ใจดี',
    isOpen: true,
    status: 'approved',
    monthlyOrders: 1860,
    subscriptionStatus: 'unpaid',
    subscriptionSlip: null,
    baseMenus: [
      { id: 'm-1', name: 'ข้าวกะเพราพริกแห้งสูตรโบราณ', basePrice: 45, category: 'จานเดียว' },
      { id: 'm-2', name: 'ข้าวผัดกระเทียมพริกไทยดำ', basePrice: 45, category: 'จานเดียว' },
      { id: 'm-3', name: 'มาม่าผัดขี้เมาทรงเครื่อง', basePrice: 50, category: 'เส้น' },
    ],
    ingredients: [
      { id: 'ing-1', name: 'หมูสับเบทาโกร', extraPrice: 0, inStock: true },
      { id: 'ing-2', name: 'อกไก่หั่นชิ้น', extraPrice: 0, inStock: true },
      { id: 'ing-3', name: 'หมูกรอบหนังฟู', extraPrice: 15, inStock: true },
      { id: 'ing-4', name: 'กุ้งสด + ปลาหมึก', extraPrice: 20, inStock: true },
      { id: 'ing-5', name: 'เนื้อโคขุนสไลซ์', extraPrice: 20, inStock: false },
    ],
    toppings: [
      { id: 'top-1', name: 'ไข่ดาวกรอบ', price: 10 },
      { id: 'top-2', name: 'ไข่เจียวหมูสับ', price: 15 },
      { id: 'top-3', name: 'เพิ่มข้าวพิเศษ', price: 10 },
    ],
  },
  {
    id: 'store-2',
    name: 'ก๋วยเตี๋ยวเรือ & ไก่ฉีกประตูหลังมอ',
    zone: 'back_gate',
    promptpayRaw: '0819876543',
    promptpayName: 'นายสมชาย รักเรียน',
    isOpen: true,
    status: 'approved',
    monthlyOrders: 1140,
    subscriptionStatus: 'paid',
    subscriptionSlip: 'R2_SUB_SLIP_002',
    baseMenus: [
      { id: 'm-21', name: 'ก๋วยเตี๋ยวน้ำตกหม้อดิน (เล็ก/หมี่/บะหมี่)', basePrice: 45, category: 'ก๋วยเตี๋ยว' },
      { id: 'm-22', name: 'บะหมี่แห้งคลุกซอสพริกเผา', basePrice: 45, category: 'ก๋วยเตี๋ยว' },
    ],
    ingredients: [
      { id: 'ing-21', name: 'ไก่ฉีกนุ่ม', extraPrice: 0, inStock: true },
      { id: 'ing-22', name: 'หมูตุ๋น + ลูกชิ้นหมู', extraPrice: 5, inStock: true },
      { id: 'ing-23', name: 'เนื้อเปื่อย + เอ็นแก้ว', extraPrice: 15, inStock: true },
    ],
    toppings: [
      { id: 'top-21', name: 'กากหมูเจียวกรอบ', price: 10 },
      { id: 'top-22', name: 'ไข่ต้มยางมะตูม', price: 10 },
    ],
  },
  {
    id: 'store-3',
    name: 'ชาไทยเข้มข้น & สมูทตี้หน้ามอ',
    zone: 'pibulsongkhram',
    promptpayRaw: '1100400998821',
    promptpayName: 'น.ส.กานดา สดใส',
    isOpen: true,
    status: 'pending',
    monthlyOrders: 0,
    subscriptionStatus: 'free_beta',
    subscriptionSlip: null,
    baseMenus: [
      { id: 'm-31', name: 'ชาไทยต้นตำรับชงสด', basePrice: 30, category: 'เครื่องดื่ม' },
      { id: 'm-32', name: 'โกโก้เหนียวเข้มข้น', basePrice: 35, category: 'เครื่องดื่ม' },
    ],
    ingredients: [
      { id: 'ing-31', name: 'นมสดแท้', extraPrice: 0, inStock: true },
      { id: 'ing-32', name: 'นมโอ๊ต (Oat Milk)', extraPrice: 15, inStock: true },
    ],
    toppings: [
      { id: 'top-31', name: 'ไข่มุกบราวน์ชูการ์', price: 10 },
      { id: 'top-32', name: 'วิปชีสพ่นไฟ', price: 15 },
    ],
  },
];

const INITIAL_USED_SLIPS = [
  {
    transRef: '20261210114500981234',
    hash: pseudoSha256('KBANK:20261210114500981234'),
    bank: 'KBANK',
    orderId: 'ORD-101',
    amount: 70,
    verifiedAt: '11:45 น.',
  },
];

const INITIAL_ORDERS = [
  {
    id: 'ORD-101',
    queueNumber: 'A-014',
    storeId: 'store-1',
    storeName: 'กะเพราพริกแห้งป้าณี วงศ์สว่าง 11',
    customerName: 'ธนกฤต (วิศวะ ปี 3)',
    items: [
      {
        menuName: 'ข้าวกะเพราพริกแห้งสูตรโบราณ',
        selectedIngredients: ['หมูกรอบหนังฟู'],
        selectedToppings: ['ไข่ดาวกรอบ'],
        spiceLevel: 'เผ็ดกลาง',
        qty: 1,
        unitPrice: 70,
      },
    ],
    totalAmount: 70,
    status: 'cooking',
    slipStatus: 'verified_auto',
    transRef: '20261210114500981234',
    r2SlipKey: 'slips/store-1/ORD-101.jpg',
    refundQrUploaded: false,
    refundQrValid: false,
    refundQrPreviewLabel: '',
    refundAmount: 0,
    createdAt: '11:45 น.',
    messages: [
      {
        id: 'msg-1',
        sender: 'system',
        type: 'text',
        text: 'ตรวจสอบ Mini-QR ธปท. ผ่านอัตโนมัติ (70.00 ฿) เงินเข้าพร้อมเพย์ร้านค้า 100%',
        time: '11:45',
      },
    ],
  },
];

// ============================================================================
// 3. CUSTOMER APP VIEW (kintaewnee.com)
// ============================================================================
export function CustomerAppView({
  stores,
  orders,
  announcement,
  qrTimeoutMins,
  usedSlips,
  onCreateOrder,
  onSendMessage,
  onAcceptSubstitution,
  onUploadRefundQr,
  onPayDiffSlip,
}) {
  const [tab, setTab] = useState('explore');
  const [selectedZone, setSelectedZone] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStoreId, setActiveStoreId] = useState(null);

  const [customizingMenu, setCustomizingMenu] = useState(null);
  const [chosenIngredients, setChosenIngredients] = useState([]);
  const [chosenToppings, setChosenToppings] = useState([]);
  const [spiceLevel, setSpiceLevel] = useState('เผ็ดปกติ');
  const [qty, setQty] = useState(1);

  const [cart, setCart] = useState([]);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(qrTimeoutMins * 60);
  const [slipScanState, setSlipScanState] = useState({ status: 'idle', message: '', transRef: '', bank: '' });

  const [chatOrderId, setChatOrderId] = useState(null);
  const [chatInput, setChatInput] = useState('');
  const [refundQrError, setRefundQrError] = useState('');

  useEffect(() => {
    setSecondsLeft(qrTimeoutMins * 60);
  }, [qrTimeoutMins, isCheckoutOpen]);

  useEffect(() => {
    if (!isCheckoutOpen || secondsLeft <= 0) return;
    const timer = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [isCheckoutOpen, secondsLeft]);

  const approvedStores = stores.filter((s) => s.status === 'approved');
  const filteredStores = approvedStores.filter((s) => {
    const matchZone = selectedZone === 'all' || s.zone === selectedZone;
    const matchText =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.baseMenus.some((m) => m.name.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchZone && matchText;
  });

  const activeStore = approvedStores.find((s) => s.id === activeStoreId) || null;
  const cartStore = approvedStores.find((s) => s.id === cart[0]?.storeId) || activeStore;
  const cartTotal = cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);

  const openCustomizer = (menu) => {
    const firstAvailable = activeStore.ingredients.find((i) => i.inStock);
    setCustomizingMenu(menu);
    setChosenIngredients(firstAvailable ? [firstAvailable] : []);
    setChosenToppings([]);
    setSpiceLevel('เผ็ดปกติ');
    setQty(1);
  };

  const toggleIngredient = (ing) => {
    if (!ing.inStock) return;
    setChosenIngredients((prev) => {
      const exists = prev.some((i) => i.id === ing.id);
      if (exists) return prev.length > 1 ? prev.filter((i) => i.id !== ing.id) : prev;
      if (prev.length >= 2) return [prev[1], ing];
      return [...prev, ing];
    });
  };

  const toggleTopping = (top) => {
    setChosenToppings((prev) =>
      prev.some((t) => t.id === top.id) ? prev.filter((t) => t.id !== top.id) : [...prev, top]
    );
  };

  const customUnitPrice = customizingMenu
    ? customizingMenu.basePrice +
      chosenIngredients.reduce((s, i) => s + i.extraPrice, 0) +
      chosenToppings.reduce((s, t) => s + t.price, 0)
    : 0;

  const addToCart = () => {
    if (!customizingMenu || !activeStore) return;
    const newItem = {
      id: `item-${Date.now()}`,
      storeId: activeStore.id,
      menuName: customizingMenu.name,
      selectedIngredients: chosenIngredients.map((i) => i.name),
      selectedToppings: chosenToppings.map((t) => t.name),
      spiceLevel,
      qty,
      unitPrice: customUnitPrice,
    };
    setCart((prev) => {
      if (prev.length > 0 && prev[0].storeId !== activeStore.id) {
        return [newItem];
      }
      return [...prev, newItem];
    });
    setCustomizingMenu(null);
  };

  const simulateSlipVerification = (mode) => {
    if (mode === 'valid') {
      const ref = `20261210${Math.floor(1000000000 + Math.random() * 8999999999)}`;
      setSlipScanState({
        status: 'valid',
        bank: 'SCB',
        transRef: ref,
        message: `อ่าน Mini-QR ธปท. สำเร็จ (SCB • Ref: ${ref}) ยอดโอน ${cartTotal.toFixed(2)} ฿ ตรงกับบิล`,
      });
    } else if (mode === 'duplicate') {
      const dupRef = usedSlips[0]?.transRef || '20261210114500981234';
      setSlipScanState({
        status: 'error',
        bank: 'KBANK',
        transRef: dupRef,
        message: `บล็อกสลิปซ้ำ! เลขอ้างอิง ${dupRef} ถูกใช้งานในระบบ D1 ไปแล้ว (409 Conflict)`,
      });
    } else if (mode === 'no_qr') {
      setSlipScanState({
        status: 'error',
        bank: '',
        transRef: '',
        message: 'ไม่พบ Mini-QR มาตรฐาน ธปท. ในรูปภาพ กรุณาอัปโหลดสลิปฉบับเต็มจากแอปธนาคาร',
      });
    }
  };

  const confirmOrderSubmit = () => {
    if (slipScanState.status !== 'valid' || !cartStore) return;
    onCreateOrder({
      storeId: cartStore.id,
      storeName: cartStore.name,
      items: cart,
      totalAmount: cartTotal,
      transRef: slipScanState.transRef,
      bank: slipScanState.bank,
    });
    setCart([]);
    setIsCheckoutOpen(false);
    setSlipScanState({ status: 'idle', message: '', transRef: '', bank: '' });
    setTab('orders');
  };

  const activeChatOrder = orders.find((o) => o.id === chatOrderId) || null;
  const formatTime = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="max-w-md mx-auto bg-slate-50 min-h-[760px] rounded-3xl shadow-xl border border-slate-200 overflow-hidden flex flex-col">
      <div className="bg-gradient-to-r from-orange-500 to-amber-500 text-white p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Utensils className="w-5 h-5" />
              <h1 className="font-bold text-lg tracking-tight">กินแถวนี้ • หลังมอ มจพ.</h1>
            </div>
            <p className="text-xs text-orange-100 mt-0.5">สั่งล่วงหน้า ไม่ต้องยืนรอคิว • ราคาหน้าร้าน 0% GP</p>
          </div>
          <span className="text-[11px] font-semibold bg-white/20 px-2.5 py-1 rounded-full">
            0% GP จ่ายตรงร้าน
          </span>
        </div>

        {announcement && (
          <div className="mt-3 bg-slate-900/25 backdrop-blur-sm rounded-xl px-3 py-2 text-xs flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0 text-amber-200" />
            <span>{announcement}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 mt-3 bg-black/15 p-1 rounded-xl">
          <button
            onClick={() => {
              setTab('explore');
              setActiveStoreId(null);
            }}
            className={`py-1.5 text-xs font-semibold rounded-lg transition ${
              tab === 'explore' ? 'bg-white text-orange-600 shadow-sm' : 'text-white/90'
            }`}
          >
            เลือกร้านหลังมอ
          </button>
          <button
            onClick={() => setTab('orders')}
            className={`py-1.5 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
              tab === 'orders' ? 'bg-white text-orange-600 shadow-sm' : 'text-white/90'
            }`}
          >
            <span>คิว & แชทของฉัน</span>
            <span className="bg-orange-600 text-white text-[10px] px-1.5 rounded-full">{orders.length}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 p-4 overflow-y-auto space-y-4">
        {tab === 'explore' && !activeStore && (
          <>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อร้าน หรือเมนู (เช่น กะเพรา, ไก่ฉีก)..."
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {ZONES.map((z) => (
                <button
                  key={z.id}
                  onClick={() => setSelectedZone(z.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
                    selectedZone === z.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {z.name}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {filteredStores.map((store) => {
                const activeQueueCount = orders.filter(
                  (o) => o.storeId === store.id && ['waiting_confirm', 'cooking'].includes(o.status)
                ).length;
                return (
                  <div
                    key={store.id}
                    onClick={() => store.isOpen && setActiveStoreId(store.id)}
                    className={`bg-white p-4 rounded-2xl border transition ${
                      store.isOpen
                        ? 'border-slate-200 hover:border-orange-400 cursor-pointer shadow-sm'
                        : 'border-slate-200 opacity-60'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-600 bg-orange-50 px-2 py-0.5 rounded-md">
                          <MapPin className="w-3 h-3" />
                          {ZONES.find((z) => z.id === store.zone)?.name}
                        </span>
                        <h3 className="font-bold text-slate-900 mt-1">{store.name}</h3>
                      </div>
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                          store.isOpen ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {store.isOpen ? `รอ ${activeQueueCount} คิว` : 'ปิดร้าน'}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {store.ingredients.map((ing) => (
                        <span
                          key={ing.id}
                          className={`text-[11px] px-2 py-0.5 rounded-md border ${
                            ing.inStock
                              ? 'bg-slate-50 text-slate-700 border-slate-200'
                              : 'bg-rose-50 text-rose-500 border-rose-200 line-through'
                          }`}
                        >
                          {ing.name} {ing.inStock ? '' : '(หมด)'}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span>เริ่มต้น {Math.min(...store.baseMenus.map((m) => m.basePrice))} ฿ • เลือกวัตถุดิบเอง</span>
                      <span className="text-orange-600 font-semibold flex items-center">
                        สั่งอาหาร <ChevronRight className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'explore' && activeStore && (
          <div className="space-y-4">
            <button
              onClick={() => setActiveStoreId(null)}
              className="text-xs font-semibold text-slate-600 hover:text-orange-600 flex items-center gap-1"
            >
              ← กลับไปหน้ารวมร้านค้า
            </button>

            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <h2 className="font-bold text-base text-slate-900">{activeStore.name}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                เลือกชื่อเมนูตั้งต้น แล้วเลือกเนื้อสัตว์/วัตถุดิบที่ต้องการปรุงได้เอง
              </p>

              <div className="mt-3 pt-3 border-t border-slate-100">
                <div className="text-[11px] font-semibold text-slate-500 mb-1.5">คลังวัตถุดิบสดของร้านวันนี้:</div>
                <div className="flex flex-wrap gap-1.5">
                  {activeStore.ingredients.map((ing) => (
                    <span
                      key={ing.id}
                      className={`text-xs px-2.5 py-1 rounded-lg font-medium ${
                        ing.inStock
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-500 border border-rose-200 line-through'
                      }`}
                    >
                      {ing.name} {ing.inStock ? (ing.extraPrice > 0 ? `+${ing.extraPrice}฿` : 'ฟรี') : '(หมด)'}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">1. เลือกชื่อเมนูตั้งต้น</div>
              {activeStore.baseMenus.map((menu) => (
                <div
                  key={menu.id}
                  onClick={() => openCustomizer(menu)}
                  className="bg-white p-3.5 rounded-2xl border border-slate-200 hover:border-orange-400 cursor-pointer flex items-center justify-between shadow-sm"
                >
                  <div>
                    <span className="text-[10px] font-semibold text-slate-400">{menu.category}</span>
                    <div className="font-bold text-sm text-slate-900">{menu.name}</div>
                    <div className="text-xs text-orange-600 font-semibold mt-0.5">เริ่มต้น {menu.basePrice} บาท</div>
                  </div>
                  <button className="bg-orange-500 text-white p-2 rounded-xl hover:bg-orange-600">
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className="space-y-3">
            {orders.map((ord) => {
              const hasRefundRequest = ord.status === 'refund_pending';
              const hasPendingSub = ord.messages.some((m) => m.type === 'substitute_offer' && m.actionStatus === 'pending');
              return (
                <div key={ord.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-mono text-slate-400">{ord.id} • {ord.createdAt}</span>
                      <h3 className="font-bold text-sm text-slate-900">{ord.storeName}</h3>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-400">คิวรับอาหาร</div>
                      <div className="font-mono font-extrabold text-lg text-orange-600">{ord.queueNumber}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl text-xs">
                    <span className="text-slate-500">สถานะ:</span>
                    <span
                      className={`font-bold ${
                        ord.status === 'ready'
                          ? 'text-emerald-600'
                          : ord.status === 'refund_pending'
                          ? 'text-rose-600'
                          : ord.status === 'cancelled_refunded'
                          ? 'text-slate-500'
                          : 'text-amber-600'
                      }`}
                    >
                      {ord.status === 'waiting_confirm' && 'รอร้านยืนยันสลิป'}
                      {ord.status === 'cooking' && 'กำลังปรุงอาหาร'}
                      {ord.status === 'ready' && '✓ เสร็จแล้ว! มารับหน้าร้านได้เลย'}
                      {ord.status === 'completed' && 'รับอาหารเรียบร้อย'}
                      {ord.status === 'refund_pending' && '⚠ ของหมด • รอคุณส่ง QR รับเงินคืน'}
                      {ord.status === 'cancelled_refunded' && 'ยกเลิกแล้ว (ร้านโอนคืนเรียบร้อย)'}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-700">
                    {ord.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>
                          {it.qty}x {it.menuName} ({it.selectedIngredients.join(' + ')})
                        </span>
                        <span className="font-semibold">{it.unitPrice * it.qty} ฿</span>
                      </div>
                    ))}
                  </div>

                  {(hasRefundRequest || hasPendingSub) && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-700 p-2.5 rounded-xl text-xs font-medium flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        {hasRefundRequest
                          ? 'ร้านแจ้งวัตถุดิบหมด กดเปิดแชทเพื่ออัปโหลดภาพ QR รับเงินคืน'
                          : 'ร้านเสนอเปลี่ยนวัตถุดิบ/เมนู กดเปิดแชทเพื่อยืนยัน'}
                      </span>
                    </div>
                  )}

                  <button
                    onClick={() => setChatOrderId(ord.id)}
                    className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-800"
                  >
                    <MessageSquare className="w-4 h-4 text-orange-400" />
                    <span>แชทกับร้าน / เปลี่ยนรายการ / เช็กคืนเงิน ({ord.messages.length})</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {cart.length > 0 && tab === 'explore' && (
        <div className="p-3 bg-white border-t border-slate-200">
          <button
            onClick={() => setIsCheckoutOpen(true)}
            className="w-full py-3 px-4 bg-orange-500 hover:bg-orange-600 text-white rounded-2xl font-bold text-sm flex items-center justify-between shadow-lg shadow-orange-500/25"
          >
            <span className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4" />
              ตะกร้า ({cart.reduce((s, i) => s + i.qty, 0)} รายการ)
            </span>
            <span>ชำระเงิน {cartTotal} ฿ →</span>
          </button>
        </div>
      )}

      {customizingMenu && activeStore && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-bold text-base text-slate-900">{customizingMenu.name}</h3>
                <p className="text-xs text-slate-500">ราคาเริ่มต้น {customizingMenu.basePrice} บาท</p>
              </div>
              <button onClick={() => setCustomizingMenu(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-800 mb-2">
                เลือกเนื้อสัตว์ / วัตถุดิบหลัก (เลือกได้สูงสุด 2 อย่าง)
              </div>
              <div className="grid grid-cols-1 gap-2">
                {activeStore.ingredients.map((ing) => {
                  const selected = chosenIngredients.some((i) => i.id === ing.id);
                  return (
                    <button
                      key={ing.id}
                      disabled={!ing.inStock}
                      onClick={() => toggleIngredient(ing)}
                      className={`p-3 rounded-xl border text-left text-xs flex items-center justify-between transition ${
                        !ing.inStock
                          ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                          : selected
                          ? 'bg-orange-50 border-orange-500 text-orange-900 font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span>{ing.name}</span>
                      <span>
                        {!ing.inStock ? 'วัตถุดิบหมด' : ing.extraPrice > 0 ? `+${ing.extraPrice} ฿` : 'รวมในชุด'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-800 mb-2">ท็อปปิ้งเพิ่มเติม</div>
              <div className="flex flex-wrap gap-2">
                {activeStore.toppings.map((top) => {
                  const selected = chosenToppings.some((t) => t.id === top.id);
                  return (
                    <button
                      key={top.id}
                      onClick={() => toggleTopping(top)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-medium ${
                        selected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {top.name} +{top.price}฿
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="p-2 rounded-xl border border-slate-200"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-bold text-sm">{qty}</span>
                <button onClick={() => setQty((q) => q + 1)} className="p-2 rounded-xl border border-slate-200">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <button
                onClick={addToCart}
                className="px-5 py-3 bg-orange-500 text-white rounded-xl font-bold text-xs hover:bg-orange-600"
              >
                เพิ่มลงตะกร้า • {customUnitPrice * qty} ฿
              </button>
            </div>
          </div>
        </div>
      )}

      {isCheckoutOpen && cartStore && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base text-slate-900">ชำระเงินตรงเข้าร้าน 100% (0% GP)</h3>
              <button onClick={() => setIsCheckoutOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
              <span className="text-amber-800 font-medium flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> เวลาชำระเงินคงเหลือ:
              </span>
              <span className="font-mono font-bold text-amber-900">{formatTime(secondsLeft)}</span>
            </div>

            <div className="flex flex-col items-center text-center bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <QrCodeGraphic
                payload={generatePromptPayPayload(cartStore.promptpayRaw, cartTotal)}
                badge="THAI QR • ล็อกยอดอัตโนมัติ"
              />
              <div className="mt-3 font-bold text-lg text-slate-900">{cartTotal.toFixed(2)} บาท</div>
              <div className="text-xs text-slate-600 mt-0.5">
                บัญชีร้าน: <span className="font-semibold">{cartStore.promptpayName}</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1 mt-0.5">
                <Lock className="w-3 h-3 text-emerald-600" />
                พร้อมเพย์: {maskPromptPay(cartStore.promptpayRaw)} (ซ่อนเลขเต็ม AES-256)
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">อัปโหลดสลิปโอนเงิน (ตรวจ Mini-QR ธปท. ฟรี 0฿)</div>
              <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-300 rounded-xl text-xs font-semibold text-slate-600 hover:border-orange-400 cursor-pointer">
                <Upload className="w-4 h-4 text-orange-500" />
                <span>เลือกรูปสลิปจากเครื่อง</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={() => simulateSlipVerification('valid')}
                />
              </label>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  onClick={() => simulateSlipVerification('valid')}
                  className="py-1.5 px-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-semibold"
                >
                  ✓ สลิปจริงยอดตรง
                </button>
                <button
                  onClick={() => simulateSlipVerification('duplicate')}
                  className="py-1.5 px-2 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-semibold"
                >
                  ✕ ทดสอบสลิปซ้ำ
                </button>
                <button
                  onClick={() => simulateSlipVerification('no_qr')}
                  className="py-1.5 px-2 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg text-[11px] font-semibold"
                >
                  ! ไม่มี Mini-QR
                </button>
              </div>

              {slipScanState.status !== 'idle' && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    slipScanState.status === 'valid'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {slipScanState.message}
                </div>
              )}
            </div>

            <button
              disabled={slipScanState.status !== 'valid'}
              onClick={confirmOrderSubmit}
              className="w-full py-3 rounded-xl font-bold text-sm text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed"
            >
              ยืนยันส่งออเดอร์เข้าครัว
            </button>
          </div>
        </div>
      )}

      {activeChatOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl flex flex-col max-h-[88vh] overflow-hidden">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="text-xs text-orange-400 font-mono">คิว {activeChatOrder.queueNumber} • {activeChatOrder.id}</div>
                <div className="font-bold text-sm">{activeChatOrder.storeName}</div>
              </div>
              <button onClick={() => setChatOrderId(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50">
              {activeChatOrder.messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${
                    m.sender === 'customer'
                      ? 'items-end'
                      : m.sender === 'system'
                      ? 'items-center'
                      : 'items-start'
                  }`}
                >
                  {m.sender === 'system' ? (
                    <div className="bg-slate-200/80 text-slate-700 text-[11px] px-3 py-1.5 rounded-full text-center">
                      {m.text}
                    </div>
                  ) : (
                    <div
                      className={`max-w-[85%] p-3 rounded-2xl text-xs space-y-2 ${
                        m.sender === 'customer'
                          ? 'bg-orange-500 text-white'
                          : 'bg-white border border-slate-200 text-slate-800 shadow-sm'
                      }`}
                    >
                      <div>{m.text}</div>

                      {m.type === 'substitute_offer' && (
                        <div className="bg-amber-50 border border-amber-200 text-slate-800 p-2.5 rounded-xl space-y-2">
                          <div className="font-bold text-amber-900">
                            เสนอเปลี่ยนเป็น: {m.newIngredient}
                          </div>
                          <div className="text-[11px]">
                            ส่วนต่างราคา:{' '}
                            <span className="font-bold">
                              {m.priceDiff === 0
                                ? '0 บาท (ราคาเท่าเดิม)'
                                : m.priceDiff > 0
                                ? `จ่ายเพิ่ม +${m.priceDiff} บาท`
                                : `ร้านคืนเงิน ${Math.abs(m.priceDiff)} บาท`}
                            </span>
                          </div>

                          {m.actionStatus === 'pending' ? (
                            <div className="space-y-1.5 pt-1">
                              {m.priceDiff > 0 && (
                                <div className="flex flex-col items-center bg-white p-2 rounded-lg border">
                                  <QrCodeGraphic
                                    size={110}
                                    badge={`จ่ายเพิ่ม ${m.priceDiff}฿`}
                                    payload={generatePromptPayPayload('0891234567', m.priceDiff)}
                                  />
                                  <button
                                    onClick={() => onPayDiffSlip(activeChatOrder.id, m.id)}
                                    className="mt-2 w-full py-1.5 bg-emerald-600 text-white rounded-lg font-semibold text-[11px]"
                                  >
                                    แนบสลิปจ่ายเพิ่ม {m.priceDiff}฿ & ยืนยัน
                                  </button>
                                </div>
                              )}
                              {m.priceDiff === 0 && (
                                <button
                                  onClick={() => onAcceptSubstitution(activeChatOrder.id, m.id, 'equal')}
                                  className="w-full py-1.5 bg-emerald-600 text-white rounded-lg font-semibold text-[11px]"
                                >
                                  ✓ ยืนยันเปลี่ยนวัตถุดิบ (ไม่เสียเงินเพิ่ม)
                                </button>
                              )}
                              {m.priceDiff < 0 && (
                                <div className="grid grid-cols-2 gap-1.5">
                                  <button
                                    onClick={() => onAcceptSubstitution(activeChatOrder.id, m.id, 'cash_bag')}
                                    className="py-1.5 px-2 bg-slate-900 text-white rounded-lg font-semibold text-[10px]"
                                  >
                                    รับเงินทอนในถุง ({Math.abs(m.priceDiff)}฿)
                                  </button>
                                  <button
                                    onClick={() => onAcceptSubstitution(activeChatOrder.id, m.id, 'qr_refund')}
                                    className="py-1.5 px-2 bg-orange-600 text-white rounded-lg font-semibold text-[10px]"
                                  >
                                    ส่งภาพ QR รับคืน {Math.abs(m.priceDiff)}฿
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-[11px] font-bold text-emerald-700">✓ ยืนยันรายการเปลี่ยนเรียบร้อย</div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {activeChatOrder.status === 'refund_pending' && !activeChatOrder.refundQrUploaded && (
                <div className="bg-rose-50 border-2 border-rose-200 p-3.5 rounded-2xl space-y-2.5">
                  <div className="font-bold text-xs text-rose-900 flex items-center gap-1.5">
                    <QrCode className="w-4 h-4" />
                    แนบภาพ QR รับเงินจากแอปธนาคาร (คืนเงิน {activeChatOrder.refundAmount} ฿)
                  </div>
                  <p className="text-[11px] text-rose-700">
                    ระบบจะตรวจมาตรฐาน EMVCo QR ด้วย jsQR และลบทิ้งจาก Private R2 ทันทีหลังร้านโอนคืนเสร็จ (PDPA)
                  </p>

                  <label className="flex items-center justify-center gap-2 p-2.5 bg-white border border-dashed border-rose-300 rounded-xl text-xs font-semibold text-rose-700 cursor-pointer">
                    <ImageIcon className="w-4 h-4" />
                    <span>เลือกรูป QR รับเงินจากอัลบั้ม</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={() => {
                        setRefundQrError('');
                        onUploadRefundQr(activeChatOrder.id, 'SCB_QR_MY_ACCOUNT.jpg');
                      }}
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => {
                        setRefundQrError('');
                        onUploadRefundQr(activeChatOrder.id, 'KPLUS_QR_RECEIVE.jpg');
                      }}
                      className="py-1.5 px-2 bg-emerald-600 text-white rounded-lg text-[11px] font-semibold"
                    >
                      ✓ จำลองภาพ QR ถูกต้อง (ผ่าน jsQR)
                    </button>
                    <button
                      onClick={() =>
                        setRefundQrError('ไม่พบรหัส Thai QR รับเงินในภาพนี้ (jsQR Check Failed) กรุณาใช้รูป QR จากแอปธนาคาร')
                      }
                      className="py-1.5 px-2 bg-white border border-rose-300 text-rose-700 rounded-lg text-[11px] font-semibold"
                    >
                      ✕ จำลองรูปผิด / ไม่มี QR
                    </button>
                  </div>

                  {refundQrError && <div className="text-[11px] text-rose-700 font-semibold">{refundQrError}</div>}
                </div>
              )}

              {activeChatOrder.status === 'refund_pending' && activeChatOrder.refundQrUploaded && (
                <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-xs text-emerald-800 font-medium">
                  ✓ ส่งภาพ QR รับเงินให้ร้านค้าแล้ว รอร้านสแกนโอนคืน {activeChatOrder.refundAmount} บาท
                </div>
              )}
            </div>

            <div className="p-3 bg-white border-t border-slate-200 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="พิมพ์ข้อความถึงร้านค้า..."
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-orange-500"
              />
              <button
                onClick={() => {
                  if (!chatInput.trim()) return;
                  onSendMessage(activeChatOrder.id, 'customer', chatInput);
                  setChatInput('');
                }}
                className="p-2.5 bg-orange-500 text-white rounded-xl hover:bg-orange-600"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. MERCHANT POS APP VIEW (merchant.kintaewnee.com)
// ============================================================================
export function MerchantAppView({
  store,
  orders,
  billingMode,
  onUpdateOrderStatus,
  onToggleIngredient,
  onAddIngredient,
  onUpdatePromptPay,
  onSendMessage,
  onSendSubstitution,
  onInitiateRefund,
  onCompleteRefund,
  onPaySubscription,
  onViewPrivateSlip,
}) {
  const [tab, setTab] = useState('pos');
  const [chatOrderId, setChatOrderId] = useState(null);
  const [quickMsg, setQuickMsg] = useState('');
  const [subIngId, setSubIngId] = useState('');
  const [newIngName, setNewIngName] = useState('');
  const [newIngPrice, setNewIngPrice] = useState('0');
  const [ppInput, setPpInput] = useState(store.promptpayRaw);
  const [ppNameInput, setPpNameInput] = useState(store.promptpayName);
  const [zoomRefundQrOrder, setZoomRefundQrOrder] = useState(null);

  const storeOrders = orders.filter((o) => o.storeId === store.id);
  const validMonthlyOrders =
    store.monthlyOrders +
    storeOrders.filter((o) => !['refund_pending', 'cancelled_refunded'].includes(o.status)).length;
  const tierInfo = calculateTieredFee(validMonthlyOrders, billingMode);
  const activeChatOrder = storeOrders.find((o) => o.id === chatOrderId) || null;

  return (
    <div className="max-w-4xl mx-auto bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
      <div className="bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Store className="w-5 h-5 text-orange-400" />
            <h1 className="font-bold text-lg">{store.name}</h1>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            รับเงินค่าอาหารตรง 100% (0% GP) • แพ็กเกจเดือนนี้: {tierInfo.fee} บาท
          </p>
        </div>

        <div className="flex gap-1.5 bg-slate-800 p-1 rounded-xl">
          {[
            { id: 'pos', label: `คิวออเดอร์ (${storeOrders.length})` },
            { id: 'menu', label: 'เมนู & คลังวัตถุดิบ' },
            { id: 'promptpay', label: 'ตั้งค่าพร้อมเพย์' },
            { id: 'billing', label: 'ค่าบริการรายเดือน' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                tab === t.id ? 'bg-orange-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'pos' && (
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {storeOrders.map((ord) => (
              <div key={ord.id} className="border border-slate-200 rounded-2xl p-4 space-y-3 bg-slate-50/50">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-mono text-xl font-extrabold text-orange-600">{ord.queueNumber}</span>
                    <div className="text-xs font-semibold text-slate-700">{ord.customerName}</div>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                      <ShieldCheck className="w-3.5 h-3.5" /> สลิปผ่าน ({ord.totalAmount}฿)
                    </span>
                    <button
                      onClick={() => onViewPrivateSlip(ord)}
                      className="block ml-auto mt-1 text-[11px] text-sky-600 hover:underline flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> ดูสลิป (R2 Signed URL)
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                  {ord.items.map((it, idx) => (
                    <div key={idx} className="font-semibold text-slate-900">
                      {it.qty}x {it.menuName} —{' '}
                      <span className="text-orange-600">{it.selectedIngredients.join(' + ')}</span>
                      {it.selectedToppings.length > 0 && (
                        <span className="text-slate-500"> (+{it.selectedToppings.join(', ')})</span>
                      )}
                    </div>
                  ))}
                </div>

                {!['refund_pending', 'cancelled_refunded', 'completed'].includes(ord.status) && (
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => onUpdateOrderStatus(ord.id, 'cooking')}
                      className={`py-2 rounded-xl text-xs font-bold ${
                        ord.status === 'cooking'
                          ? 'bg-amber-500 text-white'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      กำลังปรุง
                    </button>
                    <button
                      onClick={() => onUpdateOrderStatus(ord.id, 'ready')}
                      className={`py-2 rounded-xl text-xs font-bold ${
                        ord.status === 'ready'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      พร้อมรับหน้าร้าน
                    </button>
                    <button
                      onClick={() => onUpdateOrderStatus(ord.id, 'completed')}
                      className="py-2 rounded-xl text-xs font-bold bg-slate-900 text-white"
                    >
                      รับแล้ว
                    </button>
                  </div>
                )}

                {ord.status === 'refund_pending' && (
                  <div className="bg-rose-50 border border-rose-200 p-2.5 rounded-xl text-xs text-rose-800 font-semibold">
                    {ord.refundQrUploaded
                      ? '✓ ลูกค้าส่งภาพ QR รับเงินคืนมาในแชทแล้ว กดเปิดแชทเพื่อสแกนโอนคืน'
                      : '⏳ รอลูกค้าอัปโหลดภาพ QR รับเงินคืนในแชท...'}
                  </div>
                )}

                {ord.status === 'cancelled_refunded' && (
                  <div className="bg-slate-200 text-slate-700 p-2.5 rounded-xl text-xs font-semibold text-center">
                    ยกเลิก & โอนคืนเรียบร้อย (ไม่นับรวมในยอดคิดบิลรายเดือน)
                  </div>
                )}

                <button
                  onClick={() => {
                    setChatOrderId(ord.id);
                    const firstStock = store.ingredients.find((i) => i.inStock);
                    setSubIngId(firstStock?.id || '');
                  }}
                  className="w-full py-2.5 bg-white border border-slate-300 hover:border-orange-500 rounded-xl text-xs font-bold text-slate-800 flex items-center justify-center gap-2"
                >
                  <MessageSquare className="w-4 h-4 text-orange-500" />
                  <span>แชทลูกค้า / แจ้งของหมด / คืนเงิน ({ord.messages.length})</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'menu' && (
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h3 className="font-bold text-sm text-slate-900">1. ชื่อเมนูตั้งต้นของร้าน</h3>
            {store.baseMenus.map((m) => (
              <div key={m.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between text-xs">
                <span className="font-bold text-slate-800">{m.name}</span>
                <span className="font-mono font-bold text-orange-600">{m.basePrice} ฿</span>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <h3 className="font-bold text-sm text-slate-900">2. คลังเนื้อสัตว์ & วัตถุดิบ (กดสลับหมด/พร้อมขาย)</h3>
            <div className="space-y-2">
              {store.ingredients.map((ing) => (
                <div
                  key={ing.id}
                  className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900">{ing.name}</span>
                    <span className="ml-2 text-slate-500">
                      {ing.extraPrice > 0 ? `(+${ing.extraPrice} ฿)` : '(ราคาปกติ)'}
                    </span>
                  </div>
                  <button
                    onClick={() => onToggleIngredient(store.id, ing.id)}
                    className={`px-3 py-1.5 rounded-lg font-bold transition ${
                      ing.inStock ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {ing.inStock ? '✓ พร้อมใช้' : '✕ วัตถุดิบหมด'}
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-100 flex gap-2">
              <input
                type="text"
                value={newIngName}
                onChange={(e) => setNewIngName(e.target.value)}
                placeholder="เพิ่มวัตถุดิบใหม่ (เช่น เบคอนรมควัน)"
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
              <input
                type="number"
                value={newIngPrice}
                onChange={(e) => setNewIngPrice(e.target.value)}
                placeholder="+บาท"
                className="w-20 px-2.5 py-2 text-xs border border-slate-200 rounded-xl"
              />
              <button
                onClick={() => {
                  if (!newIngName.trim()) return;
                  onAddIngredient(store.id, newIngName, Number(newIngPrice) || 0);
                  setNewIngName('');
                  setNewIngPrice('0');
                }}
                className="px-3 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold"
              >
                + เพิ่ม
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'promptpay' && (
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          <div className="space-y-3">
            <h3 className="font-bold text-sm text-slate-900">ตั้งค่าบัญชีรับเงินตรง 100% (เข้ารหัส AES-256-GCM)</h3>
            <div>
              <label className="text-xs text-slate-500">เบอร์พร้อมเพย์ (10 หลัก) หรือ เลขบัตรประชาชน (13 หลัก)</label>
              <input
                type="text"
                value={ppInput}
                onChange={(e) => setPpInput(e.target.value)}
                className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">ชื่อบัญชีที่แสดงให้ลูกค้าเห็น</label>
              <input
                type="text"
                value={ppNameInput}
                onChange={(e) => setPpNameInput(e.target.value)}
                className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <button
              onClick={() => onUpdatePromptPay(store.id, ppInput, ppNameInput)}
              className="px-4 py-2.5 bg-orange-500 text-white rounded-xl text-xs font-bold"
            >
              บันทึกข้อมูลพร้อมเพย์
            </button>
          </div>
          <div className="flex flex-col items-center bg-slate-50 p-4 rounded-2xl border">
            <QrCodeGraphic
              payload={generatePromptPayPayload(ppInput, 50)}
              badge="ทดสอบ QR ร้าน (50.00 ฿)"
            />
            <span className="text-xs text-slate-500 mt-2">ลูกค้าจะเห็นเลขแบบปิดบัง: {maskPromptPay(ppInput)}</span>
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="p-5 space-y-4">
          <div className="bg-slate-900 text-white p-5 rounded-2xl flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs text-orange-400 font-semibold">
                โหมดแพลตฟอร์มปัจจุบัน: {billingMode === 'free_beta' ? 'ช่วงทดลองใช้ฟรี (Free Beta)' : 'เปิดเก็บค่าบริการรายเดือน'}
              </div>
              <div className="text-2xl font-extrabold mt-1">
                ยอดชำระเดือนนี้: {tierInfo.fee} บาท <span className="text-xs font-normal text-slate-400">(0% GP)</span>
              </div>
              <div className="text-xs text-slate-300 mt-1">
                ออเดอร์สำเร็จสะสม {validMonthlyOrders} รายการ ÷ 30 วัน = เฉลี่ย{' '}
                <span className="font-bold text-white">{tierInfo.dailyAvg} ออเดอร์/วัน</span> ({tierInfo.tierName})
              </div>
            </div>

            {tierInfo.fee > 0 && store.subscriptionStatus !== 'paid' && (
              <div className="bg-white text-slate-900 p-3 rounded-2xl flex items-center gap-3">
                <QrCodeGraphic size={96} badge={`ชำระ ${tierInfo.fee}฿`} payload={generatePromptPayPayload('0800009999', tierInfo.fee)} />
                <div className="space-y-1.5">
                  <div className="text-xs font-bold">โอนค่าบริการรายเดือน</div>
                  <div className="text-[11px] text-slate-500">เพดานสูงสุดไม่เกิน 500฿/เดือน</div>
                  <button
                    onClick={() => onPaySubscription(store.id)}
                    className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold"
                  >
                    {store.subscriptionStatus === 'pending_review' ? 'รอแอดมินตรวจสลิป...' : 'อัปโหลดสลิปจ่ายค่าบริการ'}
                  </button>
                </div>
              </div>
            )}

            {store.subscriptionStatus === 'paid' && (
              <span className="px-4 py-2 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-bold">
                ✓ ชำระค่าบริการรอบเดือนนี้เรียบร้อยแล้ว
              </span>
            )}
          </div>
        </div>
      )}

      {activeChatOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <div>
                <div className="font-bold text-sm">
                  แชทคิว {activeChatOrder.queueNumber} • {activeChatOrder.customerName}
                </div>
                <div className="text-[11px] text-slate-400">จัดการของหมด เปลี่ยนเมนู หรือสแกน QR คืนเงินลูกค้า</div>
              </div>
              <button onClick={() => setChatOrderId(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-amber-50 border-b border-amber-200 space-y-2">
              <div className="text-[11px] font-bold text-amber-900">
                เครื่องมือด่วนเมื่อวัตถุดิบหมด (ป้องกันคนถัดไปสั่งซ้ำ + แก้ไขออเดอร์):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {store.ingredients
                  .filter((i) => i.inStock)
                  .map((ing) => (
                    <button
                      key={ing.id}
                      onClick={() => onToggleIngredient(store.id, ing.id)}
                      className="px-2 py-1 bg-white border border-amber-300 rounded-lg text-[10px] font-semibold text-amber-900 hover:bg-rose-50 hover:text-rose-700"
                    >
                      ปิดสต็อก "{ing.name}"
                    </button>
                  ))}
              </div>

              <div className="flex gap-1.5 pt-1">
                <select
                  value={subIngId}
                  onChange={(e) => setSubIngId(e.target.value)}
                  className="flex-1 text-xs px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg"
                >
                  {store.ingredients
                    .filter((i) => i.inStock)
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        เสนอเปลี่ยนเป็น: {i.name} ({i.extraPrice > 0 ? `+${i.extraPrice}฿` : 'ราคาปกติ'})
                      </option>
                    ))}
                </select>
                <button
                  onClick={() => {
                    const targetIng = store.ingredients.find((i) => i.id === subIngId);
                    if (targetIng) onSendSubstitution(activeChatOrder.id, targetIng);
                  }}
                  className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold"
                >
                  ส่งการ์ดเปลี่ยนเมนู
                </button>
                <button
                  onClick={() => onInitiateRefund(activeChatOrder.id, activeChatOrder.totalAmount)}
                  className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-bold"
                >
                  ของหมด • ยกเลิก & คืนเงิน
                </button>
              </div>
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50">
              {activeChatOrder.messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${
                    m.sender === 'merchant' ? 'items-end' : m.sender === 'system' ? 'items-center' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] p-3 rounded-2xl text-xs ${
                      m.sender === 'merchant'
                        ? 'bg-slate-900 text-white'
                        : m.sender === 'system'
                        ? 'bg-slate-200 text-slate-700 text-[11px]'
                        : 'bg-white border border-slate-200 text-slate-800'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}

              {activeChatOrder.status === 'refund_pending' && activeChatOrder.refundQrUploaded && (
                <div className="bg-emerald-50 border-2 border-emerald-300 p-3.5 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-emerald-900">
                      ภาพ QR รับเงินของลูกค้า (ยอดคืน {activeChatOrder.refundAmount} ฿)
                    </span>
                    <button
                      onClick={() => setZoomRefundQrOrder(activeChatOrder)}
                      className="text-[11px] font-bold text-sky-700 underline"
                    >
                      ขยาย QR เพื่อสแกน
                    </button>
                  </div>
                  <div className="flex items-center gap-3 bg-white p-2.5 rounded-xl border">
                    <QrCodeGraphic
                      size={92}
                      badge="QR รับเงินลูกค้า"
                      payload={`00020101021129370016A000000677010111011300668000000005802TH53037646304ABCD`}
                    />
                    <div className="space-y-1.5 text-xs">
                      <div className="font-semibold text-slate-800">{activeChatOrder.refundQrPreviewLabel}</div>
                      <div className="text-[11px] text-slate-500">
                        สแกนโอนคืน {activeChatOrder.refundAmount} ฿ แล้วกดแนบสลิป (ภาพ QR จะถูกลบจาก R2 ทันที)
                      </div>
                      <button
                        onClick={() => onCompleteRefund(activeChatOrder.id)}
                        className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold"
                      >
                        ✓ แนบสลิปคืนเงิน & ปิดจบออเดอร์
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 bg-white border-t flex gap-2">
              <input
                type="text"
                value={quickMsg}
                onChange={(e) => setQuickMsg(e.target.value)}
                placeholder="พิมพ์ตอบลูกค้า..."
                className="flex-1 px-3 py-2 text-xs border rounded-xl"
              />
              <button
                onClick={() => {
                  if (!quickMsg.trim()) return;
                  onSendMessage(activeChatOrder.id, 'merchant', quickMsg);
                  setQuickMsg('');
                }}
                className="px-4 py-2 bg-orange-500 text-white rounded-xl text-xs font-bold"
              >
                ส่ง
              </button>
            </div>
          </div>
        </div>
      )}

      {zoomRefundQrOrder && (
        <div className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-4">
          <div className="bg-white p-6 rounded-3xl text-center space-y-3 max-w-xs w-full">
            <div className="font-bold text-sm text-slate-900">สแกนโอนคืนลูกค้า {zoomRefundQrOrder.refundAmount} ฿</div>
            <QrCodeGraphic
              size={210}
              badge="QR รับเงินลูกค้า"
              payload={`00020101021129370016A000000677010111011300668000000005802TH53037646304ABCD`}
            />
            <button
              onClick={() => setZoomRefundQrOrder(null)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold"
            >
              ปิดหน้าต่างขยาย
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. ADMIN SYSTEM OWNER VIEW (admin.kintaewnee.com)
// ============================================================================
export function AdminAppView({
  stores,
  orders,
  usedSlips,
  billingMode,
  announcement,
  qrTimeoutMins,
  onToggleBillingMode,
  onApproveStore,
  onToggleStoreOpen,
  onConfirmSubscriptionPaid,
  onUpdateAnnouncement,
  onUpdateQrTimeout,
}) {
  const [tab, setTab] = useState('overview');

  const approvedStores = stores.filter((s) => s.status === 'approved');
  const totalMonthlyRevenue = approvedStores.reduce((sum, s) => {
    const validOrders =
      s.monthlyOrders +
      orders.filter((o) => o.storeId === s.id && !['refund_pending', 'cancelled_refunded'].includes(o.status)).length;
    return sum + calculateTieredFee(validOrders, billingMode).fee;
  }, 0);

  const infraMonthlyCost = 207;
  const netMonthlyProfit = totalMonthlyRevenue - infraMonthlyCost;
  const projectedAnnualRevenue = totalMonthlyRevenue * 12;

  return (
    <div className="max-w-5xl mx-auto bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
      <div className="bg-slate-950 text-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h1 className="font-bold text-lg">เจ้าของระบบ • กินแถวนี้ Control Center</h1>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Cloudflare Stack + 0% GP Capped SaaS (250–500฿/เดือน) + ภาษีมาตรา 40(8)
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-900 p-1 rounded-xl">
          {[
            { id: 'overview', label: 'ภาพรวม & กำไร' },
            { id: 'billing', label: 'โหมดเก็บเงิน & บิลร้าน' },
            { id: 'stores', label: `อนุมัติร้านค้า (${stores.length})` },
            { id: 'slips', label: `กันสลิปซ้ำ D1 (${usedSlips.length})` },
            { id: 'settings', label: 'ตั้งค่าประกาศ & QR' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                tab === t.id ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="p-5 space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">ร้านค้าเปิดใช้งาน</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{approvedStores.length} ร้าน</div>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">รายได้ค่าบริการ/เดือน</div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-1">{totalMonthlyRevenue.toLocaleString()} ฿</div>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">ต้นทุน Cloudflare + .com</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">~{infraMonthlyCost} ฿</div>
            </div>
            <div className="p-4 rounded-2xl bg-slate-900 text-white">
              <div className="text-xs text-slate-400">กำไรสุทธิต่อเดือน</div>
              <div className={`text-2xl font-extrabold mt-1 ${netMonthlyProfit >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                {netMonthlyProfit >= 0 ? `+${netMonthlyProfit.toLocaleString()}` : netMonthlyProfit.toLocaleString()} ฿
              </div>
            </div>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl text-xs text-emerald-950 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-emerald-700" />
              สถานะภาษีเงินได้บุคคลธรรมดา (มาตรา 40(8)) & VAT:
            </div>
            <div>
              • ประมาณการรายได้ทั้งปี: <strong>{projectedAnnualRevenue.toLocaleString()} บาท/ปี</strong>{' '}
              {projectedAnnualRevenue <= 212000
                ? '(อยู่ในเกณฑ์ยกเว้นภาษี 150,000 บาทแรกหลังหักค่าใช้จ่ายและค่าลดหย่อนส่วนตัว 60,000 บาท)'
                : '(เกินเกณฑ์ยกเว้น ควรยื่น ภ.ง.ด.94 และ ภ.ง.ด.90 พร้อมแนบใบเสร็จ Cloudflare หักค่าใช้จ่ายตามจริง)'}
            </div>
            <div>• เกณฑ์จด VAT 7%: ยังไม่ถึงเกณฑ์ (ต้องเกิน 1,800,000 บาท/ปี)</div>
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="p-5 space-y-4">
          <div className="p-4 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="font-bold text-sm">สวิตช์หลักควบคุมโหมดเก็บค่าบริการรายเดือน</div>
              <div className="text-xs text-slate-400 mt-0.5">
                {billingMode === 'free_beta'
                  ? 'กำลังเปิดโหมด Free Beta — ทุกร้านใช้งานฟรี 0 บาท'
                  : 'กำลังเปิดเก็บค่าบริการจริงแบบขั้นบันได 0 / 250 / 350 / 425 / สูงสุด 500 บาท/เดือน'}
              </div>
            </div>
            <button
              onClick={onToggleBillingMode}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${
                billingMode === 'free_beta' ? 'bg-emerald-500 text-slate-950' : 'bg-amber-500 text-slate-950'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>{billingMode === 'free_beta' ? 'สลับเป็นเปิดเก็บค่าบริการจริง' : 'สลับกลับเป็น Free Beta (ฟรี)'}</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b">
                <tr>
                  <th className="p-3">ชื่อร้านค้า</th>
                  <th className="p-3">ออเดอร์สำเร็จ/เดือน</th>
                  <th className="p-3">เฉลี่ย/วัน (÷30)</th>
                  <th className="p-3">ค่าบริการเดือนนี้</th>
                  <th className="p-3">สถานะบิล</th>
                  <th className="p-3">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {approvedStores.map((s) => {
                  const validCount =
                    s.monthlyOrders +
                    orders.filter((o) => o.storeId === s.id && !['refund_pending', 'cancelled_refunded'].includes(o.status)).length;
                  const info = calculateTieredFee(validCount, billingMode);
                  return (
                    <tr key={s.id}>
                      <td className="p-3 font-bold text-slate-900">{s.name}</td>
                      <td className="p-3 font-mono">{validCount}</td>
                      <td className="p-3 font-mono">{info.dailyAvg} / วัน</td>
                      <td className="p-3 font-bold text-orange-600">{info.fee} ฿</td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            info.fee === 0 || s.subscriptionStatus === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : s.subscriptionStatus === 'pending_review'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {info.fee === 0
                            ? 'ฟรี'
                            : s.subscriptionStatus === 'paid'
                            ? 'ชำระแล้ว'
                            : s.subscriptionStatus === 'pending_review'
                            ? 'รอตรวจสลิป'
                            : 'ค้างชำระ'}
                        </span>
                      </td>
                      <td className="p-3">
                        {info.fee > 0 && s.subscriptionStatus !== 'paid' && (
                          <button
                            onClick={() => onConfirmSubscriptionPaid(s.id)}
                            className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-semibold"
                          >
                            ยืนยันรับยอด
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'stores' && (
        <div className="p-5 space-y-3">
          {stores.map((s) => (
            <div key={s.id} className="p-4 border border-slate-200 rounded-2xl flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-sm text-slate-900">{s.name}</div>
                <div className="text-xs text-slate-500">
                  โซน: {ZONES.find((z) => z.id === s.zone)?.name} • พร้อมเพย์: {s.promptpayName} ({maskPromptPay(s.promptpayRaw)})
                </div>
              </div>
              <div className="flex items-center gap-2">
                {s.status === 'pending' ? (
                  <button
                    onClick={() => onApproveStore(s.id)}
                    className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold"
                  >
                    ✓ อนุมัติเปิดร้าน
                  </button>
                ) : (
                  <button
                    onClick={() => onToggleStoreOpen(s.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      s.isOpen ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {s.isOpen ? 'เปิดให้บริการอยู่' : 'ปิดร้านชั่วคราว'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'slips' && (
        <div className="p-5 space-y-3">
          <div className="text-xs text-slate-600">
            บันทึกแฮชเลขอ้างอิง Mini-QR ธปท. (<code className="font-mono">HMAC-SHA256</code>) บน Cloudflare D1 เพื่อป้องกันการนำสลิปเดิมมาใช้ซ้ำข้ามร้าน 100%
          </div>
          <div className="space-y-2">
            {usedSlips.map((sl, i) => (
              <div key={i} className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900">{sl.bank}</span> • Order: <span className="font-mono">{sl.orderId}</span> ({sl.amount} ฿)
                  <div className="font-mono text-[10px] text-slate-400 mt-0.5">SHA-256: {sl.hash}</div>
                </div>
                <span className="text-emerald-700 font-semibold">{sl.verifiedAt}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="p-5 space-y-4 max-w-lg">
          <div>
            <label className="text-xs font-bold text-slate-800">ข้อความแบนเนอร์ประกาศหน้าแอปลูกค้า</label>
            <input
              type="text"
              value={announcement}
              onChange={(e) => onUpdateAnnouncement(e.target.value)}
              className="w-full mt-1 px-3 py-2 text-xs border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-800">อายุเวลาหน้าสแกน PromptPay QR (นาที)</label>
            <select
              value={qrTimeoutMins}
              onChange={(e) => onUpdateQrTimeout(Number(e.target.value))}
              className="w-full mt-1 px-3 py-2 text-xs border border-slate-200 rounded-xl"
            >
              <option value={5}>5 นาที</option>
              <option value={10}>10 นาที (แนะนำ)</option>
              <option value={15}>15 นาที</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. MERCHANT ONBOARDING VIEW (WITH PDPA CONSENT)
// ============================================================================
export function MerchantOnboardingView({ onRegisterStore }) {
  const [name, setName] = useState('');
  const [zone, setZone] = useState('wongsawang11');
  const [promptpayRaw, setPromptpayRaw] = useState('');
  const [promptpayName, setPromptpayName] = useState('');
  const [firstMenu, setFirstMenu] = useState('');
  const [firstMenuPrice, setFirstMenuPrice] = useState('45');
  const [pdpaAccepted, setPdpaAccepted] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || !promptpayRaw.trim() || !pdpaAccepted) return;
    onRegisterStore({
      name,
      zone,
      promptpayRaw,
      promptpayName: promptpayName || name,
      firstMenu: firstMenu || 'เมนูแนะนำประจำร้าน',
      firstMenuPrice: Number(firstMenuPrice) || 45,
    });
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="max-w-md mx-auto bg-white p-6 rounded-3xl shadow-xl border border-slate-200 text-center space-y-3">
        <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
        <h2 className="font-bold text-lg text-slate-900">ส่งคำขอเปิดร้านเรียบร้อยแล้ว!</h2>
        <p className="text-xs text-slate-600">
          ข้อมูลพร้อมเพย์ถูกเข้ารหัส AES-256-GCM เรียบร้อย สลับไปที่แท็บ <strong>"3. เจ้าของระบบ (Admin)"</strong> เพื่อกดอนุมัติร้านขึ้นหน้าเว็บได้ทันที
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-md mx-auto bg-white p-6 rounded-3xl shadow-xl border border-slate-200 space-y-4"
    >
      <div>
        <span className="text-[11px] font-bold bg-orange-100 text-orange-700 px-2.5 py-0.5 rounded-full">
          0% GP • ฟรีช่วงเปิดตัว
        </span>
        <h2 className="font-bold text-lg text-slate-900 mt-1">สมัครเปิดร้านค้าหลังมอ มจพ.</h2>
        <p className="text-xs text-slate-500">ลูกค้าสแกนจ่ายเข้าบัญชีร้านตรง 100% ไม่หักเปอร์เซ็นต์</p>
      </div>

      <div className="space-y-3 text-xs">
        <div>
          <label className="font-bold text-slate-700">ชื่อร้านค้า</label>
          <input
            required
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="เช่น ข้าวมันไก่ตอนประตูหลังมอ"
            className="w-full mt-1 px-3 py-2.5 border border-slate-200 rounded-xl"
          />
        </div>

        <div>
          <label className="font-bold text-slate-700">โซนที่ตั้งร้าน</label>
          <select
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            className="w-full mt-1 px-3 py-2.5 border border-slate-200 rounded-xl"
          >
            <option value="wongsawang11">ซอยวงศ์สว่าง 11</option>
            <option value="back_gate">ประตูหลังมอ</option>
            <option value="pibulsongkhram">ซอยพิบูลสงคราม</option>
          </select>
        </div>

        <div>
          <label className="font-bold text-slate-700">เบอร์พร้อมเพย์ / เลขบัตรประชาชน 13 หลัก</label>
          <input
            required
            type="text"
            value={promptpayRaw}
            onChange={(e) => setPromptpayRaw(e.target.value)}
            placeholder="08xxxxxxxx"
            className="w-full mt-1 px-3 py-2.5 border border-slate-200 rounded-xl font-mono"
          />
        </div>

        <div>
          <label className="font-bold text-slate-700">ชื่อบัญชีพร้อมเพย์</label>
          <input
            required
            type="text"
            value={promptpayName}
            onChange={(e) => setPromptpayName(e.target.value)}
            placeholder="ชื่อ-นามสกุล เจ้าของบัญชี"
            className="w-full mt-1 px-3 py-2.5 border border-slate-200 rounded-xl"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="font-bold text-slate-700">ชื่อเมนูตั้งต้นแรก</label>
            <input
              type="text"
              value={firstMenu}
              onChange={(e) => setFirstMenu(e.target.value)}
              placeholder="เช่น ข้าวมันไก่"
              className="w-full mt-1 px-3 py-2.5 border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700">ราคาเริ่มต้น</label>
            <input
              type="number"
              value={firstMenuPrice}
              onChange={(e) => setFirstMenuPrice(e.target.value)}
              className="w-full mt-1 px-3 py-2.5 border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={pdpaAccepted}
            onChange={(e) => setPdpaAccepted(e.target.checked)}
            className="mt-0.5 rounded text-orange-500"
          />
          <span className="text-[11px] text-slate-600 leading-relaxed">
            <strong>ยินยอมตามกฎหมาย PDPA:</strong> ยินยอมให้ระบบจัดเก็บชื่อร้านและเข้ารหัสข้อมูลพร้อมเพย์ (AES-256-GCM)
            เพื่อใช้สร้าง QR รับชำระเงินค่าอาหารจากลูกค้าโดยตรงเท่านั้น
          </span>
        </label>
      </div>

      <button
        type="submit"
        disabled={!pdpaAccepted}
        className="w-full py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm disabled:bg-slate-300"
      >
        ส่งคำขอเปิดร้านค้า
      </button>
    </form>
  );
}

// ============================================================================
// 7. UNIFIED ECOSYSTEM SHELL (4 ROLES + LIVE SYNC + PRIVATE R2 VIEWER)
// ============================================================================
export default function KinTaewNeeEcosystem() {
  const [activeRole, setActiveRole] = useState('customer');
  const [stores, setStores] = useState(INITIAL_STORES);
  const [orders, setOrders] = useState(INITIAL_ORDERS);
  const [usedSlips, setUsedSlips] = useState(INITIAL_USED_SLIPS);
  const [billingMode, setBillingMode] = useState('free_beta');
  const [announcement, setAnnouncement] = useState('ช่วงเปิดตัว Free Beta! สั่งอาหารหลังมอราคาหน้าร้าน 0% GP ทุกร้าน');
  const [qrTimeoutMins, setQrTimeoutMins] = useState(10);
  const [activeMerchantId, setActiveMerchantId] = useState('store-1');
  const [privateSlipModal, setPrivateSlipModal] = useState(null);

  const handleCreateOrder = ({ storeId, storeName, items, totalAmount, transRef, bank }) => {
    const orderId = `ORD-${100 + orders.length + 1}`;
    const queueNumber = `A-0${14 + orders.length + 1}`;
    const newOrder = {
      id: orderId,
      queueNumber,
      storeId,
      storeName,
      customerName: 'นักศึกษา มจพ. (Verified)',
      items,
      totalAmount,
      status: 'waiting_confirm',
      slipStatus: 'verified_auto',
      transRef,
      r2SlipKey: `slips/${storeId}/${orderId}.jpg`,
      refundQrUploaded: false,
      refundQrValid: false,
      refundQrPreviewLabel: '',
      refundAmount: 0,
      createdAt: 'เมื่อสักครู่',
      messages: [
        {
          id: `msg-${Date.now()}`,
          sender: 'system',
          type: 'text',
          text: `ตรวจ Mini-QR ธปท. ผ่าน (${bank} • ${totalAmount} ฿) โอนตรงเข้าบัญชีร้าน 100%`,
          time: 'ตอนนี้',
        },
      ],
    };

    setOrders((prev) => [newOrder, ...prev]);
    setUsedSlips((prev) => [
      {
        transRef,
        hash: pseudoSha256(`${bank}:${transRef}`),
        bank,
        orderId,
        amount: totalAmount,
        verifiedAt: 'เมื่อสักครู่',
      },
      ...prev,
    ]);
  };

  const handleSendMessage = (orderId, sender, text) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              messages: [...o.messages, { id: `msg-${Date.now()}`, sender, type: 'text', text, time: 'ตอนนี้' }],
            }
          : o
      )
    );
  };

  const handleSendSubstitution = (orderId, targetIngredient) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const currentExtra = o.items[0]?.unitPrice || 50;
        const storeObj = stores.find((s) => s.id === o.storeId);
        const basePrice = storeObj?.baseMenus[0]?.basePrice || 45;
        const proposedPrice = basePrice + targetIngredient.extraPrice;
        const priceDiff = proposedPrice - currentExtra;

        return {
          ...o,
          messages: [
            ...o.messages,
            {
              id: `msg-${Date.now()}`,
              sender: 'merchant',
              type: 'substitute_offer',
              text: `วัตถุดิบที่สั่งหมดครับ ขอเปลี่ยนเป็น "${targetIngredient.name}" แทนได้ไหมครับ?`,
              newIngredient: targetIngredient.name,
              priceDiff,
              actionStatus: 'pending',
              time: 'ตอนนี้',
            },
          ],
        };
      })
    );
  };

  const handleAcceptSubstitution = (orderId, messageId, resolutionMode) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const targetMsg = o.messages.find((m) => m.id === messageId);
        const newIng = targetMsg?.newIngredient || 'วัตถุดิบทดแทน';
        const diff = targetMsg?.priceDiff || 0;

        const updatedItems = o.items.map((it, idx) =>
          idx === 0 ? { ...it, selectedIngredients: [newIng], unitPrice: it.unitPrice + diff } : it
        );

        const needQrRefund = resolutionMode === 'qr_refund' && diff < 0;

        return {
          ...o,
          items: updatedItems,
          totalAmount: o.totalAmount + diff,
          status: needQrRefund ? 'refund_pending' : o.status,
          refundAmount: needQrRefund ? Math.abs(diff) : o.refundAmount,
          messages: [
            ...o.messages.map((m) => (m.id === messageId ? { ...m, actionStatus: 'accepted' } : m)),
            {
              id: `msg-${Date.now()}`,
              sender: 'system',
              type: 'text',
              text:
                resolutionMode === 'cash_bag'
                  ? `ลูกค้ายืนยันเปลี่ยนเป็น "${newIng}" และรับเงินทอน ${Math.abs(diff)}฿ แนบในถุงอาหาร`
                  : resolutionMode === 'qr_refund'
                  ? `ลูกค้ายืนยันเปลี่ยนเป็น "${newIng}" — กรุณาอัปโหลดภาพ QR รับเงินส่วนต่าง ${Math.abs(diff)}฿`
                  : `ลูกค้ายืนยันเปลี่ยนเป็น "${newIng}" เรียบร้อย ใบออเดอร์อัปเดตแล้ว`,
              time: 'ตอนนี้',
            },
          ],
        };
      })
    );
  };

  const handlePayDiffSlip = (orderId, messageId) => {
    handleAcceptSubstitution(orderId, messageId, 'paid_diff');
  };

  const handleInitiateRefund = (orderId, refundAmount) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'refund_pending',
              refundAmount,
              messages: [
                ...o.messages,
                {
                  id: `msg-${Date.now()}`,
                  sender: 'merchant',
                  type: 'refund_request',
                  text: `ขออภัยครับ วัตถุดิบหมดสต็อก ขอยกเลิกออเดอร์และโอนคืนเต็มจำนวน ${refundAmount} บาท รบกวนส่งภาพ QR รับเงินให้ร้านด้วยครับ`,
                  time: 'ตอนนี้',
                },
              ],
            }
          : o
      )
    );
  };

  const handleUploadRefundQr = (orderId, fileLabel) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              refundQrUploaded: true,
              refundQrValid: true,
              refundQrPreviewLabel: fileLabel,
              messages: [
                ...o.messages,
                {
                  id: `msg-${Date.now()}`,
                  sender: 'customer',
                  type: 'text',
                  text: `อัปโหลดภาพ QR รับเงิน (${fileLabel}) ผ่านการตรวจมาตรฐาน EMVCo QR แล้ว`,
                  time: 'ตอนนี้',
                },
              ],
            }
          : o
      )
    );
  };

  const handleCompleteRefund = (orderId) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'cancelled_refunded',
              refundQrUploaded: false,
              refundQrPreviewLabel: '',
              messages: [
                ...o.messages,
                {
                  id: `msg-${Date.now()}`,
                  sender: 'system',
                  type: 'text',
                  text: `ร้านค้าแนบสลิปคืนเงิน ${o.refundAmount}฿ เรียบร้อย • ลบภาพ QR ลูกค้าออกจาก Private R2 แล้ว (PDPA) และไม่นับรวมออเดอร์นี้ในบิลรายเดือน`,
                  time: 'ตอนนี้',
                },
              ],
            }
          : o
      )
    );
  };

  const activeMerchantStore = stores.find((s) => s.id === activeMerchantId) || stores[0];

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-6 font-sans">
      <div className="max-w-5xl mx-auto mb-5 bg-white p-2.5 rounded-2xl shadow-sm border border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'customer', label: '1. แอปลูกค้า (kintaewnee.com)', icon: ShoppingBag },
            { id: 'merchant', label: '2. แอปเจ้าของร้าน (POS)', icon: Store },
            { id: 'admin', label: '3. เจ้าของระบบ (Admin)', icon: ShieldCheck },
            { id: 'onboarding', label: '4. สมัครเปิดร้านใหม่ (PDPA)', icon: UserPlus },
          ].map((role) => {
            const Icon = role.icon;
            return (
              <button
                key={role.id}
                onClick={() => setActiveRole(role.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  activeRole === role.id
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{role.label}</span>
              </button>
            );
          })}
        </div>

        {activeRole === 'merchant' && (
          <select
            value={activeMerchantId}
            onChange={(e) => setActiveMerchantId(e.target.value)}
            className="text-xs font-semibold px-3 py-2 bg-slate-900 text-white rounded-xl"
          >
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                จำลองร้าน: {s.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {activeRole === 'customer' && (
        <CustomerAppView
          stores={stores}
          orders={orders}
          announcement={announcement}
          qrTimeoutMins={qrTimeoutMins}
          usedSlips={usedSlips}
          onCreateOrder={handleCreateOrder}
          onSendMessage={handleSendMessage}
          onAcceptSubstitution={handleAcceptSubstitution}
          onUploadRefundQr={handleUploadRefundQr}
          onPayDiffSlip={handlePayDiffSlip}
        />
      )}

      {activeRole === 'merchant' && (
        <MerchantAppView
          store={activeMerchantStore}
          orders={orders}
          billingMode={billingMode}
          onUpdateOrderStatus={(id, status) =>
            setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)))
          }
          onToggleIngredient={(storeId, ingId) =>
            setStores((prev) =>
              prev.map((s) =>
                s.id === storeId
                  ? {
                      ...s,
                      ingredients: s.ingredients.map((i) => (i.id === ingId ? { ...i, inStock: !i.inStock } : i)),
                    }
                  : s
              )
            )
          }
          onAddIngredient={(storeId, name, extraPrice) =>
            setStores((prev) =>
              prev.map((s) =>
                s.id === storeId
                  ? {
                      ...s,
                      ingredients: [...s.ingredients, { id: `ing-${Date.now()}`, name, extraPrice, inStock: true }],
                    }
                  : s
              )
            )
          }
          onUpdatePromptPay={(storeId, promptpayRaw, promptpayName) =>
            setStores((prev) =>
              prev.map((s) => (s.id === storeId ? { ...s, promptpayRaw, promptpayName } : s))
            )
          }
          onSendMessage={handleSendMessage}
          onSendSubstitution={handleSendSubstitution}
          onInitiateRefund={handleInitiateRefund}
          onCompleteRefund={handleCompleteRefund}
          onPaySubscription={(storeId) =>
            setStores((prev) =>
              prev.map((s) => (s.id === storeId ? { ...s, subscriptionStatus: 'pending_review' } : s))
            )
          }
          onViewPrivateSlip={(ord) => setPrivateSlipModal(ord)}
        />
      )}

      {activeRole === 'admin' && (
        <AdminAppView
          stores={stores}
          orders={orders}
          usedSlips={usedSlips}
          billingMode={billingMode}
          announcement={announcement}
          qrTimeoutMins={qrTimeoutMins}
          onToggleBillingMode={() => setBillingMode((m) => (m === 'free_beta' ? 'active_billing' : 'free_beta'))}
          onApproveStore={(id) =>
            setStores((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'approved', isOpen: true } : s)))
          }
          onToggleStoreOpen={(id) =>
            setStores((prev) => prev.map((s) => (s.id === id ? { ...s, isOpen: !s.isOpen } : s)))
          }
          onConfirmSubscriptionPaid={(id) =>
            setStores((prev) => prev.map((s) => (s.id === id ? { ...s, subscriptionStatus: 'paid' } : s)))
          }
          onUpdateAnnouncement={setAnnouncement}
          onUpdateQrTimeout={setQrTimeoutMins}
        />
      )}

      {activeRole === 'onboarding' && (
        <MerchantOnboardingView
          onRegisterStore={({ name, zone, promptpayRaw, promptpayName, firstMenu, firstMenuPrice }) => {
            const newStore = {
              id: `store-${Date.now()}`,
              name,
              zone,
              promptpayRaw,
              promptpayName,
              isOpen: false,
              status: 'pending',
              monthlyOrders: 0,
              subscriptionStatus: 'free_beta',
              subscriptionSlip: null,
              baseMenus: [{ id: `m-${Date.now()}`, name: firstMenu, basePrice: firstMenuPrice, category: 'เมนูหลัก' }],
              ingredients: [
                { id: `ing-${Date.now()}-1`, name: 'หมูสับ / ไก่ชิ้น', extraPrice: 0, inStock: true },
                { id: `ing-${Date.now()}-2`, name: 'พิเศษเพิ่มปริมาณ', extraPrice: 10, inStock: true },
              ],
              toppings: [{ id: `top-${Date.now()}`, name: 'ไข่ดาว', price: 10 }],
            };
            setStores((prev) => [...prev, newStore]);
          }}
        />
      )}

      {privateSlipModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-sm w-full rounded-3xl p-5 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full">
                Private R2 Signed URL (หมดอายุใน 04:59)
              </span>
              <button onClick={() => setPrivateSlipModal(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="bg-slate-900 text-white p-4 rounded-2xl space-y-2 text-xs font-mono">
              <div className="text-emerald-400 font-bold">✓ BOT MINI-QR VERIFIED</div>
              <div>Bucket: kintaewnee-private-slips</div>
              <div>Key: {privateSlipModal.r2SlipKey}</div>
              <div>TransRef: {privateSlipModal.transRef}</div>
              <div>Amount: {privateSlipModal.totalAmount.toFixed(2)} THB</div>
            </div>
            <button
              onClick={() => setPrivateSlipModal(null)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold"
            >
              ปิดหน้าต่างสลิป
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
{privateSlipModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-sm w-full rounded-3xl p-5 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full">
                Private R2 Signed URL (หมดอายุใน 04:59)
              </span>
              <button onClick={() => setPrivateSlipModal(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="bg-slate-900 text-white p-4 rounded-2xl space-y-2 text-xs font-mono">
              <div className="text-emerald-400 font-bold">✓ BOT MINI-QR VERIFIED</div>
              <div>Bucket: kintaewnee-private-slips</div>
              <div>Key: {privateSlipModal.r2SlipKey}</div>
              <div>TransRef: {privateSlipModal.transRef}</div>
              <div>Amount: {privateSlipModal.totalAmount.toFixed(2)} THB</div>
            </div>
            <button
              onClick={() => setPrivateSlipModal(null)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold"
            >
              ปิดหน้าต่างสลิป
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
