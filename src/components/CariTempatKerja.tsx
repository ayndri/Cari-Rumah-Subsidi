"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { TempatKerja, TempatTersimpan } from "@/lib/tipe";

type HasilCari = TempatKerja;

/**
 * Kotak pencarian tempat kerja.
 *
 * Saran baru diambil setelah pengguna berhenti mengetik 450 ms dan minimal tiga
 * huruf, supaya satu kata tidak menghabiskan belasan permintaan kuota. Pilihan
 * bisa dipakai dengan tetikus maupun papan ketik (panah, Enter, Esc).
 *
 * Selama kotaknya masih kosong, saran berisi tempat yang pernah dicari di peramban ini.
 * Lokasi yang tidak ada di hasil pencarian bisa dipilih dengan mengetuk peta.
 */
export default function CariTempatKerja({
  terpilih,
  sedangMenghitung,
  onPilih,
  onHapus,
  riwayat = [],
  onPilihDiPeta,
  placeholder = "Nama kantor, pabrik, atau alamat tempat kerjamu",
  labelGanti = "Ganti tempat kerja",
}: {
  terpilih: TempatKerja | null;
  sedangMenghitung: boolean;
  onPilih: (t: TempatKerja) => void;
  onHapus: () => void;
  /** Tempat yang pernah dicari, ditawarkan selama kotak masih kosong. */
  riwayat?: TempatTersimpan[];
  /** Kalau diisi, tampil tombol untuk memilih lokasi dengan mengetuk peta. */
  onPilihDiPeta?: () => void;
  placeholder?: string;
  labelGanti?: string;
}) {
  const [teks, setTeks] = useState("");
  const [saran, setSaran] = useState<HasilCari[]>([]);
  const [status, setStatus] = useState<"diam" | "mencari" | "kosong" | "galat">("diam");
  const [pesan, setPesan] = useState("");
  const [sorot, setSorot] = useState(-1);
  const [terbuka, setTerbuka] = useState(false);
  const idDaftar = useId();
  const permintaan = useRef<AbortController | null>(null);

  useEffect(() => {
    const q = teks.trim();
    if (q.length < 3) {
      permintaan.current?.abort();
      return;
    }
    const jeda = setTimeout(async () => {
      permintaan.current?.abort();
      const pengendali = new AbortController();
      permintaan.current = pengendali;
      setStatus("mencari");
      try {
        const res = await fetch(`/api/tempat-kerja/cari?q=${encodeURIComponent(q)}`, {
          signal: pengendali.signal,
        });
        const data = (await res.json()) as { hasil?: HasilCari[]; pesan?: string };
        if (!res.ok) {
          setSaran([]);
          setPesan(data.pesan ?? "Pencarian gagal.");
          setStatus("galat");
          return;
        }
        const hasil = data.hasil ?? [];
        setSaran(hasil);
        setSorot(hasil.length ? 0 : -1);
        setStatus(hasil.length ? "diam" : "kosong");
        setTerbuka(true);
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setSaran([]);
        setPesan("Pencarian gagal. Periksa sambungan internetmu.");
        setStatus("galat");
      }
    }, 450);
    return () => clearTimeout(jeda);
  }, [teks]);

  function pilih(h: HasilCari) {
    onPilih(h);
    setTeks("");
    setSaran([]);
    setTerbuka(false);
    setStatus("diam");
  }

  if (terpilih) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[var(--radius-kecil)] border border-garis bg-permukaan-2 px-3 py-2">
        <span className="min-w-0">
          <span className="block text-sm font-medium">{terpilih.nama}</span>
          <span className="block truncate text-xs text-teks-redup">
            {sedangMenghitung ? "Menghitung waktu tempuh dari 84 perumahan…" : terpilih.alamat}
          </span>
        </span>
        <button
          type="button"
          onClick={onHapus}
          className="inline-flex min-h-11 items-center text-sm text-daun underline underline-offset-2 sm:min-h-9"
        >
          {labelGanti}
        </button>
      </div>
    );
  }

  const pakaiRiwayat = teks.trim().length < 3;
  const daftar: HasilCari[] = pakaiRiwayat ? riwayat : saran;
  const tampilDaftar = terbuka && daftar.length > 0;

  return (
    <div className="relative">
      <label htmlFor={`${idDaftar}-input`} className="sr-only">
        Cari lokasi tempat kerjamu
      </label>
      <input
        id={`${idDaftar}-input`}
        type="search"
        autoComplete="off"
        value={teks}
        placeholder={placeholder}
        onChange={(e) => {
          setTeks(e.target.value);
          if (e.target.value.trim().length < 3) {
            setSaran([]);
            setStatus("diam");
          }
        }}
        onFocus={() => setTerbuka(true)}
        onBlur={() => setTimeout(() => setTerbuka(false), 150)}
        onKeyDown={(e) => {
          if (!tampilDaftar) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setSorot((s) => (s + 1) % daftar.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSorot((s) => (s - 1 + daftar.length) % daftar.length);
          } else if (e.key === "Enter" && sorot >= 0) {
            e.preventDefault();
            pilih(daftar[sorot]);
          } else if (e.key === "Escape") {
            setTerbuka(false);
          }
        }}
        role="combobox"
        aria-expanded={tampilDaftar}
        aria-controls={idDaftar}
        aria-activedescendant={tampilDaftar && sorot >= 0 ? `${idDaftar}-${sorot}` : undefined}
        className="min-h-11 w-full rounded-[var(--radius-kecil)] border border-garis bg-permukaan px-3 text-sm placeholder:text-teks-redup sm:min-h-10"
      />

      {tampilDaftar && (
        <ul
          id={idDaftar}
          role="listbox"
          className="absolute inset-x-0 top-full z-[1000] mt-1 max-h-72 overflow-y-auto rounded-[var(--radius-kecil)] border border-garis bg-permukaan shadow-lg"
        >
          {pakaiRiwayat && (
            <li role="presentation" className="px-3 pt-2 pb-1 text-xs font-medium text-teks-redup">
              Pernah kamu cari
            </li>
          )}
          {daftar.map((h, i) => (
            <li
              key={`${h.lat},${h.lon},${i}`}
              id={`${idDaftar}-${i}`}
              role="option"
              aria-selected={i === sorot}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pilih(h)}
              onMouseEnter={() => setSorot(i)}
              className={[
                "cursor-pointer px-3 py-2.5",
                i === sorot ? "bg-permukaan-2" : "",
              ].join(" ")}
            >
              <span className="block text-sm font-medium">{h.nama}</span>
              <span className="block text-xs text-teks-redup">{h.alamat}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
        <p aria-live="polite" className="text-xs text-teks-redup">
          {status === "mencari" && "Mencari…"}
          {status === "kosong" && "Tidak ketemu. Coba nama lain, atau pilih di peta."}
          {status === "galat" && <span className="text-amber">{pesan}</span>}
          {status === "diam" && teks.trim().length < 3 && "Ketik minimal tiga huruf."}
        </p>
        {onPilihDiPeta && (
          <button
            type="button"
            onClick={onPilihDiPeta}
            className="inline-flex min-h-11 items-center text-xs font-medium text-daun underline underline-offset-2 sm:min-h-0"
          >
            Atau pilih titiknya di peta
          </button>
        )}
      </div>
    </div>
  );
}
