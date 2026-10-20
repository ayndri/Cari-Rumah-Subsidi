"use client";

import type { ReactNode } from "react";
import { AGAMA } from "@/lib/data";
import { BATAS_DIPAKAI } from "@/lib/pilihan";
import type { Agama, Kriteria, KunciKriteria } from "@/lib/tipe";
import { KELOMPOK } from "./PilihUrutan";

/**
 * Langkah 1 halaman "Bandingkan sendiri": memilih kriteria yang akan dibandingkan berpasangan.
 *
 * Daftarnya sama dengan halaman cari (lima kriteria dasar, lalu kriteria tambahan dari daftar),
 * tetapi tiap baris hanya dipakai atau tidak; seberapa pentingnya dijawab lewat perbandingan
 * berpasangan di langkah 2. Paling sedikit dua dan paling banyak tujuh kriteria, karena jumlah
 * pertanyaan n(n-1)/2 naik cepat: tujuh kriteria sudah 21 pertanyaan.
 */
export default function PilihBanding({
  semuaKriteria,
  dipakai,
  ditambah,
  onPakai,
  onTambah,
  onHapusTambahan,
  titikAcuanSiap,
  catatanTitikAcuan,
  agama,
  onUbahAgama,
  tanpaBeda = new Set<string>(),
  aksiBaris = {},
}: {
  semuaKriteria: Kriteria[];
  dipakai: string[];
  ditambah: string[];
  onPakai: (kunci: KunciKriteria, pakai: boolean) => void;
  onTambah: (kunci: KunciKriteria) => void;
  onHapusTambahan: (kunci: KunciKriteria) => void;
  titikAcuanSiap?: boolean;
  catatanTitikAcuan?: string;
  agama?: Agama | null;
  onUbahAgama?: (agama: Agama | null) => void;
  tanpaBeda?: Set<string>;
  aksiBaris?: Partial<Record<string, ReactNode>>;
}) {
  const dasar = semuaKriteria.filter((k) => k.inti);
  const tambahan = semuaKriteria.filter((k) => !k.inti && !k.butuhData);
  const tampilTambahan = ditambah
    .map((kunci) => tambahan.find((k) => k.kunci === kunci))
    .filter((k): k is Kriteria => Boolean(k));
  const belumDitambah = tambahan.filter((k) => !ditambah.includes(k.kunci));
  const n = dipakai.length;
  const penuh = n >= BATAS_DIPAKAI;

  return (
    <section
      aria-labelledby="judul-pilih-banding"
      className="rounded-[var(--radius-kartu)] border border-garis bg-permukaan p-4"
    >
      <p className="text-xs font-semibold tracking-wide text-daun uppercase">Langkah 1</p>
      <h2 id="judul-pilih-banding" className="judul text-lg font-semibold">
        Pilih hal yang mau kamu bandingkan
      </h2>
      <p className="mt-1 text-sm text-teks-redup">
        Paling sedikit dua, paling banyak {BATAS_DIPAKAI}. Seberapa penting tiap hal kamu jawab di langkah 2,
        dengan membandingkannya dua-dua.
      </p>
      <p className="mt-2 rounded-[var(--radius-kecil)] bg-permukaan-2 px-3 py-2 text-xs text-teks-redup">
        <b className="font-semibold text-teks">{n} hal dipakai</b> = {(n * (n - 1)) / 2} pertanyaan
        perbandingan{penuh ? `. Sudah ${BATAS_DIPAKAI}, batasnya.` : "."}
      </p>

      <ul className="mt-2 divide-y divide-garis border-t border-garis">
        {[...dasar, ...tampilTambahan].map((k) => {
          const pakai = dipakai.includes(k.kunci);
          const terkunci = (Boolean(k.butuhTitikAcuan) && !titikAcuanSiap) || (Boolean(k.butuhAgama) && !agama);
          const catatan = k.butuhTitikAcuan ? catatanTitikAcuan : k.butuhAgama && !agama ? "Pilih agamamu dulu." : undefined;
          return (
            <li key={k.kunci} className="py-3">
              <div className="flex items-center gap-2">
                <p className={["min-w-0 flex-1 text-sm font-medium", pakai ? "" : "text-teks-redup"].join(" ")}>
                  {k.nama}
                </p>
                {!k.inti && (
                  <button
                    type="button"
                    onClick={() => onHapusTambahan(k.kunci)}
                    aria-label={`Hapus kriteria ${k.nama}`}
                    className="inline-flex min-h-11 items-center text-xs text-daun underline underline-offset-2 sm:min-h-8"
                  >
                    Hapus
                  </button>
                )}
              </div>
              {catatan && <p className="mt-0.5 text-xs text-teks-redup">{catatan}</p>}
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
              <fieldset className="mt-1.5 grid grid-cols-2 gap-1 rounded-[var(--radius-kecil)] bg-permukaan-2 p-1">
                <legend className="sr-only">Pakai {k.nama}?</legend>
                {[
                  { nilai: false, label: "Tidak dipakai" },
                  { nilai: true, label: "Dipakai" },
                ].map((p) => {
                  const dipilih = pakai === p.nilai;
                  const tolak = p.nilai ? !pakai && (penuh || terkunci) : pakai && n <= 2;
                  return (
                    <button
                      key={String(p.nilai)}
                      type="button"
                      onClick={() => onPakai(k.kunci, p.nilai)}
                      aria-pressed={dipilih}
                      disabled={tolak}
                      title={tolak && p.nilai === false ? "Paling sedikit dua hal yang dibandingkan." : undefined}
                      className={[
                        "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-kecil)] px-1 text-[13px] whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9",
                        dipilih
                          ? p.nilai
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
            </li>
          );
        })}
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
            Tiap hal yang ditambah menambah pertanyaan sebanyak hal yang sudah dipakai. Jawaban yang sudah
            kamu isi tidak hilang.
          </span>
        </label>
      )}
    </section>
  );
}
