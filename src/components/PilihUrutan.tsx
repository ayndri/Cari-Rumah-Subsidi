"use client";

import { AGAMA } from "@/lib/data";
import type { Agama, Kriteria, KunciKriteria, NomorUrut } from "@/lib/tipe";

/**
 * Pengguna mengetuk hal yang penting baginya sesuai urutan: yang pertama diketuk menjadi
 * nomor 1 (paling penting), berikutnya nomor 2, dan seterusnya. Tiap nomor hanya dipakai
 * sekali, jadi selalu jelas mana yang paling penting. Versi tiga tingkat tidak bisa
 * menjawab itu ketika beberapa hal sama-sama ditandai paling penting.
 *
 * Nomornya diterjemahkan ke bobot dengan Rank Order Centroid. Selama belum ada yang dipilih,
 * peringkat memakai bobot kuesioner AHP atas kelima kriteria inti, jadi daftar tetap muncul.
 *
 * Versi tiga tingkat tetap dipakai pada mode uji penerimaan (`PilihKepentingan`), supaya
 * seluruh responden memakai tampilan yang sama.
 */

export const BATAS_NOMOR = 7;

function Baris({
  k,
  nilai,
  berikutnya,
  penuh,
  terkunci,
  catatan,
  onPilih,
  onBatal,
  agama,
  onUbahAgama,
}: {
  k: Kriteria;
  nilai: number | null;
  berikutnya: number;
  penuh: boolean;
  terkunci: boolean;
  catatan?: string;
  onPilih: (kunci: KunciKriteria) => void;
  onBatal: (kunci: KunciKriteria) => void;
  agama?: Agama | null;
  onUbahAgama?: (agama: Agama | null) => void;
}) {
  const dipilih = nilai !== null;
  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={[
            "grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums",
            !dipilih
              ? "border border-dashed border-garis-kuat text-teks-redup"
              : nilai === 1
                ? "bg-amber text-di-atas-amber"
                : "bg-pilih text-di-atas-pilih",
          ].join(" ")}
        >
          {nilai ?? ""}
        </span>
        <span className="min-w-0 flex-1">
          <span className={["block text-sm font-medium", dipilih ? "" : "text-teks-redup"].join(" ")}>
            {k.nama}
          </span>
          {dipilih && (
            <span className="block text-xs text-teks-redup">
              {nilai === 1 ? "Paling penting" : `Penting nomor ${nilai}`}
            </span>
          )}
        </span>
        <button
          type="button"
          disabled={terkunci || (!dipilih && penuh)}
          onClick={() => (dipilih ? onBatal(k.kunci) : onPilih(k.kunci))}
          aria-label={dipilih ? `${k.nama}: batalkan nomor ${nilai}` : `${k.nama}: pilih sebagai nomor ${berikutnya}`}
          className={[
            "inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-kecil)] px-3 text-sm transition disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9",
            dipilih
              ? "text-daun underline underline-offset-2"
              : "border border-garis-kuat bg-permukaan font-medium hover:bg-permukaan-2",
          ].join(" ")}
        >
          {dipilih ? "Batal" : `Jadikan ${berikutnya}`}
        </button>
      </div>
      {catatan && <p className="mt-1 pl-11 text-xs text-teks-redup">{catatan}</p>}
      {!k.inti && !catatan && <p className="mt-1 pl-11 text-xs text-teks-redup">{k.keterangan}</p>}
      {k.butuhAgama && onUbahAgama && (
        <label className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-11 text-xs text-teks-redup">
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
    </li>
  );
}

export default function PilihUrutan({
  semuaKriteria,
  nomor,
  onPilih,
  onBatal,
  onSetelUlang,
  titikAcuanSiap,
  catatanTitikAcuan,
  agama,
  onUbahAgama,
}: {
  semuaKriteria: Kriteria[];
  nomor: NomorUrut;
  onPilih: (kunci: KunciKriteria) => void;
  onBatal: (kunci: KunciKriteria) => void;
  onSetelUlang: () => void;
  titikAcuanSiap?: boolean;
  catatanTitikAcuan?: string;
  agama?: Agama | null;
  onUbahAgama?: (agama: Agama | null) => void;
}) {
  const dasar = semuaKriteria.filter((k) => k.inti);
  const tambahan = semuaKriteria.filter((k) => !k.inti && !k.butuhData);
  const terpakai = semuaKriteria.filter((k) => nomor[k.kunci] != null).length;
  const berikutnya = terpakai + 1;
  const penuh = terpakai >= BATAS_NOMOR;
  const tambahanDipakai = tambahan.filter((k) => nomor[k.kunci] != null);

  const baris = (k: Kriteria) => (
    <Baris
      key={k.kunci}
      k={k}
      nilai={nomor[k.kunci] ?? null}
      berikutnya={berikutnya}
      penuh={penuh}
      terkunci={(Boolean(k.butuhTitikAcuan) && !titikAcuanSiap) || (Boolean(k.butuhAgama) && !agama)}
      catatan={k.butuhTitikAcuan ? catatanTitikAcuan : k.butuhAgama && !agama ? "Pilih agamamu dulu." : undefined}
      onPilih={onPilih}
      onBatal={onBatal}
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
        Pilih satu per satu, mulai dari yang <b className="text-teks">paling penting</b>. Yang pertama kamu
        pilih jadi nomor 1, berikutnya nomor 2, dan seterusnya. Yang tidak dipilih tidak dinilai.
      </p>
      {terpakai > 0 ? (
        <p className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-teks-redup">
          <span>{penuh ? `Sudah ${BATAS_NOMOR} hal, batasnya.` : `${terpakai} hal dipilih.`}</span>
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
          Belum ada yang kamu pilih, jadi daftarnya memakai penilaian calon pembeli yang mengisi kuesioner,
          atas lima hal di bawah ini.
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
