"use client";

import { useState } from "react";
import { AMBANG_CR, daftarPasangan, INTENSITAS, kunciPasangan, type HasilAHP, type JawabanBanding } from "@/lib/ahp";
import type { Kriteria } from "@/lib/tipe";

const persen = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });
const tiga = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/** Jawaban tersimpan untuk pasangan a, b, dari sudut pandang a (positif = a lebih penting). */
function jawabanUntuk(jawaban: JawabanBanding, a: string, b: string): number | undefined {
  const v = jawaban[kunciPasangan(a, b)];
  if (v !== undefined) return v;
  const balik = jawaban[kunciPasangan(b, a)];
  return balik === undefined ? undefined : balik === 1 ? 1 : -balik;
}

function kalimat(a: Kriteria, b: Kriteria, v: number | undefined) {
  if (v === undefined) return "Belum dijawab";
  if (v === 1) return "Sama penting";
  const unggul = v > 0 ? a : b;
  const label = INTENSITAS.find((x) => x.nilai === Math.abs(v))?.label.toLowerCase() ?? "";
  return `${unggul.nama} ${label}`;
}

/**
 * Langkah 2 dan 3 halaman "Bandingkan sendiri".
 *
 * Satu pasangan tampil sekali waktu. Pengguna memilih mana yang lebih penting (atau sama penting),
 * lalu seberapa lebih penting, dengan empat tingkat yang sama dengan kuesioner: sama 1, sedikit 3,
 * lebih 5, jauh lebih 7. Setelah menjawab, pertanyaan berikutnya yang belum dijawab langsung tampil.
 * Pasangan yang belum dijawab dianggap sama penting, jadi daftar rekomendasi tetap ada sejak awal.
 *
 * Bila CR di atas 0,1, pasangan yang paling bertentangan dengan jawaban lainnya ditunjukkan agar
 * ditinjau ulang. Pengguna tetap boleh memakai jawabannya, sama seperti konfirmasi ulang kuesioner.
 */
export default function BandingPasangan({
  kriteria,
  jawaban,
  hasil,
  onJawab,
  onUlang,
}: {
  /** Kriteria yang dibandingkan, dalam urutan yang sama dengan hasil.bobot. */
  kriteria: Kriteria[];
  jawaban: JawabanBanding;
  hasil: HasilAHP;
  onJawab: (a: string, b: string, nilai: number) => void;
  onUlang: () => void;
}) {
  const pasangan = daftarPasangan(kriteria.map((k) => k.kunci));
  const cari = (kunci: string) => kriteria.find((k) => k.kunci === kunci)!;
  const terjawab = pasangan.filter(([a, b]) => jawabanUntuk(jawaban, a, b) !== undefined).length;
  const belumPertama = pasangan.findIndex(([a, b]) => jawabanUntuk(jawaban, a, b) === undefined);

  const [pilihan, setPilihan] = useState<number | null>(null);
  // Arah sementara: sudah memilih kiri atau kanan, tapi belum memilih seberapa.
  const [arah, setArah] = useState<{ indeks: number; ke: "a" | "b" } | null>(null);
  const indeks = Math.min(pilihan ?? (belumPertama >= 0 ? belumPertama : 0), Math.max(0, pasangan.length - 1));
  const [ka, kb] = pasangan[indeks] ?? [];
  const a = ka ? cari(ka) : null;
  const b = kb ? cari(kb) : null;
  const v = a && b ? jawabanUntuk(jawaban, a.kunci, b.kunci) : undefined;
  const arahSekarang = arah?.indeks === indeks ? arah.ke : v === undefined || v === 1 ? null : v > 0 ? "a" : "b";

  function simpan(nilai: number) {
    if (!a || !b) return;
    onJawab(a.kunci, b.kunci, nilai);
    setArah(null);
    // Lanjut ke pasangan belum dijawab berikutnya; kalau di belakang sudah habis, yang di depan.
    const belum = (i: number) => i !== indeks && jawabanUntuk(jawaban, ...pasangan[i]) === undefined;
    const berikut = pasangan.findIndex((_, i) => i > indeks && belum(i));
    const awal = pasangan.findIndex((_, i) => belum(i));
    setPilihan(berikut >= 0 ? berikut : awal >= 0 ? awal : indeks);
  }

  const total = pasangan.length;
  const cukup = kriteria.length >= 3;
  const tidakKonsisten = cukup && terjawab === total && hasil.cr > AMBANG_CR;
  const urutBobot = kriteria.map((k, i) => ({ k, w: hasil.bobot[i] ?? 0 })).sort((x, y) => y.w - x.w);

  return (
    <div className="flex flex-col gap-3">
      <section
        aria-labelledby="judul-banding"
        className="rounded-[var(--radius-kartu)] border border-garis-kuat bg-permukaan p-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <div>
            <p className="text-xs font-semibold tracking-wide text-daun uppercase">Langkah 2</p>
            <h2 id="judul-banding" className="judul text-lg font-semibold">
              Bandingkan dua-dua
            </h2>
          </div>
          <p className="text-sm text-teks-redup tabular-nums" aria-live="polite">
            {terjawab} dari {total} dijawab
          </p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-permukaan-2" aria-hidden>
          <div className="h-full rounded-full bg-pilih transition-[width]" style={{ width: `${total ? (terjawab / total) * 100 : 0}%` }} />
        </div>

        {a && b && (
          <div className="mt-4">
            <p className="text-sm text-teks-redup">
              Pertanyaan {indeks + 1} dari {total}. Mana yang lebih penting buatmu?
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_1fr]">
              {[
                { ke: "a" as const, k: a },
                { ke: "sama" as const, k: null },
                { ke: "b" as const, k: b },
              ].map((p) => {
                const dipilih = p.ke === "sama" ? v === 1 && arahSekarang === null : arahSekarang === p.ke;
                return (
                  <button
                    key={p.ke}
                    type="button"
                    aria-pressed={dipilih}
                    onClick={() => (p.ke === "sama" ? simpan(1) : setArah({ indeks, ke: p.ke }))}
                    className={[
                      "inline-flex min-h-12 items-center justify-center rounded-[var(--radius-kecil)] border px-3 py-2 text-center text-sm transition",
                      dipilih
                        ? "border-pilih bg-pilih font-semibold text-di-atas-pilih"
                        : "border-garis-kuat bg-permukaan hover:border-pilih",
                    ].join(" ")}
                  >
                    {p.k ? p.k.nama : "Sama penting"}
                  </button>
                );
              })}
            </div>

            {arahSekarang && (
              <fieldset className="mt-3">
                <legend className="text-sm text-teks-redup">
                  Seberapa lebih penting <b className="font-semibold text-teks">{(arahSekarang === "a" ? a : b).nama.toLowerCase()}</b>?
                </legend>
                <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-[var(--radius-kecil)] bg-permukaan-2 p-1">
                  {INTENSITAS.map((x) => {
                    const nilai = arahSekarang === "a" ? x.nilai : -x.nilai;
                    const dipilih = v === nilai;
                    return (
                      <button
                        key={x.nilai}
                        type="button"
                        aria-pressed={dipilih}
                        onClick={() => simpan(nilai)}
                        className={[
                          "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-kecil)] px-1 text-[13px] leading-tight transition sm:min-h-9",
                          dipilih ? "bg-pilih font-semibold text-di-atas-pilih" : "text-teks-redup hover:bg-garis hover:text-teks",
                        ].join(" ")}
                      >
                        {x.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            <div className="mt-3 flex items-center justify-between gap-2 text-sm">
              <button
                type="button"
                disabled={indeks === 0}
                onClick={() => {
                  setArah(null);
                  setPilihan(indeks - 1);
                }}
                className="inline-flex min-h-11 items-center text-daun underline underline-offset-2 disabled:opacity-40 disabled:no-underline sm:min-h-9"
              >
                ← Sebelumnya
              </button>
              <button
                type="button"
                disabled={indeks >= total - 1}
                onClick={() => {
                  setArah(null);
                  setPilihan(indeks + 1);
                }}
                className="inline-flex min-h-11 items-center text-daun underline underline-offset-2 disabled:opacity-40 disabled:no-underline sm:min-h-9"
              >
                Berikutnya →
              </button>
            </div>
          </div>
        )}

        <details className="mt-2 border-t border-garis pt-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm text-daun sm:min-h-9">
            Semua jawabanmu ({terjawab}/{total})
          </summary>
          <ol className="mt-1 flex flex-col gap-1 text-sm">
            {pasangan.map(([x, y], i) => {
              const px = cari(x);
              const py = cari(y);
              const vx = jawabanUntuk(jawaban, x, y);
              return (
                <li key={`${x}|${y}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setArah(null);
                      setPilihan(i);
                    }}
                    className={[
                      "flex w-full flex-wrap justify-between gap-x-3 rounded-[var(--radius-kecil)] px-2 py-1.5 text-left hover:bg-permukaan-2",
                      i === indeks ? "bg-permukaan-2" : "",
                    ].join(" ")}
                  >
                    <span>
                      {px.nama} <span className="text-teks-redup">vs</span> {py.nama}
                    </span>
                    <span className={vx === undefined ? "text-amber" : "text-teks-redup"}>{kalimat(px, py, vx)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          {terjawab > 0 && (
            <button
              type="button"
              onClick={() => {
                setArah(null);
                setPilihan(0);
                onUlang();
              }}
              className="mt-2 inline-flex min-h-11 items-center text-sm text-teks-redup underline underline-offset-2 sm:min-h-9"
            >
              Hapus semua jawaban
            </button>
          )}
        </details>
      </section>

      <section aria-labelledby="judul-bobot-banding" className="rounded-[var(--radius-kartu)] border border-garis bg-permukaan p-4">
        <p className="text-xs font-semibold tracking-wide text-daun uppercase">Langkah 3</p>
        <h2 id="judul-bobot-banding" className="judul text-lg font-semibold">
          Bobot dari jawabanmu
        </h2>
        {terjawab < total && (
          <p className="mt-1 text-sm text-teks-redup">
            {total - terjawab} pertanyaan belum dijawab. Untuk sementara pasangan itu dianggap sama penting.
          </p>
        )}
        <ul className="mt-3 flex flex-col gap-2">
          {urutBobot.map(({ k, w }) => (
            <li key={k.kunci} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-sm">
              <span className="truncate">{k.nama}</span>
              <span className="font-semibold tabular-nums">{persen.format(w)}</span>
              <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-permukaan-2" aria-hidden>
                <span className="block h-full rounded-full bg-daun" style={{ width: `${w * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
        {cukup ? (
          <p
            className={[
              "mt-3 rounded-[var(--radius-kecil)] px-3 py-2 text-sm",
              tidakKonsisten ? "bg-amber-latar text-amber" : "bg-permukaan-2 text-teks-redup",
            ].join(" ")}
          >
            Rasio konsistensi (CR) <b className="font-semibold tabular-nums">{tiga.format(hasil.cr)}</b>
            {tidakKonsisten ? (
              <>
                , di atas batas 0,1. Ada jawaban yang saling bertentangan
                {hasil.palingMenyimpang && (
                  <>
                    , terutama antara <b className="font-semibold">{cari(hasil.palingMenyimpang[0]).nama.toLowerCase()}</b> dan{" "}
                    <b className="font-semibold">{cari(hasil.palingMenyimpang[1]).nama.toLowerCase()}</b>.{" "}
                    <button
                      type="button"
                      onClick={() => {
                        const [x, y] = hasil.palingMenyimpang!;
                        setArah(null);
                        setPilihan(pasangan.findIndex(([p, q]) => p === x && q === y));
                        document.getElementById("judul-banding")?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className="font-semibold underline underline-offset-2"
                    >
                      Tinjau pasangan ini
                    </button>
                  </>
                )}
                . Kalau memang begitu penilaianmu, rekomendasinya tetap bisa dipakai.
              </>
            ) : terjawab === total ? (
              ", di bawah batas 0,1. Jawabanmu konsisten."
            ) : (
              "; dinilai setelah semua pertanyaan dijawab."
            )}
          </p>
        ) : (
          <p className="mt-3 text-sm text-teks-redup">Dengan dua hal, jawabanmu pasti konsisten.</p>
        )}
      </section>
    </div>
  );
}
