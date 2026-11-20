import type { Foto } from "./data";

/**
 * Data SiKumbang Tapera: tipe subsidi, jumlah unit, dan foto tipe, cukup dari kode lokasinya
 * (misalnya MJK1320152021T001, bagian akhir alamat halaman perumahan di SiKumbang).
 *
 * SiKumbang tidak punya endpoint untuk satu lokasi, jadi daftar lokasi Kabupaten Mojokerto
 * (kode wilayah 3516) ditelusuri per halaman, endpoint yang sama dengan skrip data penelitian.
 * Aturannya juga sama: hanya tipe subsidi yang diambil, jumlahUnit adalah unit subsidi, dan
 * fotonya hanya tampak dan denah tipe subsidi (foto kawasan sering memuat rumah komersil).
 */
const BASE = "https://sikumbang.tapera.go.id";
const MAKS_HALAMAN = 15;
/** Batas penelusuran seluruh daftar; 18 lokasi per halaman, Mojokerto sekitar 200-an lokasi. */
const MAKS_HALAMAN_SEMUA = 40;

export const POLA_KODE = /^[A-Z]{3}\d{10}T\d{3}$/;

export type TipeSubsidi = { nama: string | null; lb: number; lt: number; harga: number | null; kamarTidur: number | null };

export type DataSikumbang = {
  kode: string;
  namaLokasi: string | null;
  unitDitawarkan: number | null;
  tipeSubsidi: TipeSubsidi[];
  foto: Foto[];
  /** Tanggal pengambilan, ISO. */
  diambil: string;
};

type TipeMentah = {
  status?: string; nama?: string; harga?: number | string; luasBangunan?: number; luasTanah?: number;
  kamarTidur?: number; fotoTampak?: string; fotoDenah?: string;
};
type LokasiMentah = { idLokasi: string; namaPerumahan?: string; nama?: string; jumlahUnit?: number; tipeRumah?: TipeMentah[] };

export class GalatSikumbang extends Error {}

async function halaman(n: number): Promise<LokasiMentah[]> {
  const url = new URL(`${BASE}/ajax/lokasi/search`);
  url.search = new URLSearchParams({
    selectedSearch: "wilayah", skalaPerumahan: "semua", kodeWilayah: "3516", sort: "terbaru",
    searchBy: "nama-perumahan", page: String(n), limit: "18",
  }).toString();
  const res = await fetch(url, {
    headers: { "X-Requested-With": "XMLHttpRequest", Referer: `${BASE}/`, "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  if (!res.ok) throw new GalatSikumbang(`SiKumbang menjawab ${res.status}.`);
  return ((await res.json()).data ?? []) as LokasiMentah[];
}

function olah(item: LokasiMentah, diambil: string): DataSikumbang {
  const tipe = (item.tipeRumah ?? []).filter((t) => t.status === "subsidi" && t.luasBangunan && t.luasTanah);
  const namaTipe = (t: TipeMentah) => `${(t.nama ?? "").trim()} ${t.luasBangunan}/${t.luasTanah}`.trim();
  const foto: Foto[] = [];
  const sudah = new Set<string>();
  for (const jenis of ["tampak", "denah"] as const) {
    for (const t of tipe) {
      const src = jenis === "tampak" ? t.fotoTampak : t.fotoDenah;
      if (!src || sudah.has(src)) continue;
      sudah.add(src);
      foto.push({ src: src.startsWith("http") ? src : BASE + src, jenis, tipe: namaTipe(t) });
    }
  }
  return {
    kode: item.idLokasi,
    namaLokasi: item.namaPerumahan ?? item.nama ?? null,
    unitDitawarkan: typeof item.jumlahUnit === "number" ? item.jumlahUnit : null,
    tipeSubsidi: tipe
      .map((t) => {
        const h = Number(t.harga);
        return {
          nama: t.nama?.trim() || null,
          lb: Number(t.luasBangunan),
          lt: Number(t.luasTanah),
          harga: Number.isFinite(h) && h >= 1_000_000 ? h : null,
          kamarTidur: t.kamarTidur ?? null,
        };
      })
      .sort((a, b) => a.lb - b.lb || a.lt - b.lt || (a.harga ?? 0) - (b.harga ?? 0)),
    foto,
    diambil,
  };
}

export async function ambilDataSikumbang(kode: string): Promise<DataSikumbang> {
  let item: LokasiMentah | undefined;
  try {
    for (let n = 1; n <= MAKS_HALAMAN && !item; n++) {
      const isi = await halaman(n);
      if (isi.length === 0) break;
      item = isi.find((x) => x.idLokasi === kode);
    }
  } catch (e) {
    if (e instanceof GalatSikumbang) throw e;
    throw new GalatSikumbang("SiKumbang tidak bisa dihubungi. Coba simpan lagi nanti, atau kosongkan kodenya.");
  }
  if (!item) {
    throw new GalatSikumbang(`Kode ${kode} tidak ditemukan di SiKumbang Kabupaten Mojokerto. Periksa lagi kodenya.`);
  }
  return olah(item, new Date().toISOString());
}

/**
 * Seluruh lokasi Kabupaten Mojokerto di SiKumbang, per kode. Halaman diambil lima-lima
 * sekaligus sampai ada halaman kosong. Satu halaman gagal berarti seluruhnya gagal: daftar
 * yang bolong akan membuat perumahan tampak "tidak ditemukan" padahal masih ada.
 */
export async function ambilSemuaSikumbang(): Promise<Map<string, DataSikumbang>> {
  const diambil = new Date().toISOString();
  const hasil = new Map<string, DataSikumbang>();
  try {
    for (let awal = 1; awal <= MAKS_HALAMAN_SEMUA; awal += 5) {
      const nomor = [0, 1, 2, 3, 4].map((i) => awal + i).filter((n) => n <= MAKS_HALAMAN_SEMUA);
      const isi = await Promise.all(nomor.map(halaman));
      for (const item of isi.flat()) if (item.idLokasi) hasil.set(item.idLokasi, olah(item, diambil));
      if (isi.some((h) => h.length === 0)) return hasil;
    }
  } catch (e) {
    if (e instanceof GalatSikumbang) throw e;
    throw new GalatSikumbang("SiKumbang tidak bisa dihubungi. Coba lagi beberapa menit lagi.");
  }
  return hasil;
}
