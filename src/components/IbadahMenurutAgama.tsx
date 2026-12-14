"use client";

import { useEffect, useState } from "react";
import { KUNCI_SIMPAN } from "@/lib/pilihan";
import type { Agama } from "@/lib/tipe";

export type BarisIbadah = { agama: Agama; label: string; tujuan: string; menit: number };

/** Agama yang dipilih pengunjung di halaman cari, disimpan bersama pilihan lainnya. */
function bacaAgama(): Agama | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(KUNCI_SIMPAN) ?? "null") as { agama?: string } | null;
    return (s?.agama as Agama) ?? null;
  } catch {
    return null;
  }
}

function simpanAgama(a: Agama | null) {
  try {
    const s = JSON.parse(sessionStorage.getItem(KUNCI_SIMPAN) ?? "null") ?? {};
    sessionStorage.setItem(KUNCI_SIMPAN, JSON.stringify({ ...s, agama: a }));
  } catch {
    /* sessionStorage tidak tersedia: pilihan hanya berlaku di halaman ini */
  }
}

/**
 * Tempat ibadah terdekat sesuai agama pengunjung (revisi sidang 4 Desember 2026). Agama diambil
 * dari pilihan di halaman cari; kalau belum dipilih, pengunjung bisa memilihnya di sini. Agama
 * lain tetap bisa dibuka, tapi tidak ditampilkan lebih dulu.
 */
export default function IbadahMenurutAgama({ baris }: { baris: BarisIbadah[] }) {
  const [agama, setAgama] = useState<Agama | null>(null);
  const [semua, setSemua] = useState(false);

  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage hanya bisa dibaca setelah hidrasi */
    setAgama(bacaAgama());
  }, []);

  const milikku = baris.find((b) => b.agama === agama);
  const tampil = agama && milikku && !semua ? [milikku] : baris;

  return (
    <>
      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {agama && milikku && !semua ? `Tempat ibadah terdekat (${milikku.label})` : "Tempat ibadah terdekat menurut agama"}
        </h3>
        <label className="flex items-center gap-2 text-xs text-teks-redup">
          Agamamu
          <select
            aria-label="Agamamu"
            className="cursor-pointer rounded-[var(--radius-kecil)] border border-garis bg-permukaan px-2 py-1 text-sm text-teks"
            value={agama ?? ""}
            onChange={(e) => {
              const a = (e.target.value || null) as Agama | null;
              setAgama(a);
              setSemua(false);
              simpanAgama(a);
            }}
          >
            <option value="">Belum dipilih</option>
            {baris.map((b) => (
              <option key={b.agama} value={b.agama}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className="mt-2 flex flex-col divide-y divide-garis border-y border-garis text-sm">
        {tampil.map((b) => (
          <li key={b.agama} className="flex items-baseline justify-between gap-3 py-2">
            <span className="min-w-0">
              {b.label}
              <span className="block text-xs break-words text-teks-redup">{b.tujuan}</span>
            </span>
            <span className="shrink-0 font-medium tabular-nums">{b.menit} menit</span>
          </li>
        ))}
      </ul>
      {agama && milikku && (
        <button
          type="button"
          className="mt-2 cursor-pointer text-xs font-medium text-daun underline-offset-2 hover:underline"
          onClick={() => setSemua((x) => !x)}
        >
          {semua ? `Tampilkan ${milikku.label} saja` : "Lihat tempat ibadah agama lain"}
        </button>
      )}
    </>
  );
}
