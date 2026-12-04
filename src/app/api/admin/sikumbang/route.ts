import { NextResponse } from "next/server";
import { semuaBaris } from "@/lib/data";
import { bacaPerubahan, simpanSikumbang } from "@/lib/penyimpanan";
import { gabungBaris } from "@/lib/perubahan";
import { adaSesiAdmin } from "@/lib/sesi";
import {
  ambilSemuaMentah, GalatSikumbang, kandidatBaru, olahMentah, rampingkan,
  type DataSikumbang, type KandidatBaru, type LokasiMentah,
} from "@/lib/sikumbang";

/**
 * Memperbarui tipe subsidi, harga per tipe, dan jumlah unit semua perumahan dari SiKumbang
 * (permintaan dosen pembimbing, 20 November 2026).
 *
 *   POST { coba: true }   hanya menghitung apa yang akan berubah, tidak menyimpan apa pun
 *   POST {}               mengambil lagi dan menyimpan
 *   mentah: [...]         opsional, daftar yang sudah diambil peramban admin; tanpa ini server
 *                         mengambil sendiri (berhasil di lokal, ditolak SiKumbang di Vercel)
 *
 * Yang disimpan hanya kolom data SiKumbang. Lima kriteria inti (luas bangunan, luas tanah, waktu
 * ke sekolah, pasar, faskes) tidak tersentuh, jadi peringkat bawaan tetap sama dengan naskah.
 * Perumahan yang tidak ditemukan lagi di SiKumbang dibiarkan memakai data terakhirnya.
 *
 * Hasil periksa juga memuat `baru`: perumahan subsidi aktif di SiKumbang yang belum ada di sistem,
 * dipilih dengan aturan yang sama dengan 84 perumahan penelitian (lihat kandidatBaru). Menambahkannya
 * tetap lewat formulir Tambah perumahan, supaya waktu tempuhnya dihitung dan admin memeriksanya dulu.
 */
export const maxDuration = 60;

export type RingkasanSikumbang = {
  disimpan: boolean;
  diperiksa: number;
  ditemukan: number;
  berubah: { nama: string; sebelum: string; sesudah: string }[];
  tidakDitemukan: string[];
  tanpaKode: string[];
  baru: KandidatBaru[];
};

const rupiah = (h: number | null) => (h === null ? "harga ?" : `Rp${Math.round(h / 1e6)} jt`);

function ringkas(unit: number | null | undefined, tipe: DataSikumbang["tipeSubsidi"] | undefined) {
  const t = (tipe ?? []).map((x) => `${x.lb}/${x.lt} ${rupiah(x.harga)}`).join(", ");
  return `${typeof unit === "number" ? unit : "?"} unit · ${tipe?.length ?? 0} tipe${t ? ` (${t})` : ""}`;
}

export async function POST(request: Request) {
  if (!(await adaSesiAdmin())) return NextResponse.json({ pesan: "Sesi admin tidak ada." }, { status: 401 });
  let coba = false;
  let mentah: unknown;
  try {
    const isi = (await request.json()) as { coba?: unknown; mentah?: unknown };
    coba = Boolean(isi.coba);
    mentah = isi.mentah;
  } catch {
    // Badan kosong berarti simpan.
  }

  let sk: Map<string, DataSikumbang>;
  let daftar: LokasiMentah[];
  try {
    // Daftar dari peramban admin dipakai kalau ada (server Vercel ditolak penyaring SiKumbang).
    const asal: unknown = mentah === undefined ? await ambilSemuaMentah() : mentah;
    sk = olahMentah(asal); // sekaligus memeriksa bahwa asal berupa daftar yang wajar
    daftar = (asal as unknown[]).flatMap((x) => {
      const r = rampingkan(x);
      return r ? [r] : [];
    });
  } catch (e) {
    const pesan = e instanceof GalatSikumbang ? e.message : "Data SiKumbang gagal diambil.";
    return NextResponse.json({ pesan }, { status: 502 });
  }

  const pr = await bacaPerubahan();
  // Kode yang sudah dipakai, termasuk perumahan penelitian yang sedang disembunyikan.
  const kodeAda = new Set(
    [...semuaBaris().map((p) => p.kodeSikumbang), ...pr.tambahan.map((p) => p.kodeSikumbang)].filter(
      (k): k is string => Boolean(k),
    ),
  );
  const hasil: RingkasanSikumbang = {
    disimpan: false, diperiksa: 0, ditemukan: 0, berubah: [], tidakDitemukan: [], tanpaKode: [],
    baru: kandidatBaru(daftar, kodeAda),
  };
  const simpan: { id: string; data: DataSikumbang }[] = [];
  for (const p of gabungBaris(semuaBaris(), pr)) {
    hasil.diperiksa++;
    if (!p.kodeSikumbang) {
      hasil.tanpaKode.push(p.nama);
      continue;
    }
    const d = sk.get(p.kodeSikumbang);
    if (!d) {
      hasil.tidakDitemukan.push(p.nama);
      continue;
    }
    hasil.ditemukan++;
    // Foto perumahan penelitian tetap dari arsip lokal yang sudah dipilah; hanya tambahan admin
    // yang memakai foto SiKumbang, seperti saat kodenya pertama diisi.
    simpan.push({ id: p.id, data: d });
    const sebelum = ringkas(p.unitDitawarkan, p.tipeSubsidi);
    const sesudah = ringkas(d.unitDitawarkan, d.tipeSubsidi);
    if (sebelum !== sesudah) hasil.berubah.push({ nama: p.nama, sebelum, sesudah });
  }

  if (!coba && simpan.length > 0) {
    await simpanSikumbang(simpan, `${simpan.length} perumahan, ${hasil.berubah.length} berubah`);
    hasil.disimpan = true;
  }
  return NextResponse.json(hasil);
}
