"use client";

import { AGAMA } from "@/lib/data";
import type { Agama, Kriteria, KunciKriteria, NomorUrut } from "@/lib/tipe";

/**
 * Pengguna memberi nomor urut pada hal yang penting baginya: 1 paling penting, lalu 2, 3, dan
 * seterusnya. Nomor yang sama boleh dipakai lebih dari sekali, dan hal tanpa nomor tidak ikut
 * dinilai. Nomornya diterjemahkan ke bobot dengan Rank Order Centroid (`bobotDariNomor`).
 *
 * Selama belum ada satu pun yang bernomor, peringkat memakai bobot kuesioner AHP atas kelima
 * kriteria inti, jadi daftar tetap muncul walaupun pengguna belum memilih apa-apa.
 *
 * Versi tiga tingkat (tidak penting, penting, paling penting) tetap dipakai pada mode uji
 * penerimaan, lewat `PilihKepentingan`, supaya seluruh responden memakai tampilan yang sama.
 */

const NOMOR = [1, 2, 3, 4, 5];

function Baris({
  k,
  nilai,
  terkunci,
  catatan,
  onUbah,
  agama,
  onUbahAgama,
}: {
  k: Kriteria;
  nilai: number | null;
  terkunci: boolean;
  catatan?: string;
  onUbah: (kunci: KunciKriteria, nilai: number | null) => void;
  agama?: Agama | null;
  onUbahAgama?: (agama: Agama | null) => void;
}) {
  return (
    <li className="py-3">
      <p className="flex items-center gap-2 text-sm font-medium">
        <span
          aria-hidden
          className={[
            "grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums",
            nilai === null
              ? "border border-dashed border-garis-kuat text-teks-redup"
              : nilai === 1
                ? "bg-amber text-di-atas-amber"
                : "bg-pilih text-di-atas-pilih",
          ].join(" ")}
        >
          {nilai ?? "–"}
        </span>
        <span className={nilai === null ? "text-teks-redup" : ""}>{k.nama}</span>
      </p>
      {catatan && <p className="mt-0.5 pl-8 text-xs text-teks-redup">{catatan}</p>}
      {!k.inti && !catatan && <p className="mt-0.5 pl-8 text-xs text-teks-redup">{k.keterangan}</p>}
      {k.butuhAgama && onUbahAgama && (
        <label className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-8 text-xs text-teks-redup">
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
      <fieldset className="mt-1.5 grid grid-cols-6 gap-1 rounded-[var(--radius-kecil)] bg-permukaan-2 p-1">
        <legend className="sr-only">Nomor urut kepentingan {k.nama}</legend>
        {[null, ...NOMOR].map((n) => {
          const dipilih = nilai === n;
          return (
            <button
              key={n ?? "tidak"}
              type="button"
              onClick={() => onUbah(k.kunci, n)}
              aria-pressed={dipilih}
              aria-label={n === null ? `${k.nama}: tidak dipakai` : `${k.nama}: nomor ${n}`}
              title={n === null ? "Tidak dipakai" : n === 1 ? "Paling penting" : `Penting nomor ${n}`}
              disabled={terkunci}
              className={[
                "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-kecil)] text-sm tabular-nums transition disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9",
                dipilih
                  ? n === 1
                    ? "bg-amber font-semibold text-di-atas-amber"
                    : n === null
                      ? "bg-garis font-semibold text-teks"
                      : "bg-pilih font-semibold text-di-atas-pilih"
                  : "text-teks-redup hover:bg-garis hover:text-teks",
              ].join(" ")}
            >
              {n ?? "–"}
            </button>
          );
        })}
      </fieldset>
    </li>
  );
}

export default function PilihUrutan({
  semuaKriteria,
  nomor,
  onUbah,
  onSetelUlang,
  titikAcuanSiap,
  catatanTitikAcuan,
  agama,
  onUbahAgama,
}: {
  semuaKriteria: Kriteria[];
  nomor: NomorUrut;
  onUbah: (kunci: KunciKriteria, nilai: number | null) => void;
  onSetelUlang: () => void;
  titikAcuanSiap?: boolean;
  catatanTitikAcuan?: string;
  agama?: Agama | null;
  onUbahAgama?: (agama: Agama | null) => void;
}) {
  const dasar = semuaKriteria.filter((k) => k.inti);
  const tambahan = semuaKriteria.filter((k) => !k.inti && !k.butuhData);
  const adaNomor = semuaKriteria.some((k) => nomor[k.kunci] != null);
  const tambahanDipakai = tambahan.filter((k) => nomor[k.kunci] != null);

  const baris = (k: Kriteria) => (
    <Baris
      key={k.kunci}
      k={k}
      nilai={nomor[k.kunci] ?? null}
      terkunci={(Boolean(k.butuhTitikAcuan) && !titikAcuanSiap) || (Boolean(k.butuhAgama) && !agama)}
      catatan={k.butuhTitikAcuan ? catatanTitikAcuan : k.butuhAgama && !agama ? "Pilih agamamu dulu." : undefined}
      onUbah={onUbah}
      agama={agama}
      onUbahAgama={onUbahAgama}
    />
  );

  return (
    <section
      aria-labelledby="judul-kepentingan"
      className="rounded-[var(--radius-kartu)] border border-garis bg-permukaan p-4"
    >
      <h2 id="judul-kepentingan" className="judul text-lg font-semibold">
        Apa yang penting buat kamu?
      </h2>
      <p className="mt-1 text-sm text-teks-redup">
        Beri nomor <b className="text-teks">1</b> untuk yang paling penting, lalu 2, 3, dan seterusnya.
        Nomor boleh sama. Yang bertanda – tidak dinilai.
      </p>
      {adaNomor ? (
        <button
          type="button"
          onClick={onSetelUlang}
          className="mt-1 inline-flex min-h-11 items-center text-sm text-daun underline underline-offset-2 sm:min-h-9"
        >
          Hapus semua nomor
        </button>
      ) : (
        <p className="mt-2 rounded-[var(--radius-kecil)] bg-permukaan-2 px-3 py-2 text-xs leading-relaxed text-teks-redup">
          Belum ada yang kamu beri nomor, jadi daftarnya memakai penilaian calon pembeli yang mengisi
          kuesioner, atas lima hal di bawah ini.
        </p>
      )}

      <ul className="mt-2 divide-y divide-garis border-t border-garis">{dasar.map(baris)}</ul>

      {tambahan.length > 0 && (
        <details open={tambahanDipakai.length > 0} className="group border-t border-garis">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-2 text-sm font-medium text-daun">
            <span>
              Tambah hal lain
              {tambahanDipakai.length > 0 && (
                <span className="font-normal text-teks-redup"> ({tambahanDipakai.length} dipakai)</span>
              )}
            </span>
            <span aria-hidden className="text-teks-redup transition group-open:rotate-180">
              ▾
            </span>
          </summary>
          <ul className="divide-y divide-garis border-t border-garis">{tambahan.map(baris)}</ul>
        </details>
      )}
    </section>
  );
}
