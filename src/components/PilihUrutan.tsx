"use client";

import type { ReactNode } from "react";
import { AGAMA } from "@/lib/data";
import { BATAS_DIPAKAI } from "@/lib/pilihan";
import type { Agama, Kriteria, KunciKriteria, TingkatPenting } from "@/lib/tipe";

/**
 * Tiap baris punya dua jawaban: seberapa penting (tidak penting, penting, paling penting) dan,
 * kalau dipakai, urutan keberapa. Urutan inilah yang menjadi bobot lewat Rank Order Centroid,
 * jadi walaupun tiga hal sama-sama paling penting, tetap jelas mana yang nomor 1.
 *
 * Yang paling penting selalu berada di atas yang penting: pilihan nomor tiap baris dibatasi pada
 * kelompoknya sendiri. Selama belum ada yang dipilih penting, peringkat memakai bobot kuesioner
 * AHP atas kelima kriteria inti.
 *
 * Kriteria tambahan tidak langsung ditampilkan. Pengguna memilihnya lebih dulu dari daftar, lalu
 * barisnya muncul dengan pilihan yang sama dan boleh langsung dijadikan nomor 1.
 *
 * Versi tiga tingkat tanpa nomor tetap dipakai pada mode uji penerimaan (`PilihKepentingan`).
 */


export const KELOMPOK: { nilai: NonNullable<Kriteria["kelompok"]>; label: string }[] = [
  { nilai: "rumah", label: "Rumah dan harga" },
  { nilai: "akses", label: "Lokasi dan akses" },
  { nilai: "lingkungan", label: "Lingkungan" },
];

const TINGKAT: { nilai: TingkatPenting; label: string }[] = [
  { nilai: "abaikan", label: "Tidak penting" },
  { nilai: "penting", label: "Penting" },
  { nilai: "paling", label: "Paling penting" },
];

function Baris({
  k,
  tingkat,
  nomor,
  rentang,
  penuh,
  terkunci,
  catatan,
  onTingkat,
  onNomor,
  onHapus,
  agama,
  onUbahAgama,
  aksi,
}: {
  aksi?: ReactNode;
  k: Kriteria;
  tingkat: TingkatPenting | undefined;
  nomor: number | null;
  rentang: [number, number];
  penuh: boolean;
  terkunci: boolean;
  catatan?: string;
  onTingkat: (kunci: KunciKriteria, t: TingkatPenting) => void;
  onNomor: (kunci: KunciKriteria, n: number) => void;
  onHapus?: (kunci: KunciKriteria) => void;
  agama?: Agama | null;
  onUbahAgama?: (agama: Agama | null) => void;
}) {
  return (
    <li className="py-3">
      <div className="flex items-center gap-2">
        <span
          aria-hidden
          className={[
            "grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums",
            nomor === null
              ? "border border-dashed border-garis-kuat text-teks-redup"
              : tingkat === "paling"
                ? "bg-amber text-di-atas-amber"
                : "bg-pilih text-di-atas-pilih",
          ].join(" ")}
        >
          {nomor ?? ""}
        </span>
        <p className={["min-w-0 flex-1 text-sm font-medium", tingkat === "abaikan" ? "text-teks-redup line-through" : ""].join(" ")}>
          {k.nama}
        </p>
        {onHapus && (
          <button
            type="button"
            onClick={() => onHapus(k.kunci)}
            aria-label={`Hapus kriteria ${k.nama}`}
            className="inline-flex min-h-11 items-center text-xs text-daun underline underline-offset-2 sm:min-h-8"
          >
            Hapus
          </button>
        )}
      </div>
      {catatan && <p className="mt-0.5 pl-9 text-xs text-teks-redup">{catatan}</p>}
      {aksi && <div className="mt-0.5 pl-9 text-xs text-teks-redup">{aksi}</div>}
      {!k.inti && !catatan && <p className="mt-0.5 pl-9 text-xs text-teks-redup">{k.keterangan}</p>}
      {k.butuhAgama && onUbahAgama && (
        <label className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-9 text-xs text-teks-redup">
          Agamamu
          <select
            value={agama ?? ""}
            onChange={(e) => onUbahAgama((e.target.value || null) as Agama | null)}
            className="min-h-11 flex-1 rounded-[var(--radius-kecil)] border border-garis bg-permukaan px-2 text-sm text-teks sm:min-h-9"
          >
            <option value="">Pilih dulu</option>
            {AGAMA.map((a) => (
              <option key={a.nilai} value={a.nilai}>
                {a.label} ({a.tempat})
              </option>
            ))}
          </select>
        </label>
      )}
      <fieldset className="mt-1.5 grid grid-cols-3 gap-1 rounded-[var(--radius-kecil)] bg-permukaan-2 p-1">
        <legend className="sr-only">Seberapa penting {k.nama}</legend>
        {TINGKAT.map((p) => {
          const dipilih = tingkat === p.nilai;
          const baru = p.nilai !== "abaikan" && nomor === null && penuh;
          return (
            <button
              key={p.nilai}
              type="button"
              onClick={() => onTingkat(k.kunci, p.nilai)}
              aria-pressed={dipilih}
              disabled={terkunci || baru}
              className={[
                "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-kecil)] px-1 text-[13px] leading-tight whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9",
                dipilih
                  ? p.nilai === "paling"
                    ? "bg-amber font-semibold text-di-atas-amber"
                    : p.nilai === "penting"
                      ? "bg-pilih font-semibold text-di-atas-pilih"
                      : "bg-garis font-semibold text-teks"
                  : "text-teks-redup hover:bg-garis hover:text-teks",
              ].join(" ")}
            >
              {p.label}
            </button>
          );
        })}
      </fieldset>
      {nomor !== null && (
        <label className="mt-1.5 flex items-center justify-end gap-2 text-xs text-teks-redup">
          Urutan ke
          <select
            value={nomor}
            onChange={(e) => onNomor(k.kunci, Number(e.target.value))}
            disabled={rentang[0] === rentang[1]}
            aria-label={`Urutan ${k.nama}`}
            className="min-h-11 rounded-[var(--radius-kecil)] border border-garis bg-permukaan px-2 text-sm font-semibold text-teks tabular-nums disabled:opacity-70 sm:min-h-8"
          >
            {Array.from({ length: rentang[1] - rentang[0] + 1 }, (_, i) => rentang[0] + i).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
    </li>
  );
}

export default function PilihUrutan({
  semuaKriteria,
  tingkat,
  urutan,
  ditambah,
  onTingkat,
  onNomor,
  onTambah,
  onHapusTambahan,
  onSetelUlang,
  titikAcuanSiap,
  catatanTitikAcuan,
  agama,
  onUbahAgama,
  tipeSiap = false,
  tanpaBeda = new Set<string>(),
  aksiBaris = {},
}: {
  /** Tipe rumah yang dicari sudah dipilih (kriteria "Ada tipe yang kamu cari"). */
  tipeSiap?: boolean;
  /** Isi tambahan di bawah nama kriteria tertentu, misalnya pilihan sekolah tertentu. */
  aksiBaris?: Partial<Record<string, ReactNode>>;
  semuaKriteria: Kriteria[];
  /** Jawaban tingkat per kriteria; kosong berarti belum dijawab. */
  tingkat: Partial<Record<string, TingkatPenting>>;
  /** Kriteria yang dipakai, berurutan dari nomor 1. Yang paling penting selalu di depan. */
  urutan: string[];
  /** Kriteria tambahan yang sudah dipilih dari daftar. */
  ditambah: string[];
  onTingkat: (kunci: KunciKriteria, t: TingkatPenting) => void;
  onNomor: (kunci: KunciKriteria, n: number) => void;
  onTambah: (kunci: KunciKriteria) => void;
  onHapusTambahan: (kunci: KunciKriteria) => void;
  onSetelUlang: () => void;
  titikAcuanSiap?: boolean;
  catatanTitikAcuan?: string;
  agama?: Agama | null;
  onUbahAgama?: (agama: Agama | null) => void;
  /** Kriteria yang nilainya sama untuk semua perumahan yang sedang dibandingkan. */
  tanpaBeda?: Set<string>;
}) {
  const dasar = semuaKriteria.filter((k) => k.inti);
  const tambahan = semuaKriteria.filter((k) => !k.inti && !k.butuhData);
  const tampilTambahan = ditambah
    .map((kunci) => tambahan.find((k) => k.kunci === kunci))
    .filter((k): k is Kriteria => Boolean(k));
  const belumDitambah = tambahan.filter((k) => !ditambah.includes(k.kunci));
  const jumlahPaling = urutan.filter((k) => tingkat[k] === "paling").length;
  const penuh = urutan.length >= BATAS_DIPAKAI;
  const adaJawaban = Object.values(tingkat).some(Boolean);

  const baris = (k: Kriteria, bisaDihapus: boolean) => {
    const posisi = urutan.indexOf(k.kunci);
    const t = tingkat[k.kunci];
    const rentang: [number, number] = t === "paling" ? [1, jumlahPaling] : [jumlahPaling + 1, urutan.length];
    return (
      <Baris
        key={k.kunci}
        k={k}
        tingkat={t}
        nomor={posisi >= 0 ? posisi + 1 : null}
        rentang={rentang}
        penuh={penuh}
        terkunci={
          (Boolean(k.butuhTitikAcuan) && !titikAcuanSiap) || (Boolean(k.butuhAgama) && !agama) || (Boolean(k.butuhTipe) && !tipeSiap)
        }
        catatan={
          k.butuhTitikAcuan
            ? catatanTitikAcuan
            : k.butuhAgama && !agama
              ? "Pilih agamamu dulu."
              : k.butuhTipe && !tipeSiap
                ? "Pilih tipenya dulu."
                : undefined
        }
        onTingkat={onTingkat}
        onNomor={onNomor}
        onHapus={bisaDihapus ? onHapusTambahan : undefined}
        agama={agama}
        onUbahAgama={onUbahAgama}
        aksi={aksiBaris[k.kunci]}
      />
    );
  };

  return (
    <section
      aria-labelledby="judul-kepentingan"
      className="rounded-[var(--radius-kartu)] border border-garis bg-permukaan p-4"
    >
      <h2 id="judul-kepentingan" className="judul text-lg font-semibold">
        Apa yang penting buat kamu?
      </h2>
      <p className="mt-1 text-sm text-teks-redup">
        Pilih seberapa penting tiap hal. Yang penting dan paling penting diberi urutan; nomor 1 yang paling
        menentukan. Urutannya bisa kamu ganti.
      </p>
      {urutan.length > 0 ? (
        <p className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-teks-redup">
          <span>{penuh ? `Sudah ${BATAS_DIPAKAI} hal, batasnya.` : `${urutan.length} hal dinilai.`}</span>
          <button
            type="button"
            onClick={onSetelUlang}
            className="inline-flex min-h-11 items-center text-sm text-daun underline underline-offset-2 sm:min-h-9"
          >
            Ulangi dari awal
          </button>
        </p>
      ) : (
        <p className="mt-2 rounded-[var(--radius-kecil)] bg-permukaan-2 px-3 py-2 text-xs leading-relaxed text-teks-redup">
          {adaJawaban
            ? "Semua kamu tandai tidak penting, jadi daftarnya memakai penilaian calon pembeli yang mengisi kuesioner, atas lima hal di bawah ini."
            : "Belum ada yang kamu pilih, jadi daftarnya memakai penilaian calon pembeli yang mengisi kuesioner, atas lima hal di bawah ini."}
        </p>
      )}

      {/* Baris yang dipakai tampil sesuai nomornya (nomor 1 paling atas); sisanya menyusul. */}
      <ul className="mt-2 divide-y divide-garis border-t border-garis">
        {[...dasar, ...tampilTambahan]
          .map((k, asal) => ({ k, asal, posisi: urutan.indexOf(k.kunci) }))
          .sort((a, b) =>
            a.posisi >= 0 && b.posisi >= 0
              ? a.posisi - b.posisi
              : a.posisi >= 0
                ? -1
                : b.posisi >= 0
                  ? 1
                  : a.asal - b.asal,
          )
          .map(({ k }) => baris(k, !k.inti))}
      </ul>

      {belumDitambah.length > 0 && (
        <label className="mt-1 block border-t border-garis pt-3 text-sm font-medium text-daun">
          Tambah kriteria lain
          <select
            value=""
            onChange={(e) => e.target.value && onTambah(e.target.value as KunciKriteria)}
            className="mt-1 min-h-11 w-full rounded-[var(--radius-kecil)] border border-garis-kuat bg-permukaan px-3 text-sm font-normal text-teks sm:min-h-10"
          >
            <option value="">Pilih kriteria… ({belumDitambah.length} lagi)</option>
            {KELOMPOK.map((g) => {
              const isi = belumDitambah.filter((k) => (k.kelompok ?? "akses") === g.nilai);
              if (isi.length === 0) return null;
              return (
                <optgroup key={g.nilai} label={g.label}>
                  {isi.map((k) => (
                    <option key={k.kunci} value={k.kunci} disabled={tanpaBeda.has(k.kunci)}>
                      {k.nama}
                      {tanpaBeda.has(k.kunci) ? " (sama semua di daftar ini)" : ""}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
          <span className="mt-1 block text-xs font-normal text-teks-redup">
            Semua diambil dari data tiap perumahan. Yang nilainya sama di semua perumahan yang sedang
            dibandingkan tidak bisa dipilih, karena tidak membedakan apa-apa.
          </span>
        </label>
      )}
    </section>
  );
}
