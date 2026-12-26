# Pindai · Foto nota, pembukuan beres sendiri

> **Snap the receipt. The books and the due dates sort themselves out.**

Pindai adalah demo pembaca nota dan faktur supplier untuk UMKM. Foto nota (faktur PPN, struk kasir, sampai nota tulisan tangan), lalu AI membaca supplier, barang, harga, total, dan jatuh tempo. Hasilnya dicek ulang, masuk buku kas, dan tagihan yang belum lunas otomatis dijadwalkan pengingatnya lewat WhatsApp.

**Demo:** https://pindai.adfastones.com (mode AI aktif, model vision Groq)

Bisnisnya, **Dapur Lumbung Catering** (Sleman, Yogyakarta), adalah bisnis fiktif. Supplier, nota, dan angkanya juga fiktif. Pembacanya sungguhan: foto nota kamu sendiri juga bisa dicoba.

![Pindai: foto nota, hasil baca, dan cek otomatis](docs/screenshots/02_hasil_baca.webp)

## 🇬🇧 In English

Pindai is a receipt and invoice reader demo for small businesses. Snap a supplier receipt (VAT invoice, till slip or a handwritten note) and an AI vision model reads the supplier, items, prices, total and due date. The app then re-does the math, flags duplicates and price hikes, files it in the ledger and schedules WhatsApp reminders before each bill is due. When the AI is off or busy, OCR runs in the browser instead, so the demo always works. The business (Dapur Lumbung Catering, Yogyakarta) is fictional. ENG | ID toggle in the top bar.

## Yang bisa dicoba

| Pindai nota | Buku kas | Jatuh tempo |
| --- | --- | --- |
| 5 contoh nota yang tanggalnya selalu hari ini | Belanja bulan ini, hutang berjalan, terlambat | Daftar tagihan: terlambat, hari ini, 7 hari ke depan |
| Foto / upload nota sendiri (kamera HP juga bisa) | Grafik belanja per minggu per kategori | Rekening supplier + tombol salin |
| Kotak sorot di kertas: supplier, nomor, tanggal, barang, total | Supplier terbesar 30 hari | **Tandai lunas** (bisa dibatalkan) |
| **Cek hitungan**: nota Bu Darmi ketahuan kelebihan Rp 30.000 | Harga yang naik/turun dibanding 4–8 minggu lalu | Atur pengingat H-3, H-1, hari H, tiap hari kalau telat |
| **Nota ganda**: scan nota yang sama dua kali → diperingatkan | Cari, filter, detail nota | Antrian pesan WhatsApp yang akan diterima pemilik |
| **Harga naik**: cabai rawit +11% dari rata-rata 30 hari | Unduh Excel (CSV) | Tambah semua tagihan ke kalender (.ics) |

Tombol **Putar demo 30 detik** memainkan alur lengkap: nota tulisan tangan masuk → AI membaca → salah hitung ketahuan → tersimpan → pengingat terjadwal.

## Cara kerjanya

```
foto nota
   │
   ├─ 1. AI Vision (Groq qwen3.8-27b, kalau GROQ_API_KEY diisi)
   │       membaca gambar → JSON: supplier, barang, total, tempo, rekening
   │
   ├─ 2. kalau AI mati/penuh: OCR di browser (Tesseract, bahasa ind+eng)
   │       teks → AI teks (gpt-oss-120b → 20b → qwen) kalau ada kunci,
   │       atau aturan pola nota Indonesia (src/lib/parse-text.ts)
   │
   └─ contoh nota tanpa AI: hasil baca yang sudah diketahui (mode cepat)
   │
   ▼
normalizeExtract → cek ulang di browser (src/lib/checks.ts)
   hitungan per baris + total, nota ganda, perubahan harga, jatuh tempo
   │
   ▼
buku kas (localStorage) + jadwal pengingat WhatsApp
```

Prinsip yang dipegang:

- **AI tidak punya kata terakhir.** Model menyalin angka apa adanya dari kertas, lalu aplikasi menghitung ulang semuanya. Kalau supplier salah jumlah, yang ketahuan justru supplier-nya, lengkap dengan tombol "Minta koreksi via WA".
- **Selalu jalan.** Tanpa kunci API, saat kuota AI habis, atau saat offline, OCR di browser tetap membaca foto. Mesin OCR disajikan dari situs ini sendiri, bukan CDN.
- **Yang ragu ditandai.** Setiap kolom punya tingkat keyakinan; yang di bawah 75% diberi label *cek lagi* dan semua kolom bisa diedit sebelum disimpan.
- **Foto tidak disimpan di server.** Foto hanya dikirim ke AI untuk dibaca. Buku kas tinggal di browser pengunjung. Log server hanya mencatat model, jumlah baris, dan durasi, bukan isi nota.
- **Contoh nota selalu segar.** Nota contoh digambar sebagai SVG dengan tanggal hari ini, lalu dijadikan JPEG sebelum dikirim ke AI, persis seperti foto dari HP.

## Struktur

```
src/
  app/                  halaman + API (api/read, api/status)
  components/           Scan, Result, Ledger, Dues, HeroVisual, Receipt
  data/business.ts      bisnis fiktif, 7 supplier, katalog + tren harga
  data/samples.ts       5 contoh nota + jawaban benarnya
  lib/receipt-svg.ts    penggambar nota (faktur, nota tulisan tangan, struk)
  lib/ai.ts             prompt + panggilan Groq (vision & teks)
  lib/normalize.ts      merapikan jawaban AI/OCR (Rp 1.250.000, 19/12/26, "tempo 14 hari")
  lib/parse-text.ts     mode cepat: OCR → data, tanpa AI
  lib/checks.ts         cek hitungan, nota ganda, harga, status jatuh tempo
  lib/seed.ts           riwayat 12 minggu (dibuat ulang tiap hari, deterministik)
  lib/reminders.ts      jadwal + isi pesan WhatsApp
  lib/exporters.ts      CSV untuk Excel, kalender .ics
scripts/copy-ocr.mjs    menyalin mesin OCR ke public/ocr saat npm install
tests/                  29 tes (node:test)
```

## Menjalankan

```bash
npm install          # juga menyalin mesin OCR ke public/ocr
npm run dev          # http://localhost:3000
npm test             # 29 tes
npm run typecheck
```

Mode AI opsional: salin `.env.example` ke `.env.local`, isi `GROQ_API_KEY` (gratis di [console.groq.com](https://console.groq.com/keys)). Tanpa kunci, semuanya tetap bisa dicoba.

Parameter URL: `?lang=en|id`, `?t=2026-12-21T09:00` (membekukan jam, untuk screenshot), `#buku-kas`, `#jatuh-tempo`.

## Untuk bisnis sungguhan

Versi produksi biasanya menambahkan: database (Supabase/Postgres) supaya buku kas dipakai bersama tim, WhatsApp Business API untuk benar-benar mengirim pengingat, foto nota diteruskan lewat WhatsApp/email ke Pindai, ekspor ke Accurate/Jurnal, dan persetujuan pembayaran bertingkat.

## Lisensi

Hak cipta dilindungi, bukan open source. Lihat [LICENSE](LICENSE).
