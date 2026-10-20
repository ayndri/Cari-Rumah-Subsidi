"use client";

import { useMemo, useState } from "react";
import {
  AMBANG_CR,
  daftarPasangan,
  INTENSITAS,
  kunciPasangan,
  saranPerbaikan,
  type HasilAHP,
  type JawabanBanding,
} from "@/lib/ahp";
import type { Kriteria } from "@/lib/tipe";

const persen = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });
const tiga = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/**
 * Satu baris skala per pasangan: 4 3 2 1 2 3 4. Angka 1 di tengah berarti sama penting, makin ke
 * pinggir makin penting sisi itu. Empat tingkat ini sama dengan kuesioner: 1 sama, 2 sedikit lebih,
 * 3 lebih, 4 jauh lebih penting, yaitu nilai Saaty 1, 3, 5, 7 (Tabel L1.2 naskah). Nilai bertanda:
 * positif berarti kriteria kiri yang lebih penting.
 */
const SKALA = [
  { angka: 4, arti: "jauh", nilai: 7 },
  { angka: 3, arti: "lebih", nilai: 5 },
  { angka: 2, arti: "sedikit", nilai: 3 },
  { angka: 1, arti: "sama", nilai: 1 },
  { angka: 2, arti: "sedikit", nilai: -3 },
  { angka: 3, arti: "lebih", nilai: -5 },
  { angka: 4, arti: "jauh", nilai: -7 },
];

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
 * Satu pasangan tampil sekali waktu dan dijawab dengan sekali klik pada baris skala (lihat SKALA).
 * Setelah menjawab, pertanyaan berikutnya yang belum dijawab langsung tampil.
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
  const indeks = Math.min(pilihan ?? (belumPertama >= 0 ? belumPertama : 0), Math.max(0, pasangan.length - 1));
  const [ka, kb] = pasangan[indeks] ?? [];
  const a = ka ? cari(ka) : null;
  const b = kb ? cari(kb) : null;
  const v = a && b ? jawabanUntuk(jawaban, a.kunci, b.kunci) : undefined;

  function simpan(nilai: number) {
    if (!a || !b) return;
    onJawab(a.kunci, b.kunci, nilai);
    // Lanjut ke pasangan belum dijawab berikutnya; kalau di belakang sudah habis, yang di depan.
    const belum = (i: number) => i !== indeks && jawabanUntuk(jawaban, ...pasangan[i]) === undefined;
    const berikut = pasangan.findIndex((_, i) => i > indeks && belum(i));
    const awal = pasangan.findIndex((_, i) => belum(i));
    setPilihan(berikut >= 0 ? berikut : awal >= 0 ? awal : indeks);
  }

  const total = pasangan.length;
  const cukup = kriteria.length >= 3;
  const tidakKonsisten = cukup && terjawab === total && hasil.cr > AMBANG_CR;
  // Menunjuk pasangan saja tidak cukup: pengguna perlu tahu jawaban mana yang membuatnya searah.
  const saran = useMemo(
    () => (tidakKonsisten ? saranPerbaikan(kriteria.map((k) => k.kunci), jawaban) : null),
    [tidakKonsisten, kriteria, jawaban],
  );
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
          <p className="flex items-baseline gap-3 text-sm text-teks-redup tabular-nums">
            <span aria-live="polite">
              {terjawab} dari {total} dijawab
            </span>
            {terjawab > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm("Hapus semua jawaban perbandingan? Daftar hal yang dibandingkan tetap.")) return;
                  setPilihan(0);
                  onUlang();
                }}
                className="inline-flex min-h-11 items-center text-daun underline underline-offset-2 sm:min-h-8"
              >
                Hapus semua jawaban
              </button>
            )}
          </p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-permukaan-2" aria-hidden>
          <div className="h-full rounded-full bg-pilih transition-[width]" style={{ width: `${total ? (terjawab / total) * 100 : 0}%` }} />
        </div>

        {a && b && (
          <div className="mt-4">
            <p className="text-sm text-teks-redup">
              Pertanyaan {indeks + 1} dari {total}. Mana yang lebih penting buatmu, dan seberapa? Angka 1 di tengah berarti
              sama penting; makin ke pinggir, makin penting sisi itu.
            </p>
            <fieldset className="mt-3">
              <legend className="sr-only">
                {a.nama} dibanding {b.nama}
              </legend>
              <div className="flex items-end justify-between gap-3 text-sm font-semibold">
                <span className="max-w-[45%]">{a.nama}</span>
                <span className="max-w-[45%] text-right">{b.nama}</span>
              </div>
              <div className="mt-1.5 grid grid-cols-7 gap-1 rounded-[var(--radius-kecil)] bg-permukaan-2 p-1">
                {SKALA.map((x) => {
                  const dipilih = v === x.nilai;
                  const unggul = x.nilai === 1 ? null : x.nilai > 0 ? a : b;
                  return (
                    <button
                      key={x.nilai}
                      type="button"
                      aria-pressed={dipilih}
                      aria-label={unggul ? `${unggul.nama} ${x.arti} lebih penting` : "Sama penting"}
                      onClick={() => simpan(x.nilai)}
                      className={[
                        "flex min-h-12 flex-col items-center justify-center rounded-[var(--radius-kecil)] px-0.5 leading-none transition",
                        dipilih ? "bg-pilih text-di-atas-pilih" : "text-teks hover:bg-garis",
                      ].join(" ")}
                    >
                      <span className="text-base font-semibold tabular-nums">{x.angka}</span>
                      <span className={["mt-1 text-[10px] sm:text-[11px]", dipilih ? "" : "text-teks-redup"].join(" ")}>{x.arti}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-teks-redup" aria-hidden>
                <span>← {a.nama.toLowerCase()} lebih penting</span>
                <span>{b.nama.toLowerCase()} lebih penting →</span>
              </div>
            </fieldset>

            <div className="mt-3 flex items-center justify-between gap-2 text-sm">
              <button
                type="button"
                disabled={indeks === 0}
                onClick={() => {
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
                , di atas batas 0,1. Artinya sebagian jawabanmu tidak searah satu sama lain. Contohnya, kalau
                rumah luas lebih penting dari pasar dan pasar lebih penting dari sekolah, mestinya rumah luas juga
                lebih penting dari sekolah, bukan sebaliknya.
                {saran && (
                  <span className="mt-2 block rounded-[var(--radius-kecil)] bg-permukaan px-3 py-2 text-teks">
                    <b className="font-semibold">Saran:</b> pada pasangan{" "}
                    <b className="font-semibold">{cari(saran.a).nama.toLowerCase()}</b> dan{" "}
                    <b className="font-semibold">{cari(saran.b).nama.toLowerCase()}</b>, jawab{" "}
                    <b className="font-semibold">&ldquo;{kalimat(cari(saran.a), cari(saran.b), saran.nilai).toLowerCase()}&rdquo;</b>
                    {" "}(sekarang: {kalimat(cari(saran.a), cari(saran.b), jawabanUntuk(jawaban, saran.a, saran.b)).toLowerCase()}).
                    CR akan turun ke {tiga.format(saran.crBaru)}
                    {saran.crBaru > AMBANG_CR ? "; sesudah itu akan ada saran berikutnya." : ", jadi jawabanmu konsisten."}
                    <span className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                      <button
                        type="button"
                        onClick={() => onJawab(saran.a, saran.b, saran.nilai)}
                        className="inline-flex min-h-11 items-center font-semibold text-daun underline underline-offset-2 sm:min-h-8"
                      >
                        Pakai saran ini
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPilihan(pasangan.findIndex(([p, q]) => p === saran.a && q === saran.b));
                          document.getElementById("judul-banding")?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                        className="inline-flex min-h-11 items-center text-daun underline underline-offset-2 sm:min-h-8"
                      >
                        Lihat pasangannya
                      </button>
                    </span>
                  </span>
                )}
                {" "}Kalau memang begitu penilaianmu, boleh dibiarkan; rekomendasinya tetap dihitung dari jawabanmu.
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
