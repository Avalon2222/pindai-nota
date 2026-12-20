import type { Bank, Category, DocType, Method } from "../lib/types.ts";

/** The fictional business the demo runs for. */
export const business = {
  name: "Dapur Lumbung Catering",
  city: "Sleman, Yogyakarta",
  address: "Jl. Kaliurang Km 7,5 No. 21, Sleman",
  owner: "Bu Ratri",
  ownerFirst: "Ratri",
  phone: "0812-5550-4417",
  reminderHour: 8,
};

export type CatalogItem = {
  name: string;
  unit: string;
  /** Today's price. */
  price: number;
  /** Price change over the last ~60 days, e.g. 0.3 = 30 % cheaper back then. */
  drift: number;
  /** Typical quantity per purchase [min, max]. */
  qty: [number, number];
  step?: number;
};

export type Supplier = {
  id: string;
  name: string;
  short: string;
  phone: string;
  address: string;
  docType: DocType;
  category: Category;
  method: Method;
  termsDays: number | null;
  /** Share of the bill paid up front when buying on terms. */
  downPayment?: number;
  taxRate?: number;
  discountRate?: number;
  bank: Bank | null;
  /** Days between purchases. */
  every: [number, number];
  /** How many catalog items a typical purchase has [min, max]. */
  lines: [number, number];
  numberPrefix: string;
  catalog: CatalogItem[];
};

export const suppliers: Supplier[] = [
  {
    id: "sumber-pangan",
    name: "CV Sumber Pangan Makmur",
    short: "Sumber Pangan",
    phone: "(0274) 555-8812",
    address: "Jl. Magelang Km 5 No. 88, Sleman",
    docType: "faktur",
    category: "bahan",
    method: "tempo",
    termsDays: 30,
    taxRate: 0.11,
    bank: { name: "BCA", account: "037 255 1088", holder: "CV Sumber Pangan Makmur" },
    every: [12, 16],
    lines: [3, 4],
    numberPrefix: "SPM/FJ",
    catalog: [
      { name: "Beras Mentik Wangi 25 kg", unit: "sak", price: 345_000, drift: 0.03, qty: [6, 10] },
      { name: "Minyak Goreng 18 L", unit: "jrg", price: 298_000, drift: 0.05, qty: [2, 4] },
      { name: "Gula Pasir 50 kg", unit: "krg", price: 870_000, drift: 0.02, qty: [1, 1] },
      { name: "Tepung Terigu 25 kg", unit: "sak", price: 215_000, drift: 0.01, qty: [1, 2] },
    ],
  },
  {
    id: "bu-darmi",
    name: "Toko Sayur Bu Darmi",
    short: "Bu Darmi",
    phone: "0857-5550-1923",
    address: "Pasar Gamping Los B-12",
    docType: "nota",
    category: "bahan",
    method: "tempo",
    termsDays: 7,
    bank: { name: "BRI", account: "3104 0100 5550 503", holder: "Sudarmi" },
    every: [2, 3],
    lines: [5, 7],
    numberPrefix: "",
    catalog: [
      { name: "Cabai merah keriting", unit: "kg", price: 52_000, drift: 0.12, qty: [3, 5] },
      { name: "Cabai rawit", unit: "kg", price: 68_000, drift: 0.4, qty: [1, 3] },
      { name: "Bawang merah", unit: "kg", price: 38_000, drift: 0.06, qty: [4, 6] },
      { name: "Bawang putih", unit: "kg", price: 34_000, drift: 0.02, qty: [2, 4] },
      { name: "Tomat", unit: "kg", price: 12_000, drift: -0.08, qty: [3, 5] },
      { name: "Kol", unit: "kg", price: 8_000, drift: 0, qty: [4, 8] },
      { name: "Wortel", unit: "kg", price: 14_000, drift: 0.04, qty: [3, 5] },
      { name: "Daun bawang", unit: "ikat", price: 5_000, drift: 0, qty: [4, 8] },
    ],
  },
  {
    id: "ayam-segar",
    name: "UD Ayam Segar Sleman",
    short: "Ayam Segar",
    phone: "0821-5550-7730",
    address: "Jl. Godean Km 4, Sleman",
    docType: "nota",
    category: "bahan",
    method: "tempo",
    termsDays: 14,
    downPayment: 0.3,
    bank: { name: "BRI", account: "0021 0100 5550 309", holder: "UD Ayam Segar" },
    every: [3, 4],
    lines: [2, 3],
    numberPrefix: "AS",
    catalog: [
      { name: "Ayam potong", unit: "kg", price: 36_500, drift: 0.05, qty: [18, 26] },
      { name: "Fillet dada ayam", unit: "kg", price: 58_000, drift: 0.03, qty: [5, 9] },
      { name: "Ceker ayam", unit: "kg", price: 22_000, drift: 0, qty: [2, 4] },
    ],
  },
  {
    id: "grosir-gede",
    name: "Grosir Pasar Gede",
    short: "Pasar Gede",
    phone: "(0274) 555-3307",
    address: "Jl. Mandarakan 12, Kotagede",
    docType: "struk",
    category: "bahan",
    method: "tunai",
    termsDays: null,
    bank: null,
    every: [6, 8],
    lines: [3, 5],
    numberPrefix: "",
    catalog: [
      { name: "Telur ayam", unit: "kg", price: 29_500, drift: 0.2, qty: [8, 12] },
      { name: "Kecap manis 600 ml", unit: "btl", price: 24_500, drift: 0, qty: [4, 6] },
      { name: "Santan kara 200 ml", unit: "pcs", price: 7_800, drift: 0.02, qty: [12, 24] },
      { name: "Garam halus 500 g", unit: "pcs", price: 4_500, drift: 0, qty: [4, 6] },
      { name: "Tahu putih", unit: "papan", price: 18_000, drift: 0.05, qty: [3, 5] },
    ],
  },
  {
    id: "kemasan-hijau",
    name: "PT Kemasan Hijau Nusantara",
    short: "Kemasan Hijau",
    phone: "(0274) 555-6620",
    address: "Kawasan Industri Piyungan Blok C-3, Bantul",
    docType: "faktur",
    category: "kemasan",
    method: "tempo",
    termsDays: 14,
    taxRate: 0.11,
    discountRate: 0.05,
    bank: { name: "Mandiri", account: "137 00 5550 228 1", holder: "PT Kemasan Hijau Nusantara" },
    every: [18, 24],
    lines: [3, 4],
    numberPrefix: "KHN/INV",
    catalog: [
      { name: "Paper box nasi M", unit: "pcs", price: 1_350, drift: 0.02, qty: [400, 600], step: 50 },
      { name: "Paper bowl 650 ml", unit: "pcs", price: 1_100, drift: 0, qty: [300, 400], step: 50 },
      { name: "Sendok kayu", unit: "pcs", price: 250, drift: 0, qty: [800, 1000], step: 100 },
      { name: "Kantong kertas", unit: "pcs", price: 900, drift: 0.04, qty: [200, 300], step: 50 },
    ],
  },
  {
    id: "lpg-mandiri",
    name: "Agen LPG Mandiri Jaya",
    short: "LPG Mandiri",
    phone: "0813-5550-6641",
    address: "Jl. Palagan Km 9, Sleman",
    docType: "kwitansi",
    category: "utilitas",
    method: "tunai",
    termsDays: null,
    bank: null,
    every: [6, 8],
    lines: [1, 1],
    numberPrefix: "",
    catalog: [{ name: "LPG 12 kg isi ulang", unit: "tbg", price: 215_000, drift: 0.02, qty: [3, 4] }],
  },
  {
    id: "laundry",
    name: "Bersih Laundry Kaliurang",
    short: "Laundry",
    phone: "0878-5550-2210",
    address: "Jl. Kaliurang Km 6",
    docType: "nota",
    category: "operasional",
    method: "tunai",
    termsDays: null,
    bank: null,
    every: [13, 15],
    lines: [1, 2],
    numberPrefix: "BL",
    catalog: [
      { name: "Cuci seragam & celemek", unit: "kg", price: 9_000, drift: 0, qty: [10, 14] },
      { name: "Cuci taplak & serbet", unit: "kg", price: 10_000, drift: 0, qty: [5, 8] },
    ],
  },
];

export function supplierById(id: string): Supplier | undefined {
  return suppliers.find((supplier) => supplier.id === id);
}
