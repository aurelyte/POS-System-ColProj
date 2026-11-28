# Midnight Meridian - Sistem Informasi Kasir

Aplikasi Point of Sale (POS) berbasis web untuk operasional kasir dan manajemen toko jam tangan Midnight Meridian.

## Tujuan dan Fitur Utama

Aplikasi ini mengelola penjualan harian, stok produk, retur barang, akun pengguna, dan pelaporan penjualan dengan pemisahan hak akses antara peran `owner` dan `kasir`.

### 1. Autentikasi dan Kontrol Akses
- Login menggunakan `username` dan `password` yang diverifikasi terhadap hash `bcryptjs` (10 salt rounds).
- Otorisasi berbasis JSON Web Token (JWT) dengan masa berlaku default 8 jam (`JWT_EXPIRES_IN`).
- Peran `kasir` memiliki akses ke halaman Transaksi (`/transaksi`) dan Retur Barang (`/retur`).
- Peran `owner` memiliki akses ke halaman Dashboard (`/dashboard`), Manajemen Produk (`/produk`), Manajemen Pengguna (`/pengguna`), dan Laporan Harian (`/laporan`).

### 2. Dashboard (Owner)
- Ringkasan pendapatan hari ini, jumlah transaksi hari ini, jumlah barang terjual hari ini, dan total produk aktif.
- Daftar produk dengan stok menipis (stok kurang dari atau sama dengan 5).
- Daftar 5 transaksi terbaru.

### 3. Transaksi Penjualan (Kasir)
- Pencarian produk berdasarkan nama atau merek serta filter kategori (Jam Tangan Analog, Jam Tangan Digital, Smartwatch).
- Pengelolaan keranjang belanja dengan validasi stok produk.
- Dukungan diskon per produk (`discount_percent` pada master produk) dan perhitungan pajak otomatis sebesar 10%.
- Input nama pelanggan (opsional) dan jumlah pembayaran dengan perhitungan kembalian otomatis.
- Pembuatan nomor transaksi berformat `TRXyyyyMMdd-NNNN` serta pengurangan stok atomik di PostgreSQL menggunakan `BEGIN`, `COMMIT`, dan `ROLLBACK`.
- Tampilan struk transaksi dengan fitur cetak melalui dialog print browser (`window.print()`).

### 4. Retur Barang (Kasir)
- Pencarian transaksi berdasarkan nomor transaksi (`TRX...`).
- Pemilihan item retur, jumlah retur (divalidasi agar tidak melebihi sisa jumlah pembelian yang belum diretur), alasan retur, dan tipe retur (`refund` atau `exchange`).
- Pilihan kondisi barang: `damaged` (potongan 30% dari harga satuan), `unsuitable` (pengembalian penuh), dan `other` (pengembalian penuh).
- Pembuatan nomor retur berformat `RETyyyyMMdd-NNNN`, pengembalian stok ke inventaris produk, dan pembaruan status transaksi menjadi `partially_returned` atau `fully_returned`.

### 5. Manajemen Produk (Owner)
- Pencarian dan filter daftar produk aktif berdasarkan kategori.
- Tambah, ubah, dan nonaktifkan produk (soft delete melalui `is_active = FALSE`).
- Data produk mencakup nama, merek, model/tipe, kategori (1: Jam Tangan Analog, 2: Jam Tangan Digital, 3: Smartwatch), harga, stok, masa garansi (bulan), dan diskon (%).

### 6. Manajemen Pengguna (Owner)
- Daftar seluruh pengguna beserta peran dan status aktifnya.
- Tambah pengguna baru, ubah nama lengkap, peran, password, serta aktifkan atau nonaktifkan akun pengguna lain.

### 7. Laporan Harian dan Ekspor PDF (Owner)
- Ringkasan penjualan berdasarkan tanggal: total transaksi, pendapatan, diskon, pajak, barang terjual, jumlah retur, dan total refund retur.
- Daftar produk terlaris, sisa stok per produk, detail retur barang, dan daftar transaksi pada tanggal terpilih.
- Ekspor laporan harian ke dokumen PDF menggunakan `jsPDF` dan `jspdf-autotable`.

### 8. Skema Basis Data (PostgreSQL)
- 4 tabel utama: `users`, `products`, `transactions` (item disimpan dalam kolom `JSONB`), dan `returns` (entitas lemah dengan primary key `(transaction_id, return_number)` dan item dalam kolom `JSONB`).
- 3 view pelaporan: `stock_by_category_view`, `sales_report_view`, dan `returns_report_view`.

## Stack Teknologi

| Lapisan | Teknologi |
|---------|-----------|
| Frontend | React 18, Vite 5, Tailwind CSS 3, React Router DOM 6, Axios, React Hot Toast |
| Ekspor PDF | jsPDF, jspdf-autotable |
| Backend | Node.js 18+, Express.js 4, pg, jsonwebtoken, bcryptjs, cors, dotenv |
| Basis Data | PostgreSQL 15 |
| Container & Web Server | Docker, Docker Compose, Nginx 1.25 |

## Prasyarat Instalasi

### Menjalankan dengan Docker
- Docker dan Docker Compose terpasang dan aktif.
- Port `1644` (frontend), `5000` (backend API), dan `5432` (PostgreSQL) tersedia.

### Menjalankan secara Lokal (Development)
- Node.js versi 18 atau lebih baru dan npm.
- PostgreSQL 15 terpasang dan berjalan pada port `5432`.

## Konfigurasi Environment

Untuk menjalankan backend secara lokal, buat berkas `backend/.env` (berkas ini diabaikan oleh `.gitignore`) dengan mengacu pada variabel di `.env.example` serta variabel koneksi basis data berikut. Jangan pernah menyimpan kredensial asli atau rahasia produksi ke dalam repositori Git.

```env
PORT=5000
NODE_ENV=development
DB_HOST=localhost
DB_PORT=5432
DB_NAME=midnight_meridian
DB_USER=postgres
DB_PASSWORD=isi_password_database
JWT_SECRET=ganti_dengan_secret_yang_aman_minimal_32_karakter
JWT_EXPIRES_IN=8h
```

Variabel environment utama yang digunakan aplikasi:

| Variabel | Komponen | Keterangan | Contoh Placeholder |
|----------|----------|------------|--------------------|
| `PORT` | Backend | Port server Express | `5000` |
| `NODE_ENV` | Backend | Mode environment (`development` atau `production`) | `development` |
| `DB_HOST` | Backend | Host PostgreSQL (`db` saat memakai Docker) | `localhost` |
| `DB_PORT` | Backend | Port PostgreSQL | `5432` |
| `DB_NAME` | Backend | Nama basis data PostgreSQL | `midnight_meridian` |
| `DB_USER` | Backend | Username PostgreSQL | `postgres` |
| `DB_PASSWORD` | Backend | Kata sandi pengguna PostgreSQL | `isi_password_database` |
| `JWT_SECRET` | Backend | Kunci rahasia penandatanganan JWT (minimal 32 karakter) | `ganti_dengan_secret_yang_aman_minimal_32_karakter` |
| `JWT_EXPIRES_IN` | Backend | Masa berlaku token JWT | `8h` |
| `POSTGRES_DB` | Docker DB | Nama database awal pada container PostgreSQL | `midnight_meridian` |
| `POSTGRES_USER` | Docker DB | Username awal pada container PostgreSQL | `postgres` |
| `POSTGRES_PASSWORD` | Docker DB | Kata sandi awal pada container PostgreSQL | `isi_password_database` |
| `VITE_API_URL` | Frontend | URL referensi backend lokal saat development (opsional; Vite dev server mem-proxy `/api` ke `http://localhost:5000`) | `http://localhost:5000` |

## Cara Menjalankan

### 1. Menggunakan Docker Compose

```bash
# Masuk ke direktori proyek
cd POS-System-ColProj

# Build dan jalankan seluruh service di background
docker compose up --build -d

# Pantau log container (opsional)
docker compose logs -f
```

Alamat akses setelah seluruh container aktif:
- Aplikasi Frontend: `http://localhost:1644`
- Backend API: `http://localhost:5000/api`
- PostgreSQL: `localhost:5432`

Untuk menghentikan container:

```bash
# Menghentikan container tanpa menghapus data volume
docker compose down

# Menghentikan container beserta volume database
docker compose down -v
```

Catatan keamanan: sebelum menjalankan Docker Compose di lingkungan non-lokal, ubah variabel `POSTGRES_PASSWORD`, `DB_PASSWORD`, dan `JWT_SECRET` di `docker-compose.yml` agar tidak memakai nilai bawaan pengembangan.

### 2. Menjalankan secara Lokal (Development)

#### a. Inisialisasi Basis Data

```bash
psql -U postgres -c "CREATE DATABASE midnight_meridian;"
psql -U postgres -d midnight_meridian -f backend/database/init.sql
```

#### b. Menjalankan Backend

```bash
cd backend
npm install
npm run seed
npm run dev
```

Skrip `npm run seed` membuat akun awal (`owner`, `kasir1`, dan `kasir2`) sebagaimana didefinisikan di `backend/database/seed.js` apabila username belum ada di database. Segera ubah kata sandi bawaan setelah masuk ke sistem.

Backend API berjalan di `http://localhost:5000`. Untuk menjalankan mode produksi tanpa nodemon, gunakan `npm start`.

#### c. Menjalankan Frontend

```bash
cd frontend
npm install
npm run dev
```

Aplikasi frontend development berjalan di `http://localhost:3000` dan meneruskan permintaan `/api` ke `http://localhost:5000`.

## Pengujian dan Build Produksi

### Pengujian (Tests)

Pengujian otomatis menggunakan `node --test` bawaan Node.js (pengujian API backend menggunakan mock koneksi database `pg` sehingga dapat dijalankan tanpa server PostgreSQL aktif):

```bash
# Pengujian unit dan integrasi HTTP backend
cd backend
npm test

# Pengujian fungsi utilitas frontend
cd frontend
npm test
```

### Build Produksi Frontend

```bash
cd frontend
npm run build
```

Hasil build statis tersimpan di direktori `frontend/dist`. Untuk meninjau hasil build secara lokal, jalankan `npm run preview`.

## Struktur Proyek

```text
POS-System-ColProj/
├── .env.example
├── .gitignore
├── LICENSE
├── README.md
├── docker-compose.yml
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   ├── server.js
│   ├── config/
│   │   └── db.js
│   ├── constants/
│   │   └── categories.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── categoryController.js
│   │   ├── dashboardController.js
│   │   ├── productController.js
│   │   ├── reportController.js
│   │   ├── returnController.js
│   │   ├── transactionController.js
│   │   └── userController.js
│   ├── database/
│   │   ├── init.sql
│   │   └── seed.js
│   ├── middleware/
│   │   ├── auth.js
│   │   └── roleCheck.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── categories.js
│   │   ├── dashboard.js
│   │   ├── products.js
│   │   ├── reports.js
│   │   ├── returns.js
│   │   ├── transactions.js
│   │   └── users.js
│   ├── tests/
│   │   ├── api.test.js
│   │   └── validators.test.js
│   └── utils/
│       └── validators.js
└── frontend/
    ├── .dockerignore
    ├── Dockerfile
    ├── index.html
    ├── nginx.conf
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── vite.config.js
    ├── public/
    │   └── logo.jpeg
    ├── src/
    │   ├── App.jsx
    │   ├── index.css
    │   ├── main.jsx
    │   ├── api/
    │   │   └── client.js
    │   ├── components/
    │   │   ├── Layout.jsx
    │   │   ├── ProtectedRoute.jsx
    │   │   └── Sidebar.jsx
    │   ├── context/
    │   │   └── AuthContext.jsx
    │   ├── pages/
    │   │   ├── Dashboard.jsx
    │   │   ├── Laporan.jsx
    │   │   ├── Login.jsx
    │   │   ├── Pengguna.jsx
    │   │   ├── Produk.jsx
    │   │   ├── Retur.jsx
    │   │   └── Transaksi.jsx
    │   └── utils/
    │       └── format.js
    └── tests/
        └── format.test.js
```

## Lisensi

Proyek ini menggunakan lisensi MIT sebagaimana tercantum pada berkas [LICENSE](LICENSE).
