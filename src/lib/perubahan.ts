import type { Agama, Kriteria, KunciKriteria, Moda, Perumahan } from "./tipe";
import type { PerumahanLengkap } from "./data";
import type { TipeSubsidi } from "./sikumbang";

/**
 * Perubahan yang disimpan admin di atas data penelitian.
 *
 * Data penelitian (`src/data/perumahan.json`) tidak pernah ditimpa. Yang disimpan hanya
 * selisihnya: nilai yang diubah, perumahan yang dihapus, perumahan yang ditambahkan, dan
 * bobot kriteria tambahan. Dengan begitu angka naskah tetap dapat direproduksi dari
 * dataset, dan setiap perubahan admin dapat dibatalkan.
 *
 * Berkas ini dipakai di peramban dan di server, jadi tidak boleh menyentuh sistem berkas.
 * Membaca dan menulis berkasnya ada di `penyimpanan.ts`.
 */
/** Waktu ke tempat ibadah per agama; null untuk perumahan tambahan admin yang belum dihitung. */
export type WaktuIbadah = Partial<Record<Agama, number>> | null;
export type WaktuModa = { sekolah: number; pasar: number; faskes: number; ibadah: WaktuIbadah };

/**
 * Bagian yang boleh diubah admin. Lokasi, waktu tempuh, dan nilai yang bergantung pada lokasi
 * (banjir, jalan raya, fasilitas besar sekitar) hanya berubah bersama-sama.
 */
export type UbahanPerumahan = {
  nama?: string;
  developer?: string;
  kecamatan?: string;
  desa?: string;
  luasBangunan?: number;
  luasLahan?: number;
  harga?: number;
  latitude?: number;
  longitude?: number;
  jarakPusatKm?: number;
  waktu?: Record<Moda, WaktuModa>;
  indeksBanjir?: number | null;
  jarakJalanUtamaM?: number | null;
  jalanUtama?: string | null;
  sekitar?: PerumahanLengkap["sekitar"];
};

/** Perumahan yang ditambahkan admin. Bentuknya sama dengan satu baris data penelitian. */
export type PerumahanTambahan = PerumahanLengkap & { ditambahPada: string };

export type Riwayat = { waktu: string; aksi: string; nama: string };

/** Tipe dan unit subsidi terbaru dari tombol "Perbarui dari SiKumbang" untuk perumahan penelitian. */
export type SikumbangTerbaru = { unitDitawarkan: number | null; tipeSubsidi: TipeSubsidi[]; diambil: string };

export type Perubahan = {
  perumahan: Record<string, UbahanPerumahan>;
  /** id perumahan data penelitian yang dihapus admin; dapat dipulihkan. */
  nonaktif: string[];
  tambahan: PerumahanTambahan[];
  /** Bobot dasar kriteria tambahan yang diubah admin. Kriteria inti tidak bisa diubah. */
  bobotTambahan: Partial<Record<KunciKriteria, number>>;
  /**
   * Tipe dan unit subsidi perumahan penelitian yang diperbarui admin dari SiKumbang. Lima kriteria
   * inti tidak tersentuh, jadi peringkat bawaan (Tabel 4.7) tetap sama dengan naskah.
   */
  sikumbang: Record<string, SikumbangTerbaru>;
  riwayat: Riwayat[];
  diubahPada: string | null;
};

export const PERUBAHAN_KOSONG: Perubahan = {
  perumahan: {},
  nonaktif: [],
  tambahan: [],
  bobotTambahan: {},
  sikumbang: {},
  riwayat: [],
  diubahPada: null,
};

/** 18 kecamatan Kabupaten Mojokerto, untuk pilihan pada formulir tambah dan edit. */
export const KECAMATAN_MOJOKERTO = [
  "Bangsal", "Dawarblandong", "Dlanggu", "Gedeg", "Gondang", "Jatirejo", "Jetis", "Kemlagi",
  "Kutorejo", "Mojoanyar", "Mojosari", "Ngoro", "Pacet", "Pungging", "Puri", "Sooko", "Trawas",
  "Trowulan",
];

/** Batas nilai yang boleh disimpan admin. Dipakai di formulir dan diperiksa lagi di server. */
export const BATAS = {
  luasBangunan: { min: 1, maks: 500 },
  luasLahan: { min: 1, maks: 2000 },
  harga: { min: 1, maks: 5_000_000_000 },
  bobot: { min: 0.01, maks: 0.5 },
  // Kotak kasar Kabupaten Mojokerto. Titik di luar ini hampir pasti salah ketik.
  latitude: { min: -7.85, maks: -7.3 },
  longitude: { min: 112.3, maks: 112.8 },
} as const;

/** Satu baris lengkap setelah perubahan admin diterapkan. */
export function terapkanKeBaris(asal: PerumahanLengkap, pr: Perubahan): PerumahanLengkap {
  // ?. karena peramban bisa menerima /api/perubahan versi lama yang belum punya kolom ini.
  const s = pr.sikumbang?.[asal.id];
  const p: PerumahanLengkap = s
    ? { ...asal, unitDitawarkan: s.unitDitawarkan, jumlahTipe: s.tipeSubsidi.length, tipeSubsidi: s.tipeSubsidi }
    : asal;
  const u = pr.perumahan[p.id];
  if (!u) return p;
  const lb = u.luasBangunan ?? p.luasBangunan;
  const lt = u.luasLahan ?? p.luasLahan;
  return {
    ...p,
    nama: u.nama ?? p.nama,
    developer: u.developer ?? p.developer,
    kecamatan: u.kecamatan ?? p.kecamatan,
    desa: u.desa ?? p.desa,
    harga: u.harga ?? p.harga,
    luasBangunan: lb,
    luasLahan: lt,
    rasioLahan: lb > 0 ? Math.round((lt / lb) * 100) / 100 : p.rasioLahan,
    latitude: u.latitude ?? p.latitude,
    longitude: u.longitude ?? p.longitude,
    jarakPusatKm: u.jarakPusatKm ?? p.jarakPusatKm,
    waktu: u.waktu ?? p.waktu,
    // null di sini berarti "dihitung ulang tapi tidak didapat", jadi tidak boleh jatuh ke nilai lama.
    indeksBanjir: "indeksBanjir" in u ? u.indeksBanjir : p.indeksBanjir,
    jarakJalanUtamaM: "jarakJalanUtamaM" in u ? u.jarakJalanUtamaM : p.jarakJalanUtamaM,
    jalanUtama: "jalanUtama" in u ? u.jalanUtama : p.jalanUtama,
    sekitar: u.sekitar ?? p.sekitar,
  };
}

/** Seluruh baris yang berlaku: data penelitian yang tidak dihapus, lalu tambahan admin. */
export function gabungBaris(asli: PerumahanLengkap[], pr: Perubahan): PerumahanLengkap[] {
  const mati = new Set(pr.nonaktif);
  return [
    ...asli.filter((p) => !mati.has(p.id)).map((p) => terapkanKeBaris(p, pr)),
    ...pr.tambahan.map((t) => terapkanKeBaris(t, pr)),
  ];
}

/** Mengubah satu baris lengkap menjadi bentuk yang dipakai perangkingan untuk satu moda. */
export function barisKePerumahan(
  p: PerumahanLengkap,
  moda: Moda,
  waktuKerja?: Record<string, number | null> | null,
  agama?: Agama | null,
  tipeCari?: number | null,
): Perumahan {
  // Perumahan tambahan admin belum punya daftar tipe; tipe acuannya luas bangunan yang diisi admin.
  const tipe = p.tipeSubsidi?.length ? p.tipeSubsidi.map((t) => t.lb) : [p.luasBangunan];
  return {
    id: p.id,
    nama: p.nama,
    developer: p.developer,
    kecamatan: p.kecamatan,
    harga: p.harga,
    latitude: p.latitude,
    longitude: p.longitude,
    nilai: {
      luasBangunan: p.luasBangunan,
      luasLahan: p.luasLahan,
      sekolah: p.waktu[moda].sekolah,
      pasar: p.waktu[moda].pasar,
      faskes: p.waktu[moda].faskes,
      pusatKab: p.jarakPusatKm,
      halaman: p.rasioLahan,
      ibadah: agama ? (p.waktu[moda].ibadah?.[agama] ?? null) : null,
      tempatKerja: waktuKerja?.[p.id] ?? null,
      banjir: p.indeksBanjir ?? null,
      jalanUtama: p.jarakJalanUtamaM ?? null,
      // Harga di bawah satu juta berarti belum tercatat dengan benar, jadi tidak ikut dinilai.
      harga: p.harga >= 1_000_000 ? p.harga : null,
      hargaPerM2: p.harga >= 1_000_000 && p.luasBangunan > 0 ? Math.round(p.harga / p.luasBangunan) : null,
      unitDitawarkan: p.unitDitawarkan ?? null,
      pilihanTipe: p.tipeSubsidi?.length || (p.jumlahTipe ?? null),
      tipeCari: tipeCari ? Math.min(...tipe.map((lb) => Math.abs(lb - tipeCari))) : null,
      angkutan: p.sekitar?.angkutan?.m ?? null,
      kampus: p.sekitar?.kampus?.m ?? null,
      spbu: p.sekitar?.spbu?.m ?? null,
    },
  };
}

/** Daftar kriteria dengan bobot tambahan dari admin. Kriteria inti tetap bobot kuesioner. */
export function kriteriaBerlaku(semua: Kriteria[], pr: Perubahan): Kriteria[] {
  return semua.map((k) => {
    const b = pr.bobotTambahan[k.kunci];
    return !k.inti && typeof b === "number" ? { ...k, bobotDasar: b } : k;
  });
}
