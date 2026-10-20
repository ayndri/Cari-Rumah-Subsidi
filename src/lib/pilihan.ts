import type { JawabanBanding } from "./ahp";
import { KECAMATAN, KRITERIA } from "./data";
import type { Agama, Moda, NomorUrut, TempatKerja, TingkatPenting, WaktuKerja } from "./tipe";

/**
 * Pilihan pengguna di halaman cari. Dipakai bersama oleh halaman cari dan halaman uji
 * penerimaan, yang membaca pengaturan terakhir responden dari tempat yang sama.
 */

export const SEMUA_KECAMATAN = KECAMATAN[0];

/**
 * Kelima kriteria dari proposal menyala sejak awal supaya pengguna langsung
 * melihat hasil tanpa mengisi apa pun. Kriteria katalog dimulai dari mati.
 */
export const TINGKAT_AWAL: Record<string, TingkatPenting> = Object.fromEntries(
  KRITERIA.map((k) => [k.kunci, k.inti ? "penting" : "abaikan"]),
);

/**
 * Pilihan pengguna disimpan per tab di sessionStorage, supaya kembali dari
 * halaman rincian (lewat tautan maupun tombol back) tidak mengulang dari awal.
 * Waktu tempuh ke tempat kerja ikut disimpan agar tidak menghitung ulang ke API.
 */
export const KUNCI_SIMPAN = "cari-rumah:pilihan:v1";

/**
 * Pilihan pengunjung biasa di halaman cari: tingkat kepentingan per kriteria ditambah urutannya.
 * `urutan` berisi kriteria yang dipakai (penting atau paling penting) dari nomor 1; yang paling
 * penting selalu di depan yang penting. Selama `urutan` kosong, peringkat memakai bobot
 * kuesioner AHP atas kelima kriteria inti.
 */
export type PilihanUrut = {
  tingkat: Partial<Record<string, TingkatPenting>>;
  urutan: string[];
  /** Kriteria tambahan yang sudah dipilih dari daftar "Tambah kriteria lain". */
  ditambah: string[];
};

export const PILIHAN_AWAL: PilihanUrut = { tingkat: {}, urutan: [], ditambah: [] };
export const BATAS_DIPAKAI = 7;

/** Mengubah tingkat satu kriteria. Paling penting masuk di belakang kelompok paling penting. */
export function aturTingkat(p: PilihanUrut, kunci: string, t: TingkatPenting): PilihanUrut {
  const sisa = p.urutan.filter((k) => k !== kunci);
  if (t !== "abaikan" && !p.urutan.includes(kunci) && sisa.length >= BATAS_DIPAKAI) return p;
  let urutan = sisa;
  if (t === "paling") {
    const n = sisa.filter((k) => p.tingkat[k] === "paling").length;
    urutan = [...sisa.slice(0, n), kunci, ...sisa.slice(n)];
  } else if (t === "penting") {
    // Yang turun dari paling penting ditaruh di depan kelompok penting, sisanya di belakang.
    const n = sisa.filter((k) => p.tingkat[k] === "paling").length;
    urutan = p.tingkat[kunci] === "paling" ? [...sisa.slice(0, n), kunci, ...sisa.slice(n)] : [...sisa, kunci];
  }
  return { ...p, tingkat: { ...p.tingkat, [kunci]: t }, urutan };
}

/** Memindahkan kriteria ke nomor tertentu, dibatasi pada kelompok tingkatnya sendiri. */
export function aturNomor(p: PilihanUrut, kunci: string, nomor: number): PilihanUrut {
  if (!p.urutan.includes(kunci)) return p;
  const nPaling = p.urutan.filter((k) => p.tingkat[k] === "paling").length;
  const [awal, akhir] = p.tingkat[kunci] === "paling" ? [0, nPaling - 1] : [nPaling, p.urutan.length - 1];
  const tujuan = Math.min(akhir, Math.max(awal, nomor - 1));
  const sisa = p.urutan.filter((k) => k !== kunci);
  return { ...p, urutan: [...sisa.slice(0, tujuan), kunci, ...sisa.slice(tujuan)] };
}

/** Menambahkan kriteria tambahan; langsung penting kalau datanya sudah siap. */
export function tambahKriteria(p: PilihanUrut, kunci: string, siap: boolean): PilihanUrut {
  if (p.ditambah.includes(kunci)) return p;
  const baru = { ...p, ditambah: [...p.ditambah, kunci] };
  return siap ? aturTingkat(baru, kunci, "penting") : baru;
}

/** Melepas kriteria dari urutan, misalnya karena syaratnya (agama, tempat kerja) dihapus. */
export function lepasKriteria(p: PilihanUrut, kunci: string, hapusDariDaftar = false): PilihanUrut {
  const tingkat = { ...p.tingkat };
  delete tingkat[kunci];
  return {
    tingkat,
    urutan: p.urutan.filter((k) => k !== kunci),
    ditambah: hapusDariDaftar ? p.ditambah.filter((k) => k !== kunci) : p.ditambah,
  };
}

/**
 * Pilihan di halaman "Bandingkan sendiri" (AHP): kriteria yang dipakai dan jawaban perbandingan
 * berpasangannya. Jawaban pasangan yang kriterianya dilepas tetap disimpan, jadi memakainya lagi
 * tidak mengulang pertanyaan.
 */
export type PilihanBanding = {
  /** Kriteria yang dibandingkan, selalu dalam urutan daftar KRITERIA. */
  dipakai: string[];
  /** Kriteria tambahan yang sudah dipilih dari daftar "Tambah kriteria lain". */
  ditambah: string[];
  jawaban: JawabanBanding;
};

export const BANDING_AWAL: PilihanBanding = {
  dipakai: KRITERIA.filter((k) => k.inti).map((k) => k.kunci),
  ditambah: [],
  jawaban: {},
};

const URUTAN_DAFTAR = new Map(KRITERIA.map((k, i) => [k.kunci as string, i]));
const menurutDaftar = (a: string, b: string) => (URUTAN_DAFTAR.get(a) ?? 99) - (URUTAN_DAFTAR.get(b) ?? 99);

/** Memakai atau melepas satu kriteria. Paling banyak tujuh, paling sedikit dua. */
export function aturPakai(p: PilihanBanding, kunci: string, pakai: boolean): PilihanBanding {
  const ada = p.dipakai.includes(kunci);
  if (pakai === ada) return p;
  if (pakai && p.dipakai.length >= BATAS_DIPAKAI) return p;
  if (!pakai && p.dipakai.length <= 2) return p;
  const dipakai = pakai ? [...p.dipakai, kunci].sort(menurutDaftar) : p.dipakai.filter((k) => k !== kunci);
  return { ...p, dipakai };
}

/** Menambah kriteria tambahan dari daftar; langsung dipakai kalau datanya siap dan belum penuh. */
export function tambahBanding(p: PilihanBanding, kunci: string, siap: boolean): PilihanBanding {
  if (p.ditambah.includes(kunci)) return p;
  const baru = { ...p, ditambah: [...p.ditambah, kunci] };
  return siap ? aturPakai(baru, kunci, true) : baru;
}

/** Melepas kriteria, misalnya karena syaratnya (agama, tempat kerja) dihapus, tanpa batas minimal. */
export function lepasBanding(p: PilihanBanding, kunci: string, hapusDariDaftar = false): PilihanBanding {
  return {
    ...p,
    dipakai: p.dipakai.filter((k) => k !== kunci),
    ditambah: hapusDariDaftar ? p.ditambah.filter((k) => k !== kunci) : p.ditambah,
  };
}

export function nomorDari(p: PilihanUrut): NomorUrut {
  return Object.fromEntries(p.urutan.map((k, i) => [k, i + 1]));
}

export type Simpanan = {
  tingkat: Record<string, TingkatPenting>;
  moda: Moda;
  kecamatan: string;
  idTerpilih: string | null;
  tempatKerja: TempatKerja | null;
  waktuKerja: WaktuKerja | null;
  /** Untuk kriteria tempat ibadah. Tidak ada di simpanan lama, jadi boleh kosong. */
  agama?: Agama | null;
  /** Tingkat dan urutan untuk pengunjung biasa. Mode uji tetap memakai `tingkat`. */
  urut?: PilihanUrut;
  /** Pilihan halaman "Bandingkan sendiri". Tidak ada di simpanan lama. */
  banding?: PilihanBanding;
  /** Sekolah tertentu pilihan pengguna beserta waktu tempuh ke sana; kosong = sekolah terdekat. */
  sekolah?: { tempat: TempatKerja; waktu: WaktuKerja } | null;
};

export const SIMPANAN_AWAL: Simpanan = {
  tingkat: TINGKAT_AWAL,
  moda: "motor",
  kecamatan: SEMUA_KECAMATAN,
  idTerpilih: null,
  tempatKerja: null,
  waktuKerja: null,
  agama: null,
};

/**
 * Keadaan uji penerimaan di tab ini (halaman /uji). Selama responden berada di Bagian B,
 * halaman cari menampilkan bilah untuk kembali ke /uji.
 */
export const KUNCI_UJI = "cari-rumah:uji:v1";

/** Halaman pencarian terakhir yang dibuka (/cari atau /bandingkan), untuk tautan kembali dari rincian. */
export const KUNCI_ASAL = "cari-rumah:asal:v1";
