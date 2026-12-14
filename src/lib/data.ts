import mentah from "@/data/perumahan.json";
import tujuanMentah from "@/data/fasilitas-tujuan.json";
import fotoMentah from "@/data/foto.json";
import type { Agama, Kriteria, Moda, Perumahan } from "./tipe";
import type { WaktuIbadah } from "./perubahan";
import { barisKePerumahan } from "./perubahan";

/**
 * Data penelitian yang sebenarnya: 84 perumahan subsidi di 14 kecamatan
 * Kabupaten Mojokerto, dari pangkalan data SiKumbang Tapera.
 *
 * Berkas `src/data/perumahan.json` dihasilkan oleh `skrip/buat-data.py` dari
 * `dataset_google_motor_mobil.csv` pada folder induk. Jangan diubah
 * dengan tangan; jalankan ulang skripnya kalau datasetnya diperbarui.
 */

type Waktu = { sekolah: number; pasar: number; faskes: number };

type BarisMentah = {
  id: string;
  nama: string;
  developer: string;
  kecamatan: string;
  desa: string;
  harga: number;
  latitude: number;
  longitude: number;
  luasBangunan: number;
  luasLahan: number;
  jarakPusatKm: number | null;
  rasioLahan: number | null;
  /** Indeks Bahaya Banjir InaRISK BNPB, 0 sampai 1; 0 = di luar zona bahaya. Tidak ada untuk tambahan admin. */
  indeksBanjir?: number | null;
  /** Jarak garis lurus ke jalan OSM trunk/primary/secondary terdekat, meter. */
  jarakJalanUtamaM?: number | null;
  jalanUtama?: string | null;
  /** Data tipe rumah subsidi SiKumbang (unit dan tipe komersil tidak dihitung). Tidak ada untuk tambahan admin. */
  unitDitawarkan?: number | null;
  jumlahTipe?: number | null;
  kamarTidur?: number | null;
  kamarMandi?: number | null;
  spesifikasi?: Partial<Record<"atap" | "dinding" | "lantai" | "pondasi", string | null>>;
  /** Tipe subsidi yang ditawarkan, satu per tipe SiKumbang (19 Oktober 2026). */
  tipeSubsidi?: { nama: string | null; lb: number; lt: number; harga: number | null; kamarTidur: number | null }[];
  /** Kode lokasi SiKumbang. Perumahan tambahan admin punya kalau admin mengisinya. */
  kodeSikumbang?: string | null;
  /** Foto tipe subsidi perumahan tambahan admin (langsung dari SiKumbang). Data penelitian: foto.json. */
  foto?: Foto[];
  /** Jarak garis lurus (m) ke fasilitas besar terdekat menurut OpenStreetMap, beserta namanya. */
  sekitar?: Partial<Record<"angkutan" | "kampus" | "spbu", { m: number | null; nama: string | null }>>;
  /**
   * Detik. Google Routes API, pola lalu lintas Senin 07.00 WIB. Ibadah per agama dari TomTom
   * Routing sepeda motor, waktu berangkat yang sama; moda mobil memakai nilai yang sama.
   */
  waktu: Record<Moda, Waktu & { ibadah: WaktuIbadah }>;
};

const BARIS = mentah as BarisMentah[];

/** Waktu tempuh disimpan dalam detik; pengguna membacanya dalam menit. */
export function keMenit(detik: number): number {
  return Math.max(1, Math.round(detik / 60));
}

/**
 * Bobot dasar kelima kriteria inti adalah bobot gabungan kuesioner AHP kelompok
 * MBR (n = 10, CR = 0,0051), sama dengan Tabel 4.5 naskah. Kalau kuesioner
 * bertambah, ganti kelima angka ini bersamaan dengan tabelnya.
 *
 * Kriteria tambahan tidak punya bobot dari kuesioner lapangan. Angkanya berasal
 * dari matriks perbandingan yang diisi admin sebagai expert judgment, sesuai
 * rancangan pada dokumen tanggapan revisi.
 */
export const KRITERIA: Kriteria[] = [
  {
    kunci: "luasBangunan",
    nama: "Rumahnya luas",
    satuan: "m²",
    benefit: true,
    bobotDasar: 0.207,
    inti: true,
    keterangan: "Luas bangunan rumahnya",
  },
  {
    kunci: "luasLahan",
    nama: "Tanahnya luas",
    satuan: "m²",
    benefit: true,
    bobotDasar: 0.24,
    inti: true,
    keterangan: "Luas tanah yang kamu dapat",
  },
  {
    kunci: "sekolah",
    nama: "Dekat sekolah",
    satuan: "menit",
    benefit: false,
    bobotDasar: 0.164,
    inti: true,
    keterangan: "Cepat sampai ke sekolah terdekat",
  },
  {
    kunci: "pasar",
    nama: "Dekat pasar",
    satuan: "menit",
    benefit: false,
    bobotDasar: 0.119,
    inti: true,
    keterangan: "Cepat sampai ke pasar atau pertokoan",
  },
  {
    kunci: "faskes",
    nama: "Dekat fasilitas kesehatan",
    satuan: "menit",
    benefit: false,
    bobotDasar: 0.27,
    inti: true,
    keterangan: "Cepat sampai ke puskesmas, klinik, atau RS",
  },
  {
    kunci: "pusatKab",
    nama: "Dekat pusat kabupaten",
    satuan: "km",
    benefit: false,
    bobotDasar: 0.1,
    inti: false,
    kelompok: "akses",
    keterangan: "Dekat ke pusat pemerintahan dan keramaian kabupaten",
  },
  {
    kunci: "halaman",
    nama: "Halamannya lega",
    satuan: "kali",
    benefit: true,
    bobotDasar: 0.08,
    inti: false,
    kelompok: "rumah",
    keterangan: "Sisa tanah di luar bangunan, dibanding luas rumahnya",
  },
  {
    kunci: "ibadah",
    nama: "Dekat tempat ibadah",
    satuan: "menit",
    benefit: false,
    bobotDasar: 0.09,
    inti: false,
    butuhAgama: true,
    kelompok: "lingkungan",
    keterangan: "Ke tempat ibadah terdekat sesuai agama yang kamu pilih",
  },
  {
    kunci: "tempatKerja",
    nama: "Dekat tempat kerja atau tujuan",
    satuan: "menit",
    benefit: false,
    bobotDasar: 0.12,
    inti: false,
    butuhTitikAcuan: true,
    kelompok: "akses",
    keterangan: "Waktu tempuh ke tempat kerja, rumah keluarga, atau lokasimu sekarang",
  },
  // Dua kriteria berikut berasal dari pertimbangan lain responden kuesioner (Tabel 4.14 naskah):
  // masing-masing dipilih 8 dari 11 responden, dan baru bisa dipakai setelah datanya ditemukan.
  {
    kunci: "banjir",
    nama: "Tidak rawan banjir",
    satuan: "indeks",
    benefit: false,
    bobotDasar: 0.1,
    inti: false,
    bukanUji: true,
    kelompok: "lingkungan",
    keterangan: "Indeks Bahaya Banjir InaRISK BNPB di titik perumahan; 0 berarti di luar zona bahaya",
  },
  {
    kunci: "jalanUtama",
    nama: "Dekat jalan raya utama",
    satuan: "m",
    benefit: false,
    bobotDasar: 0.08,
    inti: false,
    bukanUji: true,
    kelompok: "akses",
    keterangan: "Jarak garis lurus ke jalan provinsi, nasional, atau kolektor terdekat (OpenStreetMap)",
  },
  // Kriteria berikut diambil dari data tiap perumahan: tipe rumah pada SiKumbang Tapera dan
  // fasilitas besar yang terpetakan lengkap di OpenStreetMap. Fasilitas kecil seperti minimarket,
  // bank, dan kantor polisi sengaja tidak dipakai karena pemetaannya di wilayah ini belum lengkap.
  {
    kunci: "harga",
    nama: "Harganya lebih murah",
    satuan: "rupiah",
    benefit: false,
    bobotDasar: 0.1,
    inti: false,
    bukanUji: true,
    kelompok: "rumah",
    keterangan: "Harga tipe subsidi di SiKumbang; kebanyakan Rp150,5 sampai Rp166 juta",
  },
  {
    kunci: "hargaPerM2",
    nama: "Harga per m² bangunan lebih murah",
    satuan: "rupiah/m²",
    benefit: false,
    bobotDasar: 0.08,
    inti: false,
    bukanUji: true,
    kelompok: "rumah",
    keterangan: "Harga dibagi luas bangunan; rumah lebih besar dengan harga sama jadi lebih murah per m²",
  },
  {
    kunci: "unitDitawarkan",
    nama: "Masih banyak unit subsidi ditawarkan",
    satuan: "unit",
    benefit: true,
    bobotDasar: 0.06,
    inti: false,
    bukanUji: true,
    kelompok: "rumah",
    keterangan: "Jumlah unit subsidi yang ditawarkan di SiKumbang saat data diambil; makin banyak, makin leluasa memilih kavling",
  },
  {
    kunci: "tipeCari",
    nama: "Ada tipe yang kamu cari",
    satuan: "m²",
    benefit: false,
    bobotDasar: 0.05,
    inti: false,
    bukanUji: true,
    butuhTipe: true,
    kelompok: "rumah",
    keterangan:
      "Selisih luas bangunan antara tipe yang kamu cari dan tipe subsidi terdekat yang ditawarkan; 0 berarti tipenya ada",
  },
  {
    kunci: "pilihanTipe",
    nama: "Banyak pilihan tipe rumah subsidi",
    satuan: "tipe",
    benefit: true,
    bobotDasar: 0.05,
    inti: false,
    bukanUji: true,
    kelompok: "rumah",
    keterangan: "Jumlah tipe rumah subsidi yang terdaftar di SiKumbang, misalnya 30/60 dan 36/72",
  },
  {
    kunci: "angkutan",
    nama: "Dekat stasiun atau terminal",
    satuan: "m",
    benefit: false,
    bobotDasar: 0.08,
    inti: false,
    bukanUji: true,
    kelompok: "akses",
    keterangan: "Jarak garis lurus ke stasiun kereta atau terminal bus terdekat (OpenStreetMap)",
  },
  {
    kunci: "kampus",
    nama: "Dekat kampus",
    satuan: "m",
    benefit: false,
    bobotDasar: 0.05,
    inti: false,
    bukanUji: true,
    kelompok: "akses",
    keterangan: "Jarak garis lurus ke perguruan tinggi terdekat (OpenStreetMap)",
  },
  {
    kunci: "spbu",
    nama: "Dekat SPBU",
    satuan: "m",
    benefit: false,
    bobotDasar: 0.05,
    inti: false,
    bukanUji: true,
    kelompok: "akses",
    keterangan: "Jarak garis lurus ke pom bensin terdekat (OpenStreetMap)",
  },
];

/**
 * Menyusun daftar perumahan beserta nilai tiap kriteria untuk satu moda.
 *
 * Waktu tempuh berbeda antarmoda, jadi peringkatnya pun berbeda. Waktu tempuh
 * masuk dalam detik supaya hasilnya sama dengan Tabel 4.7. Nilai kriteria
 * yang datanya belum ada diisi null, dan perumahan yang salah satu kriteria
 * aktifnya bernilai null tidak ikut diperingkatkan.
 *
 * `waktuKerja` berisi detik dari tiap perumahan ke tempat kerja pengguna untuk
 * moda ini. Dihitung saat pengguna memilih lokasinya, lewat /api/tempat-kerja/waktu.
 */
export function perumahanUntukModa(
  moda: Moda,
  waktuKerja?: Record<string, number | null> | null,
): Perumahan[] {
  return BARIS.map((p) => barisKePerumahan(p, moda, waktuKerja));
}

export const JUMLAH_PERUMAHAN = BARIS.length;

/** Luas bangunan tipe subsidi yang ada di data, untuk pilihan kriteria "Ada tipe yang kamu cari". */
export const PILIHAN_TIPE: number[] = Array.from(
  new Set(BARIS.flatMap((p) => (p.tipeSubsidi ?? []).map((t) => t.lb))),
).sort((a, b) => a - b);

export type PerumahanLengkap = BarisMentah;

/** Seluruh kolom satu perumahan, termasuk yang tidak ikut diperingkatkan. */
export function detailPerumahan(id: string): PerumahanLengkap | undefined {
  return BARIS.find((p) => p.id === id);
}

/** Seluruh baris lengkap, untuk halaman yang menerapkan perubahan admin di server. */
export function semuaBaris(): PerumahanLengkap[] {
  return BARIS;
}

export type FasilitasTujuan = { nama: string; jenis: string };
type JenisTujuan = "sekolah" | "pasar" | "faskes";

const TUJUAN = tujuanMentah as Record<
  string,
  Partial<Record<JenisTujuan, FasilitasTujuan>> & { ibadah?: Partial<Record<Agama, string>> }
>;
const TITIK_ASLI = new Map(BARIS.map((p) => [p.id, [p.latitude, p.longitude]]));

/**
 * Fasilitas yang dipakai sebagai tujuan rute: yang tercepat dicapai dari delapan
 * kandidat terdekat, apa pun jenisnya. Dihasilkan `skrip/buat-fasilitas-tujuan.py`.
 *
 * Tidak ada untuk perumahan tambahan dari panel admin, dan tidak dipakai lagi kalau
 * admin memindahkan titiknya, karena waktunya dihitung ulang dan tujuannya bisa lain.
 */
export function fasilitasTujuan(
  p: { id: string; latitude: number; longitude: number },
  jenis: JenisTujuan,
): FasilitasTujuan | undefined {
  const asli = TITIK_ASLI.get(p.id);
  if (!asli || asli[0] !== p.latitude || asli[1] !== p.longitude) return undefined;
  return TUJUAN[p.id]?.[jenis];
}

/** Nama tempat ibadah tujuan untuk agama yang dipilih, dengan syarat yang sama. */
export function ibadahTujuan(
  p: { id: string; latitude: number; longitude: number },
  agama: Agama,
): string | undefined {
  const asli = TITIK_ASLI.get(p.id);
  if (!asli || asli[0] !== p.latitude || asli[1] !== p.longitude) return undefined;
  return TUJUAN[p.id]?.ibadah?.[agama];
}

/**
 * Foto perumahan dari SiKumbang Tapera, diunduh `skrip/ambil-foto.py`: tampak depan dan denah
 * semua tipe rumah subsidinya. Foto kawasan tidak dipakai karena sering memotret rumah komersil.
 */
export type Foto = { src: string; jenis: "kawasan" | "tampak" | "denah"; /** Nama dan ukuran tipe subsidinya. */ tipe?: string };
const FOTO = fotoMentah as Record<string, Foto[]>;

export function fotoPerumahan(id: string): Foto[] {
  return FOTO[id] ?? [];
}

export function semuaId(): string[] {
  return BARIS.map((p) => p.id);
}

/**
 * Posisi satu perumahan di antara seluruh 84 perumahan untuk satu kolom,
 * beserta nilai terbaik dan rata-ratanya. Dipakai di halaman rincian untuk
 * menjelaskan kelebihan dan kekurangannya dengan pembanding, bukan angka telanjang.
 */
export function posisiDiAntaraSemua(
  nilai: number,
  ambil: (p: PerumahanLengkap) => number | null,
  benefit: boolean,
  daftar: PerumahanLengkap[] = BARIS,
): { urutan: number; dari: number; lebihBuruk: number; rata: number; terbaik: number } {
  const semua = daftar.map(ambil).filter((v): v is number => typeof v === "number");
  const lebihBaik = semua.filter((v) => (benefit ? v > nilai : v < nilai)).length;
  return {
    urutan: lebihBaik + 1,
    dari: semua.length,
    // Yang nilainya sama tidak dihitung lebih buruk, supaya "lebih baik dari N perumahan" tetap benar.
    lebihBuruk: semua.filter((v) => (benefit ? v < nilai : v > nilai)).length,
    rata: semua.reduce((a, b) => a + b, 0) / semua.length,
    terbaik: benefit ? Math.max(...semua) : Math.min(...semua),
  };
}

export const KECAMATAN = [
  "Semua Kecamatan",
  ...Array.from(new Set(BARIS.map((p) => p.kecamatan))).sort((a, b) =>
    a.localeCompare(b, "id"),
  ),
];

/** Urutan pilihan agama. Label tempat ibadahnya dipakai pada kartu dan halaman rincian. */
export const AGAMA: { nilai: Agama; label: string; tempat: string }[] = [
  { nilai: "islam", label: "Islam", tempat: "masjid atau musala" },
  { nilai: "kristen", label: "Kristen", tempat: "gereja" },
  { nilai: "katolik", label: "Katolik", tempat: "gereja Katolik" },
  { nilai: "hindu", label: "Hindu", tempat: "pura" },
  { nilai: "buddha", label: "Buddha", tempat: "vihara" },
  { nilai: "konghucu", label: "Konghucu", tempat: "klenteng" },
];

export const MODA: { nilai: Moda; label: string; keterangan: string }[] = [
  {
    nilai: "motor",
    label: "Sepeda motor",
    keterangan: "Rute sepeda motor dari Google, pola lalu lintas Senin 07.00",
  },
  {
    nilai: "mobil",
    label: "Mobil",
    keterangan: "Rute mobil dari Google, pola lalu lintas Senin 07.00",
  },
];
