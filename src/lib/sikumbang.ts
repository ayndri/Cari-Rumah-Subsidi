import type { Foto } from "./data";

/**
 * Data SiKumbang Tapera untuk perumahan yang ditambahkan admin, cukup dari kode lokasinya
 * (misalnya MJK1320152021T001, bagian akhir alamat halaman perumahan di SiKumbang).
 *
 * SiKumbang tidak punya endpoint untuk satu lokasi, jadi daftar lokasi Kabupaten Mojokerto
 * (kode wilayah 3516) ditelusuri per halaman, endpoint yang sama dengan skrip data penelitian,
 * sampai kodenya ketemu. Aturannya juga sama: hanya tipe subsidi yang diambil, dan fotonya hanya
 * tampak dan denah tipe subsidi (foto kawasan sering memuat rumah komersil).
 */
const BASE = "https://sikumbang.tapera.go.id";
const MAKS_HALAMAN = 15;

export const POLA_KODE = /^[A-Z]{3}\d{10}T\d{3}$/;

export type DataSikumbang = {
  kode: string;
  namaLokasi: string | null;
  unitDitawarkan: number | null;
  tipeSubsidi: { nama: string | null; lb: number; lt: number; harga: number | null; kamarTidur: number | null }[];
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
  });
  if (!res.ok) throw new GalatSikumbang(`SiKumbang menjawab ${res.status}.`);
  return ((await res.json()).data ?? []) as LokasiMentah[];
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
    kode,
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
    diambil: new Date().toISOString(),
  };
}
