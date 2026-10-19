"use client";

import { useEffect, useMemo, useState } from "react";
import DialogLokasi from "@/components/DialogLokasi";
import { keMenit } from "@/lib/data";
import { jarakDibaca } from "@/lib/alasan";
import { bacaTempat, hapusTempat, PERISTIWA_TEMPAT, simpanTempat } from "@/lib/tempat";
import type { TempatTersimpan } from "@/lib/tipe";

type Waktu = { detik: number; meter: number } | null;

/**
 * Waktu tempuh dari perumahan yang sedang dilihat ke tempat-tempat yang pernah dicari
 * pengunjung: tempat kerja dari halaman pencarian, atau tempat lain yang ditambahkan di sini
 * (hotel, rumah keluarga, kampus). Daftarnya disimpan di peramban pengunjung sendiri.
 *
 * Waktu dihitung dengan TomTom Matrix Routing profil mobil dengan pola lalu lintas historis,
 * sama dengan kriteria tempat kerja, jadi angkanya juga dipakai untuk sepeda motor.
 */
export default function TempatkuDariSini({ asal, nama }: { asal: { lat: number; lon: number }; nama: string }) {
  const [tempat, setTempat] = useState<TempatTersimpan[]>([]);
  const [waktu, setWaktu] = useState<Record<string, Waktu>>({});
  const [status, setStatus] = useState<"diam" | "menghitung" | "galat">("diam");
  const [pesan, setPesan] = useState("");
  const [dialog, setDialog] = useState(false);

  useEffect(() => {
    const segarkan = () => setTempat(bacaTempat());
    segarkan();
    window.addEventListener(PERISTIWA_TEMPAT, segarkan);
    window.addEventListener("storage", segarkan);
    return () => {
      window.removeEventListener(PERISTIWA_TEMPAT, segarkan);
      window.removeEventListener("storage", segarkan);
    };
  }, []);

  const { lat, lon } = asal;
  const belum = useMemo(() => tempat.filter((t) => !(t.id in waktu)), [tempat, waktu]);

  useEffect(() => {
    if (belum.length === 0) return;
    let batal = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- status permintaan jaringan
    setStatus("menghitung");
    fetch("/api/tempat/waktu-dari", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ asal: { lat, lon }, tujuan: belum.map((t) => ({ lat: t.lat, lon: t.lon })) }),
    })
      .then(async (res) => {
        const data = (await res.json()) as { hasil?: Waktu[]; pesan?: string };
        if (batal) return;
        if (!res.ok) throw new Error(data.pesan ?? "Waktu tempuh belum bisa dihitung.");
        setWaktu((lama) => ({ ...lama, ...Object.fromEntries(belum.map((t, i) => [t.id, data.hasil?.[i] ?? null])) }));
        setStatus("diam");
      })
      .catch((e: Error) => {
        if (batal) return;
        setPesan(e.message);
        setStatus("galat");
      });
    return () => {
      batal = true;
    };
  }, [belum, lat, lon]);

  return (
    <section aria-labelledby="judul-tempatku" className="rounded-[var(--radius-kartu)] border border-garis bg-permukaan p-5">
      <h2 id="judul-tempatku" className="judul text-lg font-semibold">
        Dari sini ke tempat-tempatmu
      </h2>
      <p className="mt-1 text-sm text-teks-redup">
        Tempat yang pernah kamu cari, misalnya tempat kerja, hotel, atau rumah keluarga. Daftarnya hanya
        tersimpan di peramban ini.
      </p>

      {tempat.length > 0 ? (
        <ul className="mt-3 flex flex-col divide-y divide-garis border-y border-garis text-sm">
          {tempat.map((t) => {
            const w = waktu[t.id];
            return (
              <li key={t.id} className="flex items-start justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block font-medium">{t.nama}</span>
                  <span className="block truncate text-xs text-teks-redup">{t.alamat}</span>
                  <button
                    type="button"
                    onClick={() => hapusTempat(t.id)}
                    className="inline-flex min-h-11 items-center text-xs text-daun underline underline-offset-2 sm:min-h-7"
                  >
                    Hapus dari daftar
                  </button>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  {w ? (
                    <>
                      <span className="block font-semibold">{keMenit(w.detik)} menit</span>
                      <span className="block text-xs text-teks-redup">{jarakDibaca(w.meter)}</span>
                    </>
                  ) : t.id in waktu ? (
                    <span className="text-xs text-teks-redup">tidak bisa dirutekan</span>
                  ) : (
                    <span className="text-xs text-teks-redup">menghitung…</span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 rounded-[var(--radius-kecil)] bg-permukaan-2 px-4 py-3 text-sm text-teks-redup">
          Belum ada. Cari tempat di bawah, atau isi tempat kerja di halaman pencarian.
        </p>
      )}

      <button
        type="button"
        onClick={() => setDialog(true)}
        className="mt-4 inline-flex min-h-11 items-center rounded-[var(--radius-kecil)] border border-hutan px-4 text-sm font-semibold text-hutan hover:bg-permukaan-2"
      >
        + Tambah tempat
      </button>
      <DialogLokasi
        terbuka={dialog}
        judul="Tambah tempat"
        petunjuk="Misalnya tempat kerja, hotel, kampus, atau rumah keluarga."
        riwayat={tempat}
        onTutup={() => setDialog(false)}
        onPakai={(t, dari) => {
          setDialog(false);
          simpanTempat(t, dari);
        }}
      />

      <p aria-live="polite" className="mt-2 text-xs leading-relaxed text-teks-redup">
        {status === "galat" ? (
          <span className="text-amber">{pesan}</span>
        ) : (
          `Rute mobil TomTom dengan pola lalu lintas biasa, dari titik ${nama}. Waktu sepeda motor biasanya sedikit lebih cepat.`
        )}
      </p>
    </section>
  );
}
