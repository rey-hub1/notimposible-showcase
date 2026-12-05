# notimposible.

Alat latihan belajar ala teknik Feynman: **ambil topik acak, riset sendiri 10 menit tanpa AI, lalu buktikan paham dengan merekam penjelasanmu 1 sampai 2 menit.**

Catatan, riwayat, dan rekaman tersimpan lokal di browser. Aplikasi berjalan tanpa backend, akun, atau AI.

[Coba notimposible.](https://reyno-project-demos.vercel.app/notimposible/)

## Cara menjalankan

Jalankan perintah ini dari root repo dengan Python 3. Browser membutuhkan localhost atau HTTPS untuk mengakses kamera dan mikrofon.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Buka [localhost:4173](http://localhost:4173).

## Alur pakai

1. **Ambil topik** — klik "Ambil Topik Acak" (dari semua kategori) atau pilih satu kategori. Kurang sreg? klik "Topik lain" untuk acak ulang.
2. **Riset 10 menit** — timer mulai jalan. Buka sumber riset (Wikipedia, Google, YouTube) di tab baru. Tidak ada AI, tidak ada jalan pintas. Catat 3 sampai 5 poin utama di kolom catatan (tersimpan otomatis). Timer bisa dijeda, dan bisa diakhiri lebih awal kalau sudah paham.
3. **Rekam 1 sampai 2 menit** — izinkan kamera dan mikrofon, jelaskan topikmu dengan kata-katamu sendiri. Maksimal 2 menit, berhenti otomatis. Kurang puas? rekam ulang.
4. **Simpan & ulang** — simpan sesi dengan atau tanpa video. Dari Riwayat, buka, unduh, atau hapus rekaman.

## Kategori & topik

8 kategori, 176 topik (22 per kategori), semua dalam `js/topics.js`:

| Kategori | Tema |
| --- | --- |
| Psikologi | Otak, bias, dan perilaku manusia |
| Ekonomi | Uang, pasar, dan keputusan |
| Sains & Alam | Cara kerja dunia fisik |
| Teknologi | Mesin, internet, dan digital |
| Sejarah | Peristiwa yang membentuk dunia |
| Filsafat | Pertanyaan-pertanyaan besar |
| Kesehatan | Tubuh dan cara merawatnya |
| Antariksa | Alam semesta dan isinya |

Mau nambah topik? Edit `js/topics.js`, tambah objek `{ t: "Judul", h: "Petunjuk sudut riset" }` ke array `topics` kategori yang sesuai. Link riset (Wikipedia/Google/YouTube) dibuat otomatis dari judulnya.

## Struktur proyek

```
notimposible/
  index.html      # kerangka halaman (satu halaman, 6 layar)
  styles.css      # tema gelap, tanpa framework
  js/
    topics.js     # data kategori + topik
    db.js         # penyimpanan IndexedDB (fallback memori)
    app.js        # logika: topik, timer, perekaman, riwayat
```

## Catatan teknis

- **Privasi**: video direkam via `MediaRecorder`, disimpan sebagai blob di IndexedDB browser. Tidak ada yang diunggah ke mana pun. Menghapus data situs di browser juga menghapus riwayat.
- **Unduhan**: format `.webm` (atau `.mp4` di Safari/iOS).
- **Ikon & font**: Phosphor Icons + Space Grotesk + Geist Mono via CDN, butuh internet saat pertama buka.
- **Timer**: berbasis timestamp, jadi tetap akurat walaupun tab dipindah.

## Tampilan

![Tampilan notimposible. 1](screenshots/tampilan-1.webp)

![Tampilan notimposible. 2](screenshots/tampilan-2.webp)

## Lisensi

Kode sumber proyek ini memakai [lisensi MIT](LICENSE). Ikon dan font yang dimuat dari CDN mengikuti lisensi masing-masing.
