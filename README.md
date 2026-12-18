# Midnight Meridian

Midnight Meridian adalah aplikasi kasir berbasis web untuk toko jam tangan. Kasir dapat mencari produk, menerima pembayaran tunai, mencetak struk, dan memproses retur. Pemilik dapat memantau penjualan, mengelola stok dan akun, serta mengunduh laporan harian.

**Instalasi baru dimulai dalam keadaan kosong.** Tidak ada akun bawaan, produk contoh, maupun riwayat transaksi. Administrator server menerbitkan kode sekali pakai agar pemilik dapat membuat akun pertama.

![Dasbor penjualan, transaksi terbaru, dan peringatan stok](docs/screenshots/03-dashboard.png)

[Instalasi Docker](#instalasi-docker) · [Pengembangan lokal](#pengembangan-lokal) · [Akun pertama](#akun-pertama) · [Panduan penggunaan](#panduan-penggunaan) · [Pengujian](#pengujian)

## Teknologi dan prasyarat

| Bagian | Teknologi |
| --- | --- |
| Antarmuka | React 18, Vite 5, Tailwind CSS 3, React Router 6, Axios, React Hot Toast, Lucide React |
| Laporan | jsPDF dan jspdf-autotable |
| API | Node.js, Express 4, pg, bcryptjs, jsonwebtoken |
| Penyimpanan | PostgreSQL 15 |
| Kontainer | Docker Compose, Nginx |

Pilih salah satu cara instalasi. Untuk Docker, siapkan Docker Engine dan plugin Docker Compose. Untuk pengembangan lokal, siapkan Node.js 18 atau lebih baru, npm, PostgreSQL 15 serta alat `createdb` dan `psql`. Jalankan perintah dari direktori utama proyek. Contoh perintah menggunakan Bash.

## Instalasi Docker

1. Untuk instalasi baru, salin templat konfigurasi jika berkas tujuan belum ada.

   ```bash
   cp -n .env.example .env
   ```

2. Isi `.env` sesuai tabel berikut. Jalankan `openssl rand -hex 32` dua kali untuk memperoleh dua nilai acak yang berbeda. Simpan berkas ini hanya di server.

   | Variabel | Penggunaan |
   | --- | --- |
   | `POSTGRES_DB` | Nama basis data, secara bawaan `midnight_meridian` |
   | `POSTGRES_USER` | Pengguna PostgreSQL, secara bawaan `postgres` |
   | `POSTGRES_PASSWORD` | Kata sandi PostgreSQL, wajib diisi |
   | `JWT_SECRET` | Kunci penandatanganan sesi, wajib diisi |
   | `JWT_EXPIRES_IN` | Masa berlaku token, secara bawaan `8h` |

3. Pastikan port 1644, 5000, dan 5432 tersedia. Periksa konfigurasi dan jalankan layanan.

   ```bash
   docker compose config -q
   docker compose up --build -d
   docker compose ps
   ```

4. Setelah API siap, buat kode untuk [akun pertama](#akun-pertama) dari terminal administrator.

   ```bash
   docker compose exec backend npm run --silent setup-code
   ```

Buka [aplikasi](http://localhost:1644). Nginx menyajikan antarmuka dan meneruskan permintaan `/api` ke Express. Port API dan PostgreSQL di host hanya terikat ke alamat loopback. Gunakan HTTPS dan batasi akses jaringan sebelum menggunakan aplikasi di luar mesin lokal.

Untuk menghentikan layanan, jalankan `docker compose down`. Data tetap berada di volume `postgres_data`.

## Pengembangan lokal

Buat basis data baru dengan pengguna PostgreSQL yang memiliki izin membuat basis data. Sesuaikan nama pengguna dan alamat server bila perlu.

```bash
createdb -h localhost -U postgres midnight_meridian
psql -h localhost -U postgres -d midnight_meridian -v ON_ERROR_STOP=1 -f backend/database/init.sql
npm --prefix backend ci
npm --prefix frontend ci
```

Buat `backend/.env`. Lengkapi dua nilai kosong dengan kata sandi pengguna PostgreSQL yang berlaku dan kunci JWT acak. Berkas ini dibaca langsung oleh Express. Berkas `.env` di direktori utama digunakan oleh Compose.

```dotenv
DB_HOST=localhost
DB_PORT=5432
DB_NAME=midnight_meridian
DB_USER=postgres
DB_PASSWORD=
JWT_SECRET=
JWT_EXPIRES_IN=8h
PORT=5000
NODE_ENV=development
```

Terbitkan kode sekali pakai lalu jalankan API.

```bash
npm --prefix backend run --silent setup-code
npm --prefix backend run dev
```

Jalankan antarmuka dari terminal kedua.

```bash
npm --prefix frontend run dev
```

Buka [aplikasi lokal](http://localhost:3000). Vite meneruskan `/api` ke `http://localhost:5000`. Jika port Express diubah, sesuaikan juga target proksi di `frontend/vite.config.js`. Gunakan `npm --prefix backend start` untuk menjalankan API tanpa pemuatan ulang otomatis.

## Akun pertama

1. Buka aplikasi dari perangkat tepercaya. Sistem akan mengarahkan Anda ke `/setup`.
2. Masukkan kode yang diterbitkan di terminal server. Jangan menyalin kode ke repositori, tangkapan layar, atau variabel lingkungan frontend.
3. Isi nama lengkap dan nama pengguna sepanjang 3–50 karakter. Gunakan huruf Latin tanpa aksen, angka, titik, garis bawah, atau tanda hubung.
4. Masukkan kata sandi minimal 12 karakter dan maksimal 72 bita, lalu ulangi. Pilih **Buat akun pemilik**.
5. Masuk dengan akun tersebut. Buka **Produk** dan **Pengguna** untuk menyiapkan toko.

Jika kode hilang sebelum pendaftaran selesai, ulangi perintah `setup-code`. Kode sebelumnya langsung kedaluwarsa. Server hanya menyimpan ringkasan SHA-256 kode. Server memeriksa kode dan mengunci baris instalasi selama pembuatan akun. Peran pemilik ditetapkan oleh server dan kata sandi disimpan sebagai hash bcrypt.

<details>
<summary>Penyiapan, halaman masuk, dan dasbor kosong</summary>

![Formulir pemilik pertama](docs/screenshots/01-setup.png)
![Halaman masuk](docs/screenshots/02-login.png)
![Dasbor sebelum ada produk atau penjualan](docs/screenshots/16-empty-dashboard.png)

</details>

### Inisialisasi dan pembaruan instalasi lama

PostgreSQL menjalankan `backend/database/init.sql` saat volume Docker masih baru. Skrip menyediakan tabel pengguna, produk, transaksi dan retur, beserta tiga tampilan pelaporan. Definisi kategori analog, digital, dan jam pintar tetap tersedia meskipun katalog kosong.

Saat mulai, API menyiapkan tabel penanda `installation`. Akun yang sudah ada, termasuk akun nonaktif, menutup penyiapan awal. Setelah berhasil, penyiapan tetap tertutup meskipun semua akun dinonaktifkan. Penerbitan kode juga ditolak.

Untuk memperbarui instalasi lama, cadangkan data terlebih dahulu. Pertahankan nama proyek Compose, volume, nama basis data, pengguna, dan kata sandi PostgreSQL yang sama. Isi konfigurasi baru sebelum menjalankan ulang Compose. Mengganti nilai di `.env` tidak mengubah kata sandi dalam volume yang sudah ada. Gunakan kunci JWT privat baru jika kunci lama pernah dibagikan. Pergantian kunci mengakhiri sesi lama. Tinjau akun lama yang masih aktif dan ubah kata sandi yang pernah digunakan untuk demonstrasi.

## Panduan penggunaan

Semua tangkapan layar berasal dari aplikasi yang berjalan dengan data fiktif di basis data uji terpisah. Data tersebut tidak dimuat saat instalasi.

### Pemilik

- **Dasbor** menampilkan pendapatan, jumlah transaksi, unit terjual, produk aktif, lima transaksi terbaru, dan stok yang tersisa paling banyak lima unit.
- **Produk** → **Tambah produk**. Isi nama, merek, kategori, harga, stok, garansi, dan diskon. Model bersifat opsional. Produk yang dinonaktifkan keluar dari katalog aktif dan tetap tercatat pada penjualan sebelumnya.
- **Pengguna** → **Tambah pengguna**. Pilih peran **Kasir**, isi identitas dan kata sandi, lalu simpan. Gunakan tombol ubah untuk mengganti kata sandi. Kosongkan kedua kolom kata sandi untuk mempertahankannya. Sistem melindungi akun pemilik aktif terakhir.

<details>
<summary>Katalog dan formulir produk</summary>

![Katalog dengan stok dan harga jual](docs/screenshots/09-produk.png)
![Perubahan data dan pratinjau harga](docs/screenshots/10-produk-form.png)

</details>

<details>
<summary>Daftar akun dan pembuatan pengguna</summary>

![Peran dan status pengguna](docs/screenshots/11-pengguna.png)
![Formulir akun kasir](docs/screenshots/12-pengguna-form.png)

</details>

### Penjualan

Masuk sebagai kasir. Cari nama, merek, atau model, lalu pilih produk untuk memasukkannya ke keranjang. Atur jumlah sesuai stok. Diskon produk dihitung sebelum pajak 10%. Masukkan uang yang diterima atau pilih **Uang pas**. Periksa kembalian dan pilih **Proses transaksi**. Setelah transaksi tersimpan, pilih **Cetak struk** atau **Transaksi baru**.

![Keranjang dan perincian pembayaran](docs/screenshots/05-transaksi-cart.png)

<details>
<summary>Pemilihan produk dan struk</summary>

![Katalog kasir](docs/screenshots/04-transaksi.png)
![Struk setelah pembayaran](docs/screenshots/06-transaksi-receipt.png)

</details>

### Retur barang

Masukkan nomor transaksi lengkap dari struk. Pilih produk, jumlah yang masih dapat diretur, kondisi barang, jenis retur, dan alasan. Periksa nilai retur sebelum mengonfirmasi. Nilai dihitung dari harga satuan awal. Potongan untuk barang rusak sebesar 30%. Retur yang disetujui mengembalikan stok barang asal. Untuk penukaran, stok barang pengganti perlu disesuaikan secara terpisah.

<details>
<summary>Pencarian, perhitungan, konfirmasi, dan hasil retur</summary>

![Pencarian nomor transaksi](docs/screenshots/07-retur.png)
![Potongan kondisi rusak](docs/screenshots/08-retur-detail.png)
![Konfirmasi penukaran](docs/screenshots/20-retur-confirm.png)
![Status retur penuh](docs/screenshots/17-retur-success.png)

</details>

### Laporan harian

Pilih tanggal lalu tekan **Unduh PDF**. Daftar transaksi dan hitungan transaksi di dasbor mencakup retur penuh. Ringkasan penjualan harian, pendapatan, unit terjual, dan produk terlaris mengecualikan transaksi yang sudah diretur penuh. Transaksi dengan retur sebagian tetap dihitung sesuai penjualan asal. Nilai retur ditampilkan terpisah menurut tanggal pemrosesan. Kolom diskon transaksi menunjukkan diskon tingkat transaksi. Diskon produk sudah tercermin dalam subtotal barang. Stok menunjukkan persediaan terkini.

<details>
<summary>Ringkasan keuangan dan daftar transaksi</summary>

![Laporan harian pemilik](docs/screenshots/13-laporan.png)

</details>

<details>
<summary>Navigasi, dasbor, katalog, dan keranjang di ponsel</summary>

![Menu ponsel](docs/screenshots/19-mobile-menu.png)
![Dasbor ponsel](docs/screenshots/14-mobile-dashboard.png)
![Katalog ponsel](docs/screenshots/15-mobile-transaksi.png)
![Pembayaran ponsel](docs/screenshots/18-mobile-cart.png)

</details>

## Pengujian

Setelah memasang dependensi dengan `npm ci` pada kedua direktori, jalankan pengujian HTTP dengan simulasi PostgreSQL, pengujian validasi, serta pengujian keranjang dan perhitungan.

```bash
npm --prefix backend test
npm --prefix frontend test
```

Untuk pengujian integrasi PostgreSQL, gunakan server uji terpisah dengan konfigurasi koneksi backend yang sesuai. Contoh berikut menggunakan pengguna lokal `postgres` dan basis data khusus pengujian.

```bash
createdb -h localhost -U postgres mm_test_pos
DB_NAME=mm_test_pos npm --prefix backend run test:postgres
```

Skrip mensyaratkan awalan `mm_test_`, membuat skema acak, lalu membersihkan skema tersebut. Pengujian mencakup instalasi kosong, pendaftaran serentak, autentikasi, pembatasan akses, transaksi, retur, dan kompatibilitas data lama.

### Build produksi

```bash
npm --prefix frontend run build
docker compose config -q
docker compose build
```

Vite menghasilkan berkas statis di `frontend/dist/`. Untuk menjalankan hasil build dengan proksi API, gunakan layanan Nginx dalam Compose.

## Struktur proyek

```text
backend/
  config/           Koneksi PostgreSQL
  constants/        Kategori jam tangan
  controllers/      Logika API dan perhitungan
  database/         Skema SQL, penanda instalasi, dan penerbitan kode
  middleware/       Autentikasi dan pemeriksaan peran
  routes/           Rute Express
  tests/            Pengujian HTTP, validasi, dan PostgreSQL
  utils/            Validasi dan pembulatan
  server.js         Titik masuk API
frontend/
  public/           Logo toko
  src/              Halaman, komponen, konteks sesi, klien API, dan utilitas
  tests/            Pengujian keranjang dan format
  nginx.conf        Proksi API dan perutean aplikasi
docs/screenshots/   Tangkapan layar aplikasi
docker-compose.yml  Layanan db, backend, dan frontend
```

## Pemecahan masalah

| Gejala | Langkah pemeriksaan |
| --- | --- |
| Compose menolak konfigurasi | Periksa nilai wajib di `.env` dan jalankan `docker compose config -q`. |
| API belum siap | Periksa `docker compose logs backend db` dan buka `http://localhost:5000/api/health`. Pada instalasi lokal, pastikan skema sudah dibuat dan pengguna basis data dapat membuat tabel. |
| Kode penyiapan ditolak | Gunakan kode terbaru dari server yang terhubung ke basis data yang sama. Jika akun sudah ada, gunakan halaman masuk. |
| Data lama tidak terlihat | Periksa proyek Compose, volume, dan konfigurasi koneksi sebelum membuat akun atau data apa pun. |
| Sambungan terputus saat pembayaran | Periksa riwayat transaksi bersama pemilik sebelum mengulangi pembayaran. |

## Lisensi

Midnight Meridian menggunakan [Lisensi MIT](LICENSE).
