/** Tipe data bersama untuk seluruh halaman. */

export type KunciKriteria =
  | "luasBangunan"
  | "luasLahan"
  | "sekolah"
  | "pasar"
  | "faskes"
  | "pusatKab"
  | "halaman"
  | "ibadah"
  | "tipeCari"
  | "tempatKerja"
  | "banjir"
  | "jalanUtama"
  | "harga"
  | "hargaPerM2"
  | "unitDitawarkan"
  | "pilihanTipe"
  | "angkutan"
  | "kampus"
  | "spbu";

/**
 * Moda perjalanan yang tersedia.
 *
 * Sepeda tidak ada karena Google Routes API tidak menyediakan rute sepeda untuk
 * wilayah ini. Jalan kaki tidak ada karena 61 dari 84 perumahan tidak dapat
 * dirutekan menuju pasar maupun fasilitas kesehatan dengan profil pejalan kaki.
 */
export type Moda = "motor" | "mobil";

/**
 * Agama untuk kriteria tempat ibadah. Kriteria itu dihitung ke tempat ibadah terdekat dari
 * agama yang dipilih pengguna, bukan ke tempat ibadah agama apa pun.
 */
export type Agama = "islam" | "kristen" | "katolik" | "hindu" | "buddha" | "konghucu";

export type Kriteria = {
  kunci: KunciKriteria;
  nama: string;
  satuan: string;
  /** true = makin besar makin baik. false = makin kecil makin baik. */
  benefit: boolean;
  /**
   * Bobot dasar. Untuk lima kriteria inti berasal dari kuesioner AHP kelompok MBR;
   * untuk kriteria katalog berasal dari matriks perbandingan yang diisi admin.
   * Selalu dinormalisasi ulang terhadap kriteria yang sedang aktif.
   */
  bobotDasar: number;
  /** Kriteria inti selalu tersedia. Kriteria katalog bersifat pilihan. */
  inti: boolean;
  /** Butuh pengguna menunjuk titik acuan di peta lebih dulu. */
  butuhTitikAcuan?: boolean;
  /** Butuh pengguna memilih agamanya lebih dulu. */
  butuhAgama?: boolean;
  /** Butuh pengguna memilih tipe rumah (luas bangunan) yang dicari lebih dulu. */
  butuhTipe?: boolean;
  /** Datanya belum dihitung untuk seluruh perumahan. */
  butuhData?: boolean;
  /**
   * Ditambahkan setelah uji penerimaan berjalan. Tidak ditampilkan pada mode uji supaya
   * seluruh responden menilai dengan pilihan kriteria yang sama.
   */
  bukanUji?: boolean;
  /** Kelompok pada daftar "Tambah kriteria lain". Hanya untuk kriteria tambahan. */
  kelompok?: "rumah" | "akses" | "lingkungan";
  keterangan: string;
};

export type Perumahan = {
  id: string;
  nama: string;
  developer: string;
  kecamatan: string;
  harga: number;
  latitude: number;
  longitude: number;
  nilai: Record<KunciKriteria, number | null>;
};

export type BarisPeringkat = {
  perumahan: Perumahan;
  skor: number;
  peringkat: number;
};

/**
 * Seberapa penting sebuah kriteria menurut pengguna.
 * Tiga tingkat saja: orang awam bisa menjawab "penting atau tidak", tapi tidak
 * bisa menjawab "seberapa penting dalam angka".
 */
export type TingkatPenting = "abaikan" | "penting" | "paling";

/**
 * Nomor urut kepentingan per kriteria: 1 paling penting. Nomor yang sama boleh dipakai
 * lebih dari sekali. null = tidak dipakai.
 */
export type NomorUrut = Record<string, number | null>;

export type ModeBobot = "ahp" | "urutan";

export type StatusData = "memuat" | "siap" | "gagal";

/** Lokasi tempat kerja yang dipilih pengguna lewat pencarian atau dengan mengetuk peta. */
export type TempatKerja = { nama: string; alamat: string; lat: number; lon: number };

/** Tempat yang pernah dicari pengguna, disimpan di peramban untuk halaman rincian. */
export type TempatTersimpan = TempatKerja & { id: string; dari: "cari" | "peta"; waktu: string };

/** Detik dari tiap perumahan (menurut id) ke tempat kerja, per moda. null = belum bisa dihitung. */
export type WaktuKerja = {
  motor: Record<string, number | null> | null;
  mobil: Record<string, number | null> | null;
  catatan: string[];
};
