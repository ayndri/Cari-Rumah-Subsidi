"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import Header from "@/components/Header";
import HasilRekomendasi from "@/components/HasilRekomendasi";
import PilihKepentingan from "@/components/PilihKepentingan";
import { keMenit, KRITERIA, MODA, semuaBaris } from "@/lib/data";
import { gabungBaris, kriteriaBerlaku, PERUBAHAN_KOSONG, type Perubahan } from "@/lib/perubahan";
import { KUNCI_UJI, SEMUA_KECAMATAN, TINGKAT_AWAL } from "@/lib/pilihan";
import type { Agama, KunciKriteria, Moda, TingkatPenting } from "@/lib/tipe";
import {
  HARGA_SETARA,
  KANDIDAT,
  KRITERIA_UJI,
  PERCAYA,
  PILIHAN,
  SUS,
  kriteriaAktifUji,
  peringkatUntuk,
  type Identitas,
  type KirimanUji,
} from "@/lib/uji";

/** Leaflet membaca `window` saat dimuat, jadi peta hanya dirender di peramban. */
const PetaLeaflet = dynamic(() => import("@/components/PetaLeaflet"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center rounded-[var(--radius-kartu)] border border-garis bg-permukaan-2">
      <p className="text-sm text-teks-redup">Memuat peta…</p>
    </div>
  ),
});

/**
 * Uji penerimaan, satu responden per tab. Urutannya dikunci:
 *   pembuka -> urutkan (Bagian A) -> pakai (Bagian B) -> nilai (Bagian C) -> selesai
 *
 * Bagian A harus selesai sebelum rekomendasi tampil, supaya urutan responden tidak terpengaruh
 * sistem. Sejak 20 November 2026 (permintaan dosen pembimbing) Bagian B tampil langsung di halaman
 * ini dengan panel kepentingan, hasil, dan peta yang sama dengan halaman cari, tanpa pindah ke
 * /cari lalu kembali ke layar "Ini pengaturan terakhirmu?". Perhitungannya tidak berubah:
 * peringkatUntuk() yang sama dipakai di layar dan di server.
 */
type Tahap = "pembuka" | "urutkan" | "pakai" | "nilai" | "selesai";

type Keadaan = {
  tahap: Tahap;
  setuju: boolean;
  identitas: Identitas;
  /** kode kandidat, dari yang paling ingin dipilih */
  urutan: string[];
  alasan: string;
  mulai: number;
  moda: Moda;
  tingkat: Record<string, TingkatPenting>;
  agama: Agama | null;
  limaDilihat: string[];
  sus: (number | null)[];
  percaya: (number | null)[];
  komentar: string;
  idTersimpan: number | null;
};

const AWAL: Keadaan = {
  tahap: "pembuka",
  setuju: false,
  identitas: { nama: "", usia: "", pekerjaan: "", punyaRumah: "", rencana: "", pernahKuesioner: "" },
  urutan: [],
  alasan: "",
  mulai: 0,
  moda: "motor",
  tingkat: Object.fromEntries(KRITERIA_UJI.map((k) => [k.kunci, TINGKAT_AWAL[k.kunci] ?? "abaikan"])),
  agama: null,
  limaDilihat: [],
  sus: SUS.map(() => null),
  percaya: PERCAYA.map(() => null),
  komentar: "",
  idTersimpan: null,
};

const juta = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
const km = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

const kotak = "rounded-[var(--radius-kartu)] border border-garis bg-permukaan p-4 sm:p-5";
const tombolUtama =
  "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-kecil)] bg-hutan px-5 text-sm font-semibold text-di-atas-hutan transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";
const tombolKedua =
  "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-kecil)] border border-garis-kuat px-4 text-sm transition hover:bg-permukaan-2";

export default function UjiPenerimaan() {
  const [k, setK] = useState<Keadaan>(AWAL);
  const [siap, setSiap] = useState(false);
  const [perubahan, setPerubahan] = useState<Perubahan>(PERUBAHAN_KOSONG);
  const [mengirim, setMengirim] = useState(false);
  const [galat, setGalat] = useState("");

  useEffect(() => {
    fetch("/api/perubahan", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((isi: Perubahan | null) => isi && setPerubahan(isi))
      .catch(() => {});
  }, []);

  // Dipulihkan setelah hidrasi, misalnya sesudah responden membuka rincian perumahan lalu kembali.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- sessionStorage hanya ada di peramban */
    try {
      const s = JSON.parse(sessionStorage.getItem(KUNCI_UJI) ?? "null") as
        | (Omit<Keadaan, "tahap" | "moda" | "tingkat"> & {
            tahap: string;
            moda: Moda | null;
            tingkat: Keadaan["tingkat"] | null;
          })
        | null;
      if (s) {
        // Tahap lama (sebelum 20 Nov): "pengaturan" dan "cek" sekarang satu tahap "pakai".
        const tahap = (s.tahap === "pengaturan" || s.tahap === "cek" ? "pakai" : s.tahap) as Tahap;
        setK({ ...AWAL, ...s, tahap, moda: s.moda ?? AWAL.moda, tingkat: s.tingkat ?? AWAL.tingkat });
      }
    } catch {
      // Simpanan rusak: mulai dari awal.
    }
    setSiap(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!siap) return;
    try {
      sessionStorage.setItem(KUNCI_UJI, JSON.stringify(k));
    } catch {
      // Tanpa penyimpanan, uji tetap bisa selesai asal tab tidak ditutup.
    }
  }, [siap, k]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [k.tahap]);

  // Bilah bawah menutupi sekitar 7rem layar; isian yang digulir ke tampilan (fokus papan ketik,
  // pindah butir) diberi jarak sebesar itu supaya tidak tersembunyi di baliknya.
  useEffect(() => {
    const akar = document.documentElement;
    akar.style.scrollPaddingBottom = "8rem";
    return () => {
      akar.style.scrollPaddingBottom = "";
    };
  }, []);

  const ubah = (b: Partial<Keadaan>) => setK((lama) => ({ ...lama, ...b }));

  const baris = useMemo(() => {
    const semua = new Map(gabungBaris(semuaBaris(), perubahan).map((p) => [p.id, p]));
    return KANDIDAT.map((c) => ({ kode: c.kode, p: semua.get(c.id) }));
  }, [perubahan]);

  function mulaiBaru() {
    try {
      sessionStorage.removeItem(KUNCI_UJI);
    } catch {}
    setGalat("");
    setK(AWAL);
  }

  function keBagianB() {
    // Setiap responden mulai dari pengaturan bawaan yang sama.
    ubah({ tahap: "pakai", moda: AWAL.moda, tingkat: AWAL.tingkat, agama: null, limaDilihat: [] });
  }

  async function kirim() {
    setMengirim(true);
    setGalat("");
    const isi: KirimanUji = {
      setuju: k.setuju,
      identitas: k.identitas,
      urutan: Object.fromEntries(k.urutan.map((kode, i) => [kode, i + 1])),
      alasan: k.alasan,
      moda: k.moda,
      tingkat: k.tingkat,
      agama: k.agama,
      limaDilihat: k.limaDilihat,
      sus: k.sus as number[],
      percaya: k.percaya as number[],
      komentar: k.komentar,
      detik: (Date.now() - k.mulai) / 1000,
    };
    try {
      const r = await fetch("/api/uji", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isi),
      });
      const d = (await r.json()) as { id?: number; pesan?: string };
      if (!r.ok || !d.id) throw new Error(d.pesan ?? "Jawaban belum tersimpan.");
      ubah({ tahap: "selesai", idTersimpan: d.id });
    } catch (e) {
      setGalat((e as Error).message || "Jawaban belum tersimpan. Periksa internet lalu coba lagi.");
    } finally {
      setMengirim(false);
    }
  }

  if (!siap) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header jejak="Uji coba" tanpaMenu />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header jejak="Uji coba" tanpaMenu />
      <main
        className={[
          "mx-auto w-full flex-1 px-4 py-6 sm:px-6",
          k.tahap === "pakai" ? "max-w-[1500px]" : "max-w-4xl",
        ].join(" ")}
      >
        <Langkah tahap={k.tahap} />

        {k.tahap === "pembuka" && <Pembuka k={k} ubah={ubah} />}
        {k.tahap === "urutkan" && <Urutkan k={k} ubah={ubah} baris={baris} lanjut={keBagianB} />}
        {k.tahap === "pakai" && (
          <Pakai
            k={k}
            ubah={ubah}
            perubahan={perubahan}
            lanjut={(lima) =>
              ubah({ tahap: "nilai", limaDilihat: lima, agama: k.tingkat.ibadah === "abaikan" ? null : k.agama })
            }
          />
        )}
        {k.tahap === "nilai" && <Nilai k={k} ubah={ubah} kirim={kirim} mengirim={mengirim} galat={galat} />}
        {k.tahap === "selesai" && (
          <section className={kotak}>
            <h1 className="judul text-2xl font-semibold">Terima kasih, jawabanmu sudah tersimpan.</h1>
            <p className="mt-2 text-sm text-teks-redup">
              Nomor jawaban: {k.idTersimpan}. Kamu boleh menutup halaman ini.
            </p>
            <button type="button" onClick={mulaiBaru} className={`${tombolKedua} mt-5`}>
              Mulai untuk responden berikutnya
            </button>
          </section>
        )}

        {k.tahap !== "pembuka" && k.tahap !== "selesai" && (
          <p className="mt-8 text-xs text-teks-redup">
            Salah mulai atau ganti responden?{" "}
            <button
              type="button"
              className="underline underline-offset-2"
              onClick={() => {
                if (window.confirm("Hapus semua isian di tab ini dan mulai dari awal?")) mulaiBaru();
              }}
            >
              Mulai dari awal
            </button>
          </p>
        )}
      </main>
    </div>
  );
}

// ------------------------------------------------------------------ penanda langkah
function Langkah({ tahap }: { tahap: Tahap }) {
  const daftar: { t: Tahap[]; label: string }[] = [
    { t: ["pembuka"], label: "Data diri" },
    { t: ["urutkan"], label: "A. Urutkan" },
    { t: ["pakai"], label: "B. Pakai website" },
    { t: ["nilai"], label: "C. Penilaian" },
  ];
  const aktif = daftar.findIndex((d) => d.t.includes(tahap));
  if (tahap === "selesai") return null;
  return (
    <ol className="mb-5 flex flex-wrap gap-2 text-xs" aria-label="Langkah uji coba">
      {daftar.map((d, i) => (
        <li
          key={d.label}
          aria-current={i === aktif ? "step" : undefined}
          className={[
            "rounded-full px-3 py-1",
            i === aktif ? "bg-hutan font-semibold text-di-atas-hutan" : i < aktif ? "bg-permukaan-2 text-teks" : "text-teks-redup",
          ].join(" ")}
        >
          {d.label}
        </li>
      ))}
    </ol>
  );
}

// ------------------------------------------------------------------ pembuka dan data diri
function Pilih({
  label, nilai, pilihan, onUbah,
}: { label: string; nilai: string; pilihan: readonly string[]; onUbah: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {pilihan.map((p) => (
          <label
            key={p}
            className={[
              "inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-kecil)] border px-3 text-sm sm:min-h-9",
              nilai === p ? "border-hutan bg-hutan text-di-atas-hutan" : "border-garis-kuat hover:bg-permukaan-2",
            ].join(" ")}
          >
            <input type="radio" className="sr-only" checked={nilai === p} onChange={() => onUbah(p)} />
            {p}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Tombol lanjut yang mati harus menyebut apa yang kurang, bukan sekadar abu-abu. */
function Kurang({ judul, isi }: { judul: string; isi: string[] }) {
  if (isi.length === 0) return null;
  return (
    <p role="status" className="mt-2 rounded-[var(--radius-kecil)] border border-amber/40 bg-amber-latar px-3 py-2 text-sm">
      <b>{judul}</b> {isi.join(", ")}.
    </p>
  );
}

/**
 * Bilah yang menempel di bawah layar: kemajuan dan tombol lanjut selalu terlihat, sehingga responden
 * tidak perlu menggulir ke paling bawah untuk tahu sudah sampai mana dan bagaimana melanjutkan.
 * Di atas peta Leaflet (z-index panel peta sampai 1000).
 */
function BilahBawah({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-[1100] -mx-4 mt-6 border-t border-garis-kuat bg-permukaan/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] backdrop-blur sm:-mx-6 sm:px-6">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-2">{children}</div>
    </div>
  );
}

function Kemajuan({ isi, dari, teks }: { isi: number; dari: number; teks: React.ReactNode }) {
  return (
    <div className="min-w-0 flex-1 basis-48">
      <p className="text-sm" aria-live="polite">{teks}</p>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-permukaan-2" aria-hidden>
        <div className="h-full rounded-full bg-hutan transition-[width]" style={{ width: `${(isi / dari) * 100}%` }} />
      </div>
    </div>
  );
}

function Pembuka({ k, ubah }: { k: Keadaan; ubah: (b: Partial<Keadaan>) => void }) {
  // Daftar yang belum diisi baru muncul setelah responden mencoba lanjut, bukan sejak halaman dibuka.
  const [dicoba, setDicoba] = useState(false);
  const i = k.identitas;
  const set = (b: Partial<Identitas>) => ubah({ identitas: { ...i, ...b } });
  const kurang = [
    !i.nama.trim() && "nama",
    !i.usia && "usia",
    !i.pekerjaan.trim() && "pekerjaan",
    !i.punyaRumah && "sudah punya rumah atau belum",
    !i.rencana && "rencana membeli rumah",
    !i.pernahKuesioner && "pernah mengisi kuesioner atau belum",
    !k.setuju && "centang kotak kesediaan di bawah",
  ].filter((x): x is string => Boolean(x));
  const lengkap = kurang.length === 0;

  return (
    <section className={kotak}>
      <h1 className="judul text-2xl font-semibold">Uji coba website rekomendasi rumah subsidi</h1>
      <div className="mt-3 flex flex-col gap-2 text-sm text-teks-redup">
        <p>
          Terima kasih sudah bersedia mencoba. Waktunya sekitar 15 menit, dengan tiga bagian: (A) kamu
          mengurutkan sepuluh perumahan, (B) kamu memakai website, (C) kamu menilai website.
        </p>
        <p>
          Jawaban hanya dipakai untuk penelitian tugas akhir Dewi Nur Ayundari (Teknik Informatika, Untag
          Surabaya) dan tidak disebarkan beserta namamu. Tidak ada jawaban benar atau salah.
        </p>
      </div>

      <div className="mt-5 flex flex-col gap-4">
        <div>
          <label htmlFor="nama" className="text-sm font-medium">Nama atau inisial</label>
          <input id="nama" value={i.nama} maxLength={60} onChange={(e) => set({ nama: e.target.value })}
            className="mt-1 min-h-11 w-full rounded-[var(--radius-kecil)] border border-garis-kuat bg-permukaan px-3 text-sm" />
        </div>
        <Pilih label="Usia" nilai={i.usia} pilihan={PILIHAN.usia} onUbah={(v) => set({ usia: v })} />
        <div>
          <label htmlFor="pekerjaan" className="text-sm font-medium">Pekerjaan</label>
          <input id="pekerjaan" value={i.pekerjaan} maxLength={60} onChange={(e) => set({ pekerjaan: e.target.value })}
            className="mt-1 min-h-11 w-full rounded-[var(--radius-kecil)] border border-garis-kuat bg-permukaan px-3 text-sm" />
        </div>
        <Pilih label="Apakah kamu sudah memiliki rumah sendiri?" nilai={i.punyaRumah}
          pilihan={PILIHAN.punyaRumah} onUbah={(v) => set({ punyaRumah: v })} />
        <Pilih label="Apakah kamu sedang mencari atau berencana membeli rumah subsidi?" nilai={i.rencana}
          pilihan={PILIHAN.rencana} onUbah={(v) => set({ rencana: v })} />
        <Pilih label="Pernahkah kamu mengisi kuesioner perbandingan kriteria rumah subsidi dari peneliti ini?"
          nilai={i.pernahKuesioner} pilihan={PILIHAN.pernahKuesioner} onUbah={(v) => set({ pernahKuesioner: v })} />

        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" checked={k.setuju} onChange={(e) => ubah({ setuju: e.target.checked })}
            className="mt-0.5 size-5 accent-[var(--hutan)]" />
          <span>Saya bersedia ikut uji coba ini.</span>
        </label>
      </div>

      <button type="button" className={`${tombolUtama} mt-5`}
        onClick={() => (lengkap ? ubah({ tahap: "urutkan", mulai: Date.now() }) : setDicoba(true))}>
        Mulai Bagian A
      </button>
      {dicoba && <Kurang judul="Belum bisa lanjut. Yang belum diisi:" isi={kurang} />}
    </section>
  );
}

// ------------------------------------------------------------------ Bagian A
type Baris = { kode: string; p: ReturnType<typeof semuaBaris>[number] | undefined };
type Fasilitas = "sekolah" | "pasar" | "faskes" | "ibadah";
const FASILITAS: [Fasilitas, string][] = [
  ["sekolah", "Sekolah"],
  ["pasar", "Pasar / pertokoan"],
  ["faskes", "Fasilitas kesehatan"],
  ["ibadah", "Tempat ibadah"],
];

type Rumah = NonNullable<Baris["p"]>;

/**
 * Waktu tempuh (detik) dari perumahan ke fasilitas terdekat. Kartu tidak tahu agama responden, jadi
 * tempat ibadah memakai yang terdekat dari agama apa pun, sama dengan kartu sebelum 1 Oktober 2026.
 */
function detikKe(p: Rumah, m: Moda, f: Fasilitas): number | null {
  const w = p.waktu[m];
  const d = f === "ibadah" ? Math.min(...Object.values(w.ibadah ?? {})) : w[f];
  return typeof d === "number" && Number.isFinite(d) ? d : null;
}

/**
 * Permintaan dosen pembimbing (20 Nov 2026): fasilitas yang paling cepat dicapai di atas.
 * Patokannya sepeda motor, mobil sebagai pemecah seri; yang tidak ada datanya paling bawah.
 */
function urutFasilitasUntuk(p: Rumah) {
  return [...FASILITAS].sort(([a], [b]) => {
    const x = detikKe(p, "motor", a) ?? Infinity;
    const y = detikKe(p, "motor", b) ?? Infinity;
    if (x !== y) return x - y;
    return (detikKe(p, "mobil", a) ?? Infinity) - (detikKe(p, "mobil", b) ?? Infinity);
  });
}

const NAMA_PENDEK: Record<Fasilitas, string> = {
  sekolah: "sekolah",
  pasar: "pasar",
  faskes: "faskes",
  ibadah: "ibadah",
};

function Kartu({ b, onKetuk }: { b: Baris; onKetuk: () => void }) {
  const p = b.p;
  if (!p) {
    return (
      <div className={`${kotak} text-sm text-amber`}>
        Perumahan {b.kode} tidak ditemukan di data. Hubungi peneliti sebelum melanjutkan.
      </div>
    );
  }
  const waktu = (m: Moda, f: Fasilitas) => {
    const d = detikKe(p, m, f);
    return d === null ? "–" : `${keMenit(d)} menit`;
  };
  const urutFasilitas = urutFasilitasUntuk(p);
  const desa = p.desa.toLowerCase().replace(/\b\w/g, (h) => h.toUpperCase());
  const peta = `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`;
  return (
    <div className="flex flex-col">
    <button
      type="button"
      onClick={onKetuk}
      aria-label={`Perumahan ${b.kode}, ${p.nama}`}
      className="relative w-full rounded-[var(--radius-kartu)] rounded-b-none border border-b-0 border-garis bg-permukaan p-4 text-left transition hover:border-hutan"
    >
      <span className="absolute top-3 right-4 text-xl font-bold text-hutan">{b.kode}</span>
      <span className="block pr-10 font-semibold">{p.nama}</span>
      <span className="block pr-10 text-xs text-teks-redup">
        Desa {desa}, Kec. {p.kecamatan}
      </span>
      <span className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
        <span><span className="block text-xs text-teks-redup">Luas rumah</span><b>{p.luasBangunan} m²</b></span>
        <span><span className="block text-xs text-teks-redup">Luas tanah</span><b>{p.luasLahan} m²</b></span>
        <span>
          <span className="block text-xs text-teks-redup">Harga (disetarakan)</span>
          <b>Rp {juta.format(HARGA_SETARA / 1e6)} juta</b>
        </span>
        <span>
          <span className="block text-xs text-teks-redup">Ke pusat kabupaten</span>
          <b>{p.jarakPusatKm === null ? "–" : `${km.format(p.jarakPusatKm)} km`}</b>
        </span>
      </span>
      <span className="mt-3 grid grid-cols-[1fr_auto_auto] gap-x-4 border-t border-garis pt-2 text-xs">
        <span className="text-teks-redup">Waktu tempuh ke (tercepat di atas)</span>
        <span className="text-teks-redup">Motor</span>
        <span className="text-teks-redup">Mobil</span>
        {urutFasilitas.map(
          ([f, nama]) => (
            <span key={f} className="contents">
              <span>{nama}</span>
              <span className="tabular-nums">{waktu("motor", f)}</span>
              <span className="tabular-nums">{waktu("mobil", f)}</span>
            </span>
          ),
        )}
      </span>
      <span className="mt-3 block rounded-[var(--radius-kecil)] bg-hutan py-2 text-center text-sm font-semibold text-di-atas-hutan">
        Pilih {b.kode}
      </span>
    </button>
    <a
      href={peta}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-11 items-center justify-center rounded-b-[var(--radius-kartu)] border border-t-0 border-garis bg-permukaan-2 px-4 text-xs sm:min-h-9"
    >
      <span className="font-semibold text-hutan underline">Lihat lokasi di Google Maps ↗</span>
    </a>
    </div>
  );
}

function Urutkan({
  k, ubah, baris, lanjut,
}: { k: Keadaan; ubah: (b: Partial<Keadaan>) => void; baris: Baris[]; lanjut: () => void }) {
  const u = k.urutan;
  const ketuk = (kode: string) =>
    ubah({ urutan: u.includes(kode) ? u.filter((x) => x !== kode) : [...u, kode] });
  const geser = (i: number, arah: -1 | 1) => {
    const j = i + arah;
    if (j < 0 || j >= u.length) return;
    const baru = [...u];
    [baru[i], baru[j]] = [baru[j], baru[i]];
    ubah({ urutan: baru });
  };
  const rumah = (kode: string) => baris.find((b) => b.kode === kode)?.p;
  const semuaAda = baris.every((b) => b.p);
  const sisa = baris.filter((b) => !u.includes(b.kode));
  const selesai = sisa.length === 0;

  /**
   * Satu cara saja: kartu yang diketuk pindah ke "Urutanmu" di atas. Sesudah itu layar kembali ke
   * judul pilihan berikutnya, supaya responden membandingkan lagi dari kartu tersisa yang paling atas.
   */
  function pilih(kode: string) {
    ketuk(kode);
    window.setTimeout(
      () => document.getElementById("pilih-berikutnya")?.scrollIntoView({ behavior: "smooth", block: "start" }),
      60,
    );
  }

  return (
    <section>
      <div className={kotak}>
        <h1 className="judul text-2xl font-semibold">Bagian A. Urutkan sepuluh perumahan</h1>
        <p className="mt-2 text-sm">
          Bayangkan kamu sedang memilih rumah untuk ditinggali. Ketuk perumahan yang <b>paling ingin kamu
          tinggali</b>. Perumahan itu pindah ke daftar <b>Urutanmu</b> sebagai nomor 1. Lalu pilih lagi dari yang
          tersisa, sampai habis.
        </p>
        <p className="mt-2 text-xs text-teks-redup">
          Harga sengaja disamakan, jadi bandingkan luas dan waktu tempuhnya saja. Waktu tempuh adalah perkiraan hari
          Senin pukul 07.00 ke fasilitas terdekat.
        </p>
      </div>

      {u.length > 0 && (
        <div id="urutanmu" className={`${kotak} mt-4`}>
          <h2 className="text-sm font-semibold">Urutanmu</h2>
          <p className="text-xs text-teks-redup">Salah pilih? Pakai ↑ ↓ untuk menggeser, atau ✕ untuk mengembalikannya ke bawah.</p>
          <ol className="mt-2 flex flex-col">
            {u.map((kode, i) => {
              const p = rumah(kode);
              return (
              <li key={kode} className="grid grid-cols-[auto_1fr] items-start gap-x-2.5 gap-y-1.5 border-b border-garis py-2.5 text-sm last:border-0 sm:grid-cols-[auto_1fr_auto] sm:items-center">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-hutan text-xs font-bold text-di-atas-hutan tabular-nums">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate">
                    <b className="text-hutan">{kode}</b> {p?.nama ?? ""}
                  </span>
                  {p && (
                    <>
                      <span className="block text-xs text-teks-redup">
                        Rumah {p.luasBangunan} m², tanah {p.luasLahan} m²
                        {p.jarakPusatKm !== null && <>, {km.format(p.jarakPusatKm)} km ke pusat</>}
                      </span>
                      <span className="block text-xs text-teks-redup">
                        Naik motor ke{" "}
                        {urutFasilitasUntuk(p)
                          .map(([f]) => {
                            const d = detikKe(p, "motor", f);
                            return `${NAMA_PENDEK[f]} ${d === null ? "–" : `${keMenit(d)} mnt`}`;
                          })
                          .join(", ")}
                      </span>
                    </>
                  )}
                </span>
                <span className="col-start-2 flex gap-1.5 sm:col-start-3">
                <button type="button" aria-label={`Naikkan ${kode}`} disabled={i === 0} onClick={() => geser(i, -1)}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-kecil)] border border-garis-kuat disabled:opacity-30 sm:size-9">↑</button>
                <button type="button" aria-label={`Turunkan ${kode}`} disabled={i === u.length - 1} onClick={() => geser(i, 1)}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-kecil)] border border-garis-kuat disabled:opacity-30 sm:size-9">↓</button>
                <button type="button" aria-label={`Kembalikan ${kode}`} onClick={() => ketuk(kode)}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-kecil)] border border-garis-kuat text-teks-redup sm:size-9">✕</button>
                </span>
              </li>
              );
            })}
          </ol>
        </div>
      )}

      <div id="pilih-berikutnya" className="scroll-mt-4">
        {selesai ? (
          <div className={`${kotak} mt-4`}>
            <h2 className="text-base font-semibold">Kesepuluh perumahan sudah berurutan.</h2>
            <p className="mt-1 text-sm text-teks-redup">
              Periksa sekali lagi daftar Urutanmu di atas. Setelah lanjut ke Bagian B, urutannya tidak bisa diubah.
            </p>
            <label htmlFor="alasan" className="mt-4 block text-sm font-medium">
              Apa yang paling menentukan urutanmu tadi? <span className="font-normal text-teks-redup">(tidak wajib)</span>
            </label>
            <textarea id="alasan" rows={2} maxLength={1000} value={k.alasan} onChange={(e) => ubah({ alasan: e.target.value })}
              className="mt-1 w-full rounded-[var(--radius-kecil)] border border-garis-kuat bg-permukaan px-3 py-2 text-sm" />
          </div>
        ) : (
          <>
            <h2 className="mt-6 text-base font-semibold">
              {u.length === 0
                ? "Mana yang paling ingin kamu tinggali?"
                : `Pilih nomor ${u.length + 1}: mana yang paling kamu inginkan dari ${sisa.length} yang tersisa?`}
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {sisa.map((b) => (
                <Kartu key={b.kode} b={b} onKetuk={() => pilih(b.kode)} />
              ))}
            </div>
          </>
        )}
      </div>

      <BilahBawah>
        <Kemajuan
          isi={u.length}
          dari={baris.length}
          teks={
            selesai ? (
              <><b>Sepuluh perumahan sudah berurutan.</b></>
            ) : (
              <><b>{u.length} dari {baris.length}</b> sudah diurutkan.</>
            )
          }
        />
        <button type="button" disabled={!selesai || !semuaAda} onClick={lanjut} className={tombolUtama}>
          Urutan sudah pas, lanjut ke Bagian B
        </button>
      </BilahBawah>
    </section>
  );
}

// ------------------------------------------------------------------ Bagian B: memakai website
const BATAS_KRITERIA = 7;

function Pakai({
  k, ubah, perubahan, lanjut,
}: {
  k: Keadaan;
  ubah: (b: Partial<Keadaan>) => void;
  perubahan: Perubahan;
  lanjut: (lima: string[]) => void;
}) {
  const [idTerpilih, setIdTerpilih] = useState<string | null>(null);
  // Tempat kerja dan kriteria di luar uji tidak ditawarkan: kartu Bagian A tidak memuatnya.
  const kriteria = useMemo(
    () => kriteriaBerlaku(KRITERIA, perubahan).filter((x) => !x.butuhTitikAcuan && !x.bukanUji),
    [perubahan],
  );
  const aktif = useMemo(() => kriteriaAktifUji(k.tingkat, perubahan, k.agama), [k.tingkat, perubahan, k.agama]);
  const peringkat = useMemo(
    () => peringkatUntuk(k.moda, k.tingkat, perubahan, k.agama),
    [k.moda, k.tingkat, perubahan, k.agama],
  );
  const paling = aktif.filter((x) => k.tingkat[x.kunci] === "paling");
  const namaModa = MODA.find((m) => m.nilai === k.moda)?.label ?? k.moda;
  const adaPerubahan = KRITERIA_UJI.some((x) => k.tingkat[x.kunci] !== AWAL.tingkat[x.kunci]);

  // Aturan sama dengan halaman cari: 2 sampai 7 hal yang dinilai.
  function ubahTingkat(kunci: KunciKriteria, nilai: TingkatPenting) {
    const sekarang = k.tingkat[kunci] ?? "abaikan";
    if (sekarang === nilai) return;
    const jumlah = Object.values(k.tingkat).filter((t) => t !== "abaikan").length;
    if (sekarang === "abaikan" && jumlah >= BATAS_KRITERIA) return;
    if (nilai === "abaikan" && jumlah <= 2) return;
    ubah({ tingkat: { ...k.tingkat, [kunci]: nilai } });
  }

  return (
    <section>
      <div className={kotak}>
        <h1 className="judul text-2xl font-semibold">Bagian B. Coba websitenya</h1>
        <ol className="mt-2 flex flex-col gap-1 text-sm text-teks-redup">
          <li><b className="text-teks">1.</b> Pilih kendaraan yang sehari-hari kamu pakai.</li>
          <li>
            <b className="text-teks">2.</b> Di kotak <b className="text-teks">Apa yang penting buat kamu?</b>, atur seberapa
            penting tiap hal. Rekomendasinya langsung berubah.
          </li>
          <li>
            <b className="text-teks">3.</b> Kalau rekomendasinya sudah cocok, tekan{" "}
            <b className="text-teks">Selesai, lanjut ke Bagian C</b> di bawah layar.
          </li>
        </ol>
      </div>

      <fieldset className="mt-4 max-w-sm">
        <legend className="text-sm font-medium">Sehari-hari pergi naik</legend>
        <div className="mt-1 flex gap-1 rounded-[var(--radius-kecil)] bg-permukaan-2 p-1">
          {MODA.map((m) => (
            <button
              key={m.nilai}
              type="button"
              onClick={() => ubah({ moda: m.nilai })}
              aria-pressed={k.moda === m.nilai}
              title={m.keterangan}
              className={[
                "inline-flex min-h-11 flex-1 items-center justify-center rounded-[var(--radius-kecil)] px-3 text-sm whitespace-nowrap transition sm:min-h-9",
                k.moda === m.nilai
                  ? "bg-pilih font-semibold text-di-atas-pilih"
                  : "text-teks-redup hover:bg-garis hover:text-teks",
              ].join(" ")}
            >
              {m.label}
            </button>
          ))}
        </div>
      </fieldset>

      <a
        href="#judul-hasil"
        className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-daun underline underline-offset-4 lg:hidden"
      >
        Lihat hasilnya
      </a>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-4 lg:row-span-2 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:[scrollbar-width:thin] xl:row-span-1">
          <PilihKepentingan
            semuaKriteria={kriteria}
            tingkat={k.tingkat}
            adaPerubahan={adaPerubahan}
            onUbah={ubahTingkat}
            onSetelUlang={() => ubah({ tingkat: AWAL.tingkat })}
            agama={k.agama}
            onUbahAgama={(a: Agama | null) =>
              // Tanpa agama kriteria ini tidak bisa dihitung, jadi dimatikan sekalian.
              ubah(a ? { agama: a } : { agama: null, tingkat: { ...k.tingkat, ibadah: "abaikan" } })
            }
          />
        </aside>

        <section
          aria-labelledby="judul-hasil"
          className="flex flex-col gap-3 lg:col-start-2 lg:row-start-2 xl:row-start-1"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 id="judul-hasil" className="judul scroll-mt-4 text-lg font-semibold">
              Rumah yang cocok
            </h2>
            <p className="text-sm text-teks-redup">Lima teratas dari {peringkat.length} perumahan</p>
          </div>
          <p className="-mt-2 text-sm text-teks-redup">
            {paling.length > 0 ? (
              <>
                Paling penting buatmu:{" "}
                <span className="font-medium text-teks">{paling.map((x) => x.nama.toLowerCase()).join(", ")}</span>
              </>
            ) : (
              "Mengikuti penilaian calon pembeli yang mengisi kuesioner"
            )}
            {" · "}
            {aktif.length} hal dinilai · {namaModa}
          </p>
          <HasilRekomendasi
            status="siap"
            peringkat={peringkat}
            kriteriaAktif={aktif}
            idTerpilih={idTerpilih}
            kecamatan={SEMUA_KECAMATAN}
            onPilih={setIdTerpilih}
            onSetelUlangKecamatan={() => {}}
            onCobaLagi={() => {}}
            agama={k.agama}
          />
        </section>

        <section
          aria-label="Peta sebaran perumahan"
          className="h-[55vh] min-h-[320px] lg:col-start-2 lg:row-start-1 lg:h-[380px] xl:sticky xl:top-4 xl:col-start-3 xl:h-[calc(100vh-2rem)]"
        >
          <PetaLeaflet peringkat={peringkat} idTerpilih={idTerpilih} onPilih={setIdTerpilih} tempatKerja={null} />
        </section>
      </div>

      <BilahBawah>
        <p className="min-w-0 flex-1 basis-48 text-sm">
          <b>{aktif.length} hal dinilai · {namaModa}.</b>{" "}
          <span className="text-teks-redup">Pengaturan saat kamu menekan tombol ini yang dicatat.</span>
        </p>
        <button
          type="button"
          className={tombolUtama}
          onClick={() => lanjut(peringkat.slice(0, 5).map((b) => b.perumahan.nama))}
        >
          Selesai, lanjut ke Bagian C
        </button>
      </BilahBawah>
    </section>
  );
}

// ------------------------------------------------------------------ Bagian C
function Skala({
  id, nomor, teks, nilai, onUbah,
}: { id: string; nomor: string; teks: string; nilai: number | null; onUbah: (v: number) => void }) {
  return (
    <fieldset id={id} className="scroll-mt-24 border-b border-garis py-3 last:border-0">
      <legend className="text-sm">
        <span className="font-semibold">{nomor}.</span> {teks}
      </legend>
      <div className="mt-2 grid grid-cols-5 gap-1.5 sm:max-w-sm">
        {[1, 2, 3, 4, 5].map((v) => (
          <label key={v}
            className={[
              "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-kecil)] border text-sm font-medium",
              nilai === v ? "border-hutan bg-hutan text-di-atas-hutan" : "border-garis-kuat hover:bg-permukaan-2",
            ].join(" ")}>
            <input type="radio" className="sr-only" checked={nilai === v} onChange={() => onUbah(v)} aria-label={`${nomor}: ${v}`} />
            {v}
          </label>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-teks-redup sm:max-w-sm">
        <span>Sangat tidak setuju</span>
        <span>Sangat setuju</span>
      </div>
    </fieldset>
  );
}

function Nilai({
  k, ubah, kirim, mengirim, galat,
}: { k: Keadaan; ubah: (b: Partial<Keadaan>) => void; kirim: () => void; mengirim: boolean; galat: string }) {
  const [dicoba, setDicoba] = useState(false);
  const jumlah = SUS.length + PERCAYA.length;
  const terjawab = [...k.sus, ...k.percaya].filter((x) => x !== null).length;
  const lengkap = terjawab === jumlah;
  const kurang = [
    ...k.sus.flatMap((x, i) => (x === null ? [`${i + 1}`] : [])),
    ...k.percaya.flatMap((x, i) => (x === null ? [`R${i + 1}`] : [])),
  ];

  /**
   * Sesudah satu butir dijawab, layar bergeser ke butir berikutnya yang belum dijawab, supaya
   * responden di HP tidak perlu mencari sendiri di antara 13 butir yang mirip.
   */
  function jawab(jenis: "sus" | "percaya", i: number, v: number) {
    const sus = jenis === "sus" ? k.sus.map((x, j) => (j === i ? v : x)) : k.sus;
    const percaya = jenis === "percaya" ? k.percaya.map((x, j) => (j === i ? v : x)) : k.percaya;
    ubah({ sus, percaya });
    const sebelumnya = jenis === "sus" ? k.sus[i] : k.percaya[i];
    if (sebelumnya !== null) return; // mengganti jawaban: jangan pindahkan layar
    const urut = [...sus.map((x, j) => ({ x, id: `butir-s${j}` })), ...percaya.map((x, j) => ({ x, id: `butir-r${j}` }))];
    const sekarang = urut.findIndex((b) => b.id === (jenis === "sus" ? `butir-s${i}` : `butir-r${i}`));
    const lanjut = [...urut.slice(sekarang + 1), ...urut.slice(0, sekarang)].find((b) => b.x === null);
    const tujuan = lanjut ? document.getElementById(lanjut.id) : document.getElementById("komentar");
    window.setTimeout(() => tujuan?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
  }

  return (
    <section>
      <div className={kotak}>
        <h1 className="judul text-2xl font-semibold">Bagian C. Penilaian website</h1>
        <p className="mt-2 text-sm text-teks-redup">
          Pilih 1 (sangat tidak setuju) sampai 5 (sangat setuju), menurut pengalamanmu barusan. Sebagian pernyataan
          sengaja berbunyi negatif, jadi baca pelan-pelan. Setelah menjawab, layar pindah sendiri ke pernyataan
          berikutnya.
        </p>

        <div className="mt-3">
          {SUS.map((t, i) => (
            <Skala key={t} id={`butir-s${i}`} nomor={`${i + 1}`} teks={t} nilai={k.sus[i]}
              onUbah={(v) => jawab("sus", i, v)} />
          ))}
        </div>
        <h2 className="mt-5 text-sm font-semibold">Tentang rekomendasinya</h2>
        <div>
          {PERCAYA.map((t, i) => (
            <Skala key={t} id={`butir-r${i}`} nomor={`R${i + 1}`} teks={t} nilai={k.percaya[i]}
              onUbah={(v) => jawab("percaya", i, v)} />
          ))}
        </div>

        <label htmlFor="komentar" className="mt-4 block scroll-mt-24 text-sm font-medium">
          Apa yang paling membantu atau paling membingungkan dari website ini?{" "}
          <span className="font-normal text-teks-redup">(tidak wajib)</span>
        </label>
        <textarea id="komentar" rows={3} maxLength={2000} value={k.komentar} onChange={(e) => ubah({ komentar: e.target.value })}
          className="mt-1 w-full scroll-mt-24 rounded-[var(--radius-kecil)] border border-garis-kuat bg-permukaan px-3 py-2 text-sm" />
      </div>

      <BilahBawah>
        <div className="min-w-0 flex-1 basis-48">
          <Kemajuan isi={terjawab} dari={jumlah} teks={<><b>{terjawab} dari {jumlah}</b> pernyataan terjawab.</>} />
          {dicoba && !lengkap && (
            <p role="status" className="mt-1 text-xs text-amber">Belum dijawab, nomor: {kurang.join(", ")}.</p>
          )}
          {galat && <p role="alert" className="mt-1 text-xs text-amber">{galat}</p>}
        </div>
        <button
          type="button"
          disabled={mengirim}
          onClick={() => {
            if (lengkap) return kirim();
            setDicoba(true);
            const id = k.sus.findIndex((x) => x === null);
            const tujuan = id >= 0 ? `butir-s${id}` : `butir-r${k.percaya.findIndex((x) => x === null)}`;
            document.getElementById(tujuan)?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
          className={tombolUtama}
        >
          {mengirim ? "Mengirim…" : "Kirim jawaban"}
        </button>
      </BilahBawah>
    </section>
  );
}
