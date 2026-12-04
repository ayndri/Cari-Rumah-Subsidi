import type { Foto } from "./data";
import { BATAS, KECAMATAN_MOJOKERTO } from "./perubahan";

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
export type LokasiMentah = {
  idLokasi: string; namaPerumahan?: string; nama?: string; jumlahUnit?: number; tipeRumah?: TipeMentah[];
  /** Untuk mencari perumahan baru: status aktif, titik "lat,lon", wilayah, dan pengembang. */
  aktivasi?: boolean; koordinatPerumahan?: string; kecamatan?: string; kelurahan?: string; pengembang?: string;
};

export class GalatSikumbang extends Error {}

/** Penyebab kegagalan dalam kata-kata singkat, supaya pesan galat menunjukkan apa yang terjadi. */
function sebab(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  if (e.name === "TimeoutError" || e.name === "AbortError") return "tidak menjawab dalam 20 detik";
  const c = (e as { cause?: { code?: string; message?: string } }).cause;
  return c?.code ?? c?.message ?? e.message;
}

async function halamanSekali(n: number): Promise<LokasiMentah[]> {
  const url = new URL(`${BASE}/ajax/lokasi/search`);
  url.search = new URLSearchParams({
    selectedSearch: "wilayah", skalaPerumahan: "semua", kodeWilayah: "3516", sort: "terbaru",
    searchBy: "nama-perumahan", page: String(n), limit: "18",
  }).toString();
  const res = await fetch(url, {
    headers: {
      "X-Requested-With": "XMLHttpRequest",
      Referer: `${BASE}/`,
      Accept: "application/json, text/javascript, */*; q=0.01",
      "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  const teks = await res.text();
  if (!res.ok) throw new Error(`SiKumbang menjawab ${res.status}`);
  try {
    return (JSON.parse(teks).data ?? []) as LokasiMentah[];
  } catch {
    throw new Error(`jawaban bukan data (${teks.slice(0, 60).replace(/\s+/g, " ")})`);
  }
}

/** Satu halaman, dicoba sampai tiga kali: SiKumbang kadang memutus sambungan sesaat. */
async function halaman(n: number): Promise<LokasiMentah[]> {
  let terakhir: unknown;
  for (let k = 0; k < 3; k++) {
    try {
      return await halamanSekali(n);
    } catch (e) {
      terakhir = e;
      if (e instanceof Error && e.name === "TimeoutError") break;
      await new Promise((r) => setTimeout(r, 800 * (k + 1)));
    }
  }
  throw new GalatSikumbang(`SiKumbang tidak bisa dihubungi (${sebab(terakhir)}). Coba lagi beberapa menit lagi.`);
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
    throw new GalatSikumbang(pesanTidakDitemukan(kode));
  }
  return olah(item, new Date().toISOString());
}

/**
 * Seluruh lokasi Kabupaten Mojokerto di SiKumbang, per kode. Halaman diambil tiga-tiga
 * sekaligus sampai ada halaman kosong. Satu halaman gagal berarti seluruhnya gagal: daftar
 * yang bolong akan membuat perumahan tampak "tidak ditemukan" padahal masih ada.
 */
export async function ambilSemuaMentah(): Promise<LokasiMentah[]> {
  const semua: LokasiMentah[] = [];
  try {
    for (let awal = 1; awal <= MAKS_HALAMAN_SEMUA; awal += 3) {
      const nomor = [0, 1, 2].map((i) => awal + i).filter((n) => n <= MAKS_HALAMAN_SEMUA);
      const isi = await Promise.all(nomor.map(halaman));
      for (const item of isi.flat()) {
        const r = rampingkan(item);
        if (r) semua.push(r);
      }
      if (isi.some((h) => h.length === 0)) return semua;
    }
  } catch (e) {
    if (e instanceof GalatSikumbang) throw e;
    throw new GalatSikumbang("SiKumbang tidak bisa dihubungi. Coba lagi beberapa menit lagi.");
  }
  return semua;
}

export async function ambilSemuaSikumbang(): Promise<Map<string, DataSikumbang>> {
  return olahMentah(await ambilSemuaMentah());
}

/*
 * Perumahan subsidi baru: lokasi di SiKumbang yang belum ada di sistem. Aturannya sama dengan
 * skrip pengambilan data penelitian (scrape_sikumbang_api.py, 16 Juni 2026), yang menghasilkan
 * 84 perumahan: lokasi berstatus aktif, punya sedikitnya satu tipe berstatus subsidi, dan tipe
 * acuannya tipe subsidi termurah (harga, luas bangunan, luas tanah diambil dari tipe itu).
 * Koordinat dibulatkan lima desimal. Nama yang ditulis huruf besar semua dirapikan seperti
 * dataset penelitian.
 */
export type KandidatBaru = {
  kode: string; nama: string; developer: string; kecamatan: string; desa: string;
  harga: number; luasBangunan: number; luasLahan: number; latitude: number; longitude: number;
  tipeAcuan: string | null; jumlahTipe: number; unit: number | null;
  /** Alasan belum bisa ditambahkan lewat formulir (misalnya kecamatan atau titik di luar batas). */
  masalah: string | null;
};

/** Peristiwa peramban antara daftar perumahan baru (PerbaruiSikumbang) dan tabel admin. */
export const ACARA_TAMBAH = "sikumbang:tambah";
export const ACARA_DITAMBAH = "sikumbang:ditambah";
export type IsianDariSikumbang = {
  /** Sama bentuknya dengan NilaiForm pada FormPerumahan. */
  isi: {
    nama: string; developer: string; kecamatan: string; desa: string; harga: string;
    luasBangunan: string; luasLahan: string; latitude: string; longitude: string; kodeSikumbang: string;
  };
  /** Lokasinya yang sudah dibaca peramban, supaya tidak perlu dicari lagi saat menyimpan. */
  mentah: LokasiMentah | null;
};

export function isianDariKandidat(k: KandidatBaru): IsianDariSikumbang["isi"] {
  const koma = (n: number) => String(n).replace(".", ",");
  return {
    nama: k.nama, developer: k.developer, kecamatan: k.kecamatan, desa: k.desa, harga: String(Math.round(k.harga)),
    luasBangunan: koma(k.luasBangunan), luasLahan: koma(k.luasLahan),
    latitude: koma(k.latitude), longitude: koma(k.longitude), kodeSikumbang: k.kode,
  };
}

const KATA_TETAP = new Set(["PT", "CV", "UD", "TBK", "II", "III", "IV", "VI", "KPR", "BTN"]);
function rapikanNama(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  if (t !== t.toUpperCase()) return t;
  return t
    .split(" ")
    .map((w) => (KATA_TETAP.has(w.replace(/[.,]/g, "")) ? w : w.charAt(0) + w.slice(1).toLowerCase()))
    .join(" ");
}

export function kandidatBaru(daftar: LokasiMentah[], kodeAda: Set<string>): KandidatBaru[] {
  const hasil: KandidatBaru[] = [];
  for (const x of daftar) {
    if (kodeAda.has(x.idLokasi) || x.aktivasi !== true) continue;
    const subsidi = (x.tipeRumah ?? []).filter((t) => t.status === "subsidi");
    if (subsidi.length === 0) continue;
    // Harga di bawah Rp1 juta dianggap tidak tercatat (ada yang ditulis "150"), sama dengan olah().
    const hargaDari = (t: TipeMentah) => (Number(t.harga) >= 1_000_000 ? Number(t.harga) : Infinity);
    const acuan = [...subsidi].sort((a, b) => hargaDari(a) - hargaDari(b))[0];
    // toFixed membulatkan nilai biner yang sama dengan round(x, 5) di Python (skrip penelitian).
    const [la, lo] = (x.koordinatPerumahan ?? "").split(",").map((v) => Number(Number(v).toFixed(5)));
    const k: KandidatBaru = {
      kode: x.idLokasi,
      nama: rapikanNama(x.namaPerumahan ?? x.nama ?? x.idLokasi),
      developer: rapikanNama(x.pengembang ?? ""),
      kecamatan: x.kecamatan?.trim() ?? "",
      desa: rapikanNama(x.kelurahan ?? ""),
      harga: hargaDari(acuan) === Infinity ? 0 : hargaDari(acuan),
      luasBangunan: Number(acuan.luasBangunan) || 0,
      luasLahan: Number(acuan.luasTanah) || 0,
      latitude: Number.isFinite(la) ? la : 0,
      longitude: Number.isFinite(lo) ? lo : 0,
      tipeAcuan: acuan.nama?.trim() || null,
      jumlahTipe: subsidi.length,
      unit: typeof x.jumlahUnit === "number" ? x.jumlahUnit : null,
      masalah: null,
    };
    const dalam = (v: number, b: { min: number; maks: number }) => v >= b.min && v <= b.maks;
    if (!KECAMATAN_MOJOKERTO.includes(k.kecamatan)) k.masalah = `Kecamatan "${k.kecamatan || "kosong"}" tidak dikenal.`;
    else if (!dalam(k.latitude, BATAS.latitude) || !dalam(k.longitude, BATAS.longitude)) k.masalah = "Titik lokasinya di luar Kabupaten Mojokerto.";
    else if (!dalam(k.luasBangunan, BATAS.luasBangunan) || !dalam(k.luasLahan, BATAS.luasLahan)) k.masalah = "Luas tipe subsidinya tidak tercatat.";
    else if (!(k.harga > 0)) k.masalah = "Harga tipe subsidinya tidak tercatat.";
    hasil.push(k);
  }
  return hasil.sort((a, b) => a.kecamatan.localeCompare(b.kecamatan) || a.nama.localeCompare(b.nama));
}

/*
 * Jalur peramban. Penyaring SiKumbang menolak permintaan dari server Vercel (halaman "Request
 * Rejected"), tetapi menerima permintaan dari peramban admin dan mengizinkan CORS
 * (Access-Control-Allow-Origin: *) untuk GET biasa tanpa header tambahan. Jadi peramban admin
 * yang mengambil daftarnya, lalu mengirim isinya ke server untuk diolah dengan aturan yang sama.
 */

const str = (x: unknown) => (typeof x === "string" ? x : undefined);
const num = (x: unknown) => (typeof x === "number" ? x : typeof x === "string" ? Number(x) : undefined);

/** Hanya kolom yang dipakai `olah`, dengan tipe yang sudah dipastikan. Membuang sisanya. */
export function rampingkan(x: unknown): LokasiMentah | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const id = str(o.idLokasi);
  if (!id) return null;
  const wil = o.wilayah && typeof o.wilayah === "object" ? (o.wilayah as Record<string, unknown>) : {};
  const peng = o.pengembang && typeof o.pengembang === "object" ? (o.pengembang as Record<string, unknown>) : {};
  return {
    idLokasi: id,
    namaPerumahan: str(o.namaPerumahan),
    nama: str(o.nama),
    jumlahUnit: typeof o.jumlahUnit === "number" ? o.jumlahUnit : undefined,
    // Sudah dirampingkan (kiriman peramban) atau masih mentah dari SiKumbang: keduanya diterima.
    aktivasi: typeof o.aktivasi === "boolean" ? o.aktivasi : undefined,
    koordinatPerumahan: str(o.koordinatPerumahan),
    kecamatan: str(o.kecamatan) ?? str(wil.kecamatan),
    kelurahan: str(o.kelurahan) ?? str(wil.kelurahan),
    pengembang: typeof o.pengembang === "string" ? o.pengembang : str(peng.nama),
    tipeRumah: (Array.isArray(o.tipeRumah) ? o.tipeRumah : []).flatMap((t): TipeMentah[] => {
      if (!t || typeof t !== "object") return [];
      const r = t as Record<string, unknown>;
      return [{
        status: str(r.status), nama: str(r.nama), harga: num(r.harga),
        luasBangunan: num(r.luasBangunan), luasTanah: num(r.luasTanah),
        kamarTidur: typeof r.kamarTidur === "number" ? r.kamarTidur : undefined,
        fotoTampak: str(r.fotoTampak), fotoDenah: str(r.fotoDenah),
      }];
    }),
  };
}

/** Satu halaman daftar, diminta dari peramban (GET biasa tanpa header tambahan supaya lolos CORS). */
async function halamanPeramban(n: number): Promise<unknown[]> {
  const url = new URL(`${BASE}/ajax/lokasi/search`);
  url.search = new URLSearchParams({
    selectedSearch: "wilayah", skalaPerumahan: "semua", kodeWilayah: "3516", sort: "terbaru",
    searchBy: "nama-perumahan", page: String(n), limit: "18",
  }).toString();
  for (let k = 0; ; k++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000), cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      return ((await res.json()).data ?? []) as unknown[];
    } catch (e) {
      if (k >= 2) throw e;
      await new Promise((r) => setTimeout(r, 800 * (k + 1)));
    }
  }
}

/**
 * Dipanggil di peramban admin saat menyimpan perumahan berkode SiKumbang. Mengembalikan lokasinya
 * (sudah dirampingkan), atau null bila seluruh daftar sudah ditelusuri dan kodenya tidak ada.
 * Melempar galat bila SiKumbang tidak bisa dihubungi dari peramban.
 */
export async function cariMentahDariPeramban(kode: string): Promise<LokasiMentah | null> {
  for (let awal = 1; awal <= MAKS_HALAMAN_SEMUA; awal += 3) {
    const nomor = [0, 1, 2].map((i) => awal + i).filter((n) => n <= MAKS_HALAMAN_SEMUA);
    const isi = await Promise.all(nomor.map(halamanPeramban));
    for (const x of isi.flat()) {
      const r = rampingkan(x);
      if (r?.idLokasi === kode) return r;
    }
    if (isi.some((h) => h.length === 0)) return null;
  }
  return null;
}

/** Dipanggil di server: lokasi kiriman peramban diolah sama dengan ambilDataSikumbang. */
export function olahSatuMentah(mentah: unknown, kode: string): DataSikumbang {
  const r = rampingkan(mentah);
  if (!r || r.idLokasi !== kode) throw new GalatSikumbang("Data SiKumbang dari peramban tidak cocok dengan kodenya. Coba lagi.");
  return olah(r, new Date().toISOString());
}

export const pesanTidakDitemukan = (kode: string) =>
  `Kode ${kode} tidak ditemukan di SiKumbang Kabupaten Mojokerto. Periksa lagi kodenya.`;

/** Dipanggil di peramban admin: seluruh daftar Kabupaten Mojokerto, sudah dirampingkan. */
export async function ambilMentahDariPeramban(): Promise<LokasiMentah[]> {
  const semua: LokasiMentah[] = [];
  for (let awal = 1; awal <= MAKS_HALAMAN_SEMUA; awal += 3) {
    const nomor = [0, 1, 2].map((i) => awal + i).filter((n) => n <= MAKS_HALAMAN_SEMUA);
    const isi = await Promise.all(nomor.map(halamanPeramban));
    for (const x of isi.flat()) {
      const r = rampingkan(x);
      if (r) semua.push(r);
    }
    if (isi.some((h) => h.length === 0)) return semua;
  }
  return semua;
}

/** Dipanggil di server: daftar kiriman peramban diolah sama persis dengan hasil ambilSemuaSikumbang. */
export function olahMentah(mentah: unknown): Map<string, DataSikumbang> {
  if (!Array.isArray(mentah) || mentah.length === 0 || mentah.length > 18 * MAKS_HALAMAN_SEMUA) {
    throw new GalatSikumbang("Data SiKumbang dari peramban tidak lengkap. Coba lagi.");
  }
  const diambil = new Date().toISOString();
  const hasil = new Map<string, DataSikumbang>();
  for (const x of mentah) {
    const r = rampingkan(x);
    if (r) hasil.set(r.idLokasi, olah(r, diambil));
  }
  return hasil;
}
