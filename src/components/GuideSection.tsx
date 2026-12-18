import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface GuideSectionProps {
  children?: React.ReactNode;
}

const ITEMS = [
  {
    id: 'cara-pakai',
    title: 'Cara pakai (3 langkah)',
    body: (
      <>
        <p className="font-medium text-slate-800">
          1. Pilih unggah atau isi manual. 2. Periksa semua kolom. 3. Klik Hitung dan baca hasilnya.
        </p>
        <p className="mt-2 text-slate-600">
          Kolom kosong ditandai jelas agar Anda bisa memeriksa biaya admin, biaya rutin, dan tenor
          sebelum kalkulasi dijalankan. Tombol <strong>Coba contoh</strong> di bagian atas halaman
          hanya mengisi formulir dengan contoh <strong>P5</strong> (biaya admin di muka); Anda tetap
          perlu menekan <strong>Hitung</strong>.
        </p>
        <p className="mt-2 text-slate-600">
          Di bagian atas formulir manual, menu <strong>Pilih skenario contoh</strong> berisi 25
          skenario dalam kelompok <strong>Positif</strong> (penawaran normal),{' '}
          <strong>Negatif</strong> (input salah untuk melihat pesan validasi), dan{' '}
          <strong>Tepi</strong> (kasus batas angka). Setiap skenario langsung mengisi kolom dan
          menghitung otomatis, kecuali skenario yang meminta konfirmasi atau menampilkan validasi.
        </p>
      </>
    ),
  },
  {
    id: 'cara-membaca',
    title: 'Cara membaca hasil',
    body: (
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong>Total dibayar</strong>: jumlah seluruh uang yang keluar sampai lunas, termasuk
          biaya admin di awal dan biaya rutin.
        </li>
        <li>
          <strong>Selisih biaya</strong>: total bunga dan biaya dalam Rupiah dibanding harga barang
          atau dana bersih yang diterima.
        </li>
        <li>
          <strong>Bunga efektif</strong>: persentase tahunan sebenarnya karena memperhitungkan bunga
          berbunga [majemuk] serta potongan biaya awal. Gunakan angka ini untuk membandingkan
          tawaran secara setara.
        </li>
        <li>
          <strong>Jadwal pembayaran &amp; ringkasan angka</strong>: rincian angsuran tiap periode
          serta ringkasan singkat dalam bahasa Indonesia sederhana.
        </li>
        <li>
          <strong>Kartu setara bunga flat &amp; grafik</strong>: kartu setara flat adalah cara
          hitung alternatif untuk memahami angka, bukan angka pembanding tawaran. Grafik rincian
          biaya menunjukkan komposisi pokok, bunga, biaya awal, dan biaya rutin. Kurva sisa utang
          menunjukkan penurunan utang dan bagian bunga dibanding pokok tiap cicilan. Kartu setara
          flat dan kurva hanya tampil untuk cicilan bulanan, bukan mode harian atau bayar sekaligus.
        </li>
        <li>
          <strong>Bandingkan tawaran</strong>: setelah menekan Hitung, tekan{' '}
          <strong>Tambah ke perbandingan</strong>. Ulangi untuk tawaran lain (maksimal 3). Tabel
          hanya menampilkan angka dan tidak menyatakan tawaran mana yang lebih baik. Jika nilai
          pokok atau satuan tenor berbeda, akan muncul peringatan.
        </li>
      </ul>
    ),
  },
  {
    id: 'kapasitas',
    title: 'Kapasitas kredit (arti dan patokan 30/35/40%)',
    body: (
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          Isi <strong>penghasilan bulanan bersih</strong>; jika pendapatan tidak tetap, isi bulan
          terendah yang biasa Anda terima.
        </li>
        <li>
          Tekan <strong>Tambah kredit</strong> untuk memasukkan semua cicilan yang masih berjalan
          (motor, KPR, kartu kredit, paylater, pinjol, dan lain-lain).
        </li>
        <li>
          Isi kolom <strong>Tawaran yang sedang dipertimbangkan</strong>, atau tekan tombol{' '}
          <strong>Cek kapasitas kredit dengan tawaran ini</strong> pada hasil kalkulator untuk
          mengisinya otomatis.
        </li>
        <li>
          Menu <strong>Isi data contoh</strong> menyediakan 6 simulasi siap pakai (
          <strong>S1–S6</strong>) dari kondisi longgar sampai cicilan melebihi penghasilan.
        </li>
        <li>
          Angka persen menunjukkan berapa bagian penghasilan yang terpakai untuk membayar cicilan.
          Garis <strong>30%</strong>, <strong>35%</strong>, dan <strong>40%</strong> adalah patokan
          umum sebagai pembanding, bukan keputusan kredit.
        </li>
        <li>
          <em>Sisa ruang</em> berarti masih ada selisih Rupiah di bawah garis patokan;{' '}
          <em>kelebihan</em> berarti total cicilan sudah melewati garis patokan.
        </li>
      </ul>
    ),
  },
  {
    id: 'akun-riwayat',
    title: 'Akun dan riwayat (opsional)',
    body: (
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          Tanpa masuk, semua perhitungan tetap berjalan di memori dan tidak disimpan.
        </li>
        <li>
          Tombol <strong>Masuk</strong> membuka pendaftaran atau masuk dengan email dan kata sandi.
          Jika fitur akun tidak tersedia di server, tombol masuk disembunyikan.
        </li>
        <li>
          Setelah masuk, tombol <strong>Simpan hasil</strong> muncul pada hasil hitung. Tawaran
          tersimpan ke <strong>Riwayat</strong> dan dapat diubah label, dihapus, atau dipilih 2–3
          tawaran untuk dibandingkan.
        </li>
        <li>
          Di halaman <strong>Riwayat</strong> tersedia tombol <strong>Unduh data (JSON)</strong> dan{' '}
          <strong>Hapus semua data saya</strong> untuk menghapus akun, riwayat, dan sesi.
        </li>
        <li>
          Email dan tawaran tersimpan hanya jika Anda mendaftar dan menekan Simpan hasil. Gambar
          tangkapan layar tetap tidak disimpan.
        </li>
      </ul>
    ),
  },
  {
    id: 'batas-privasi',
    title: 'Batas alat dan privasi',
    body: (
      <>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Alat ini hanya menghitung fakta angka dari data yang Anda masukkan; tidak memberi saran
            untuk mengambil atau menolak penawaran.
          </li>
          <li>
            Hasil hitungan dan patokan 30/35/40% bukan keputusan kredit dari bank atau pemberi
            pinjaman. Alat ini tidak mengakses SLIK.
          </li>
          <li>
            Tanpa login, gambar tangkapan layar, angka penghasilan, dan daftar cicilan diproses
            sementara di memori. Jika Anda mendaftar dan menekan &quot;Simpan hasil&quot;, email dan
            tawaran tersimpan di database; gambar tetap tidak disimpan.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'istilah',
    title: 'Istilah sederhana (pokok, tenor, bunga efektif, bunga flat)',
    body: (
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
        {[
          ['Pokok pinjaman', 'Jumlah uang dasar yang dipinjam atau harga tunai barang sebelum bunga dan biaya.'],
          ['Tenor', 'Lama waktu cicilan atau jangka waktu pinjaman sampai lunas.'],
          ['Cicilan', 'Uang yang dibayarkan rutin tiap periode (bulan atau hari).'],
          ['Bunga nominal', 'Bunga per bulan dikali 12, belum memperhitungkan bunga berbunga.'],
          ['Bunga efektif', 'Bunga tahunan sebenarnya setelah bunga majemuk dan potongan biaya awal.'],
          ['Bunga flat', 'Cara hitung alternatif: bunga dihitung dari pokok awal setiap periode, bukan sisa utang.'],
        ].map(([term, meaning]) => (
          <div key={term}>
            <dt className="text-xs font-semibold text-slate-900">{term}</dt>
            <dd className="text-xs text-slate-600 leading-relaxed">{meaning}</dd>
          </div>
        ))}
      </dl>
    ),
  },
];

export function GuideSection({ children }: GuideSectionProps) {
  const [openId, setOpenId] = useState<string | null>(ITEMS[0].id);

  return (
    <section
      id="panduan"
      aria-labelledby="panduan-heading"
      className="min-w-0 scroll-mt-20 border-t border-dashed border-slate-300 px-4 sm:px-8 py-6 sm:py-8 space-y-4"
    >
      <div className="text-center space-y-2">
        <span className="inline-block bg-[#10100F] text-white text-[10px] font-bold tracking-wider uppercase px-2 py-1 rounded-sm">
          4 · Panduan
        </span>
        <h2 id="panduan-heading" className="text-xl sm:text-2xl font-bold text-slate-900">
          Panduan
        </h2>
      </div>

      <div className="max-w-3xl mx-auto space-y-2.5">
        {ITEMS.map((item) => {
          const open = openId === item.id;
          return (
            <div
              key={item.id}
              className={`rounded-xl border transition-colors ${
                open ? 'border-[#10100F] bg-white' : 'border-slate-300 bg-white'
              }`}
            >
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`guide-panel-${item.id}`}
                onClick={() => setOpenId(open ? null : item.id)}
                className={`w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-3 text-left text-sm font-semibold cursor-pointer ${
                  open
                    ? 'rounded-t-xl bg-[#F4C354] text-[#10100F]'
                    : 'rounded-xl text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span className="wrap-anywhere">{item.title}</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {open && (
                <div
                  id={`guide-panel-${item.id}`}
                  className="px-4 py-3.5 text-sm text-slate-700 leading-relaxed wrap-anywhere"
                >
                  {item.body}
                  {item.id === 'batas-privasi' && (
                    <div id="batas-alat" className="scroll-mt-24 pt-3">
                      {children}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
