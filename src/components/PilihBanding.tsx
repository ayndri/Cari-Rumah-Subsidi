"use client";

import type { ReactNode } from "react";
import { AGAMA } from "@/lib/data";
import { BATAS_DIPAKAI } from "@/lib/pilihan";
import type { Agama, Kriteria, KunciKriteria } from "@/lib/tipe";
import { KELOMPOK } from "./PilihUrutan";

/**
 * Langkah 1 halaman "Bandingkan sendiri": menyusun daftar hal yang dibandingkan berpasangan.
 *
 * Semua kriteria diperlakukan sama. Lima hal dasar hanya isi awal daftar; masing-masing bisa
 * dihapus, dan apa pun yang belum ada di daftar (termasuk hal dasar yang sudah dihapus) bisa
 * ditambah lagi dari satu menu. Seberapa penting tiap hal dijawab di langkah 2.
 *
 * Paling sedikit dua dan paling banyak tujuh hal, karena jumlah pertanyaan n(n-1)/2 naik cepat:
 * tujuh hal sudah 21 pertanyaan. Hal yang syaratnya belum terpenuhi (lokasi tempat kerja, agama)
 * tetap di daftar tetapi belum ikut dibandingkan.
 */
export default function PilihBanding({
  semuaKriteria,
  dipakai,
  siap,
  onTambah,
  onHapus,
  onSetelUlang,
  adaPerubahan = false,
  catatanTitikAcuan,
  agama,
  onUbahAgama,
  tanpaBeda = new Set<string>(),
  aksiBaris = {},
}: {
  semuaKriteria: Kriteria[];
  /** Kriteria di daftar, dalam urutan daftar KRITERIA. */
  dipakai: string[];
  /** Kriteria di daftar yang datanya siap dan ikut dibandingkan. */
  siap: Set<string>;
  onTambah: (kunci: KunciKriteria) => void;
  onHapus: (kunci: KunciKriteria) => void;
  /** Kembali ke lima hal dasar tanpa jawaban. */
  onSetelUlang: () => void;
  /** Daftar atau jawaban sudah berbeda dari keadaan awal. */
  adaPerubahan?: boolean;
  catatanTitikAcuan?: string;
  agama?: Agama | null;
  onUbahAgama?: (agama: Agama | null) => void;
  tanpaBeda?: Set<string>;
  aksiBaris?: Partial<Record<string, ReactNode>>;
}) {
  const daftar = semuaKriteria.filter((k) => dipakai.includes(k.kunci));
  const belum = semuaKriteria.filter((k) => !dipakai.includes(k.kunci) && !k.butuhData);
  const n = daftar.filter((k) => siap.has(k.kunci)).length;
  const penuh = dipakai.length >= BATAS_DIPAKAI;
  const minimal = dipakai.length <= 2;

  return (
    <section
      aria-labelledby="judul-pilih-banding"
      className="rounded-[var(--radius-kartu)] border border-garis bg-permukaan p-4"
    >
      <div className="rounded-[var(--radius-kecil)] bg-permukaan-2 px-3 py-2.5 text-sm">
        <p className="font-semibold">Cara memakai halaman ini</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-teks-redup">
          <li>
            Susun daftar hal yang penting buatmu di bawah. Lima hal dasar hanya titik awal: <b className="font-medium text-teks">hapus</b>{" "}
            yang tidak kamu pedulikan, <b className="font-medium text-teks">tambah</b> yang lain dari menu paling bawah.
          </li>
          <li>Jawab pertanyaan di kotak Langkah 2: dari tiap pasangan, mana yang lebih penting dan seberapa.</li>
          <li>Bobot dan rumah yang paling cocok berubah setiap kali kamu menjawab.</li>
        </ol>
      </div>

      <p className="mt-4 text-xs font-semibold tracking-wide text-daun uppercase">Langkah 1</p>
      <h2 id="judul-pilih-banding" className="judul text-lg font-semibold">
        Hal yang kamu bandingkan
      </h2>
      <p className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-teks-redup">
        <span aria-live="polite">
          <b className="font-semibold text-teks">{n} hal</b> = {(n * (n - 1)) / 2} pertanyaan. Paling sedikit 2, paling
          banyak {BATAS_DIPAKAI}.
        </span>
        {adaPerubahan && (
          <button
            type="button"
            onClick={onSetelUlang}
            className="inline-flex min-h-11 items-center text-sm text-daun underline underline-offset-2 sm:min-h-9"
          >
            Ulangi dari awal
          </button>
        )}
      </p>

      <ul className="mt-2 divide-y divide-garis border-y border-garis">
        {daftar.map((k) => {
          const catatan = k.butuhTitikAcuan && !siap.has(k.kunci)
            ? catatanTitikAcuan
            : k.butuhAgama && !agama
              ? "Pilih agamamu dulu."
              : k.butuhTipe && !siap.has(k.kunci)
                ? "Pilih tipenya dulu."
                : undefined;
          return (
            <li key={k.kunci} className="py-2.5">
              <div className="flex items-center gap-2">
                <span aria-hidden className={["size-2 shrink-0 rounded-full", siap.has(k.kunci) ? "bg-pilih" : "border border-garis-kuat"].join(" ")} />
                <p className="min-w-0 flex-1 text-sm font-medium">{k.nama}</p>
                <button
                  type="button"
                  onClick={() => onHapus(k.kunci)}
                  disabled={minimal}
                  title={minimal ? "Paling sedikit dua hal yang dibandingkan." : undefined}
                  aria-label={`Hapus ${k.nama}`}
                  className="inline-flex min-h-11 items-center rounded-[var(--radius-kecil)] px-2 text-xs text-daun underline underline-offset-2 hover:bg-permukaan-2 disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline sm:min-h-8"
                >
                  Hapus
                </button>
              </div>
              <div className="pl-4">
                {catatan && <p className="mt-0.5 text-xs text-amber">{catatan} Belum ikut dibandingkan.</p>}
                {aksiBaris[k.kunci] && <div className="mt-0.5 text-xs text-teks-redup">{aksiBaris[k.kunci]}</div>}
                {!k.inti && !catatan && <p className="mt-0.5 text-xs text-teks-redup">{k.keterangan}</p>}
                {k.butuhAgama && onUbahAgama && (
                  <label className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-teks-redup">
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
              </div>
            </li>
          );
        })}
      </ul>

      <label className="mt-3 block text-sm font-medium text-daun">
        Tambah hal lain
        <select
          value=""
          disabled={penuh}
          onChange={(e) => e.target.value && onTambah(e.target.value as KunciKriteria)}
          className="mt-1 min-h-11 w-full rounded-[var(--radius-kecil)] border border-garis-kuat bg-permukaan px-3 text-sm font-normal text-teks disabled:opacity-60 sm:min-h-10"
        >
          <option value="">{penuh ? `Sudah ${BATAS_DIPAKAI} hal, hapus satu dulu` : `Pilih… (${belum.length} lagi)`}</option>
          {[{ nilai: "dasar", label: "Hal dasar" }, ...KELOMPOK].map((g) => {
            const isi = belum.filter((k) => (k.inti ? "dasar" : (k.kelompok ?? "akses")) === g.nilai);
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
          Menambah satu hal menambah pertanyaan sebanyak hal yang sudah ada. Jawaban yang sudah kamu isi tidak hilang,
          juga kalau hal yang dihapus kamu tambah lagi.
        </span>
      </label>
    </section>
  );
}
