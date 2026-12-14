"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import CariTempatKerja from "@/components/CariTempatKerja";
import type { TempatKerja, TempatTersimpan } from "@/lib/tipe";

const PetaPilihTitik = dynamic(() => import("@/components/PetaPilihTitik"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center bg-permukaan-2">
      <p className="text-sm text-teks-redup">Memuat peta…</p>
    </div>
  ),
});

/**
 * Jendela untuk memilih satu lokasi: cari dulu namanya, lihat titiknya di peta, lalu geser
 * penanda atau ketuk peta kalau titiknya kurang tepat. Lokasi baru dipakai setelah pengguna
 * menekan tombol konfirmasi, jadi hasil pencarian yang salah tidak langsung terhitung.
 */
export default function DialogLokasi({
  terbuka,
  judul,
  petunjuk,
  awal = null,
  riwayat = [],
  onPakai,
  onTutup,
}: {
  terbuka: boolean;
  judul: string;
  petunjuk: string;
  awal?: TempatKerja | null;
  riwayat?: TempatTersimpan[];
  onPakai: (t: TempatKerja, dari: TempatTersimpan["dari"]) => void;
  onTutup: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [calon, setCalon] = useState<TempatKerja | null>(awal);
  const [digeser, setDigeser] = useState(false);
  const [mencariAlamat, setMencariAlamat] = useState(false);
  const [gps, setGps] = useState<"diam" | "mencari" | "galat">("diam");
  const [pesanGps, setPesanGps] = useState("");
  const permintaan = useRef(0);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (terbuka && !d.open) {
      setCalon(awal);
      setDigeser(false);
      setGps("diam");
      d.showModal();
    } else if (!terbuka && d.open) {
      d.close();
    }
  }, [terbuka, awal]);

  async function geser(lat: number, lon: number) {
    const nomor = ++permintaan.current;
    setDigeser(true);
    setCalon({ nama: "Titik pilihanmu di peta", alamat: `${lat.toFixed(5)}, ${lon.toFixed(5)}`, lat, lon });
    setMencariAlamat(true);
    try {
      const res = await fetch(`/api/tempat/alamat?lat=${lat}&lon=${lon}`);
      if (res.ok && nomor === permintaan.current) {
        const isi = (await res.json()) as { nama: string; alamat: string };
        setCalon({ ...isi, lat, lon });
      }
    } catch {
      // Tanpa nama jalan, koordinatnya tetap bisa dipakai.
    } finally {
      if (nomor === permintaan.current) setMencariAlamat(false);
    }
  }

  /**
   * Revisi sidang 4 Desember 2026: posisi pengguna saat ini (GPS ponsel atau lokasi peramban)
   * bisa langsung dijadikan titik acuan. Titiknya tetap bisa digeser sebelum dipakai.
   */
  function pakaiLokasiku() {
    if (!("geolocation" in navigator)) {
      setGps("galat");
      setPesanGps("Peramban ini tidak bisa membaca lokasi. Cari namanya atau ketuk peta saja.");
      return;
    }
    setGps("mencari");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setGps("diam");
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        await geser(lat, lon);
        setCalon((c) => (c && c.lat === lat && c.lon === lon ? { ...c, nama: `Lokasimu sekarang · ${c.nama}` } : c));
      },
      (e) => {
        setGps("galat");
        setPesanGps(
          e.code === e.PERMISSION_DENIED
            ? "Izin lokasi ditolak. Izinkan lokasi di pengaturan peramban, atau cari namanya saja."
            : "Lokasimu belum terbaca. Coba lagi, atau ketuk titiknya di peta.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  return (
    <dialog
      ref={dialog}
      onClose={onTutup}
      onCancel={onTutup}
      aria-labelledby="judul-dialog-lokasi"
      className="m-0 h-dvh max-h-none w-full max-w-none bg-permukaan p-0 text-teks backdrop:bg-black/40 sm:m-auto sm:h-[min(88vh,760px)] sm:w-[min(92vw,720px)] sm:rounded-[var(--radius-kartu)] sm:border sm:border-garis"
    >
      {terbuka && (
        <div className="flex h-full flex-col">
          <div className="border-b border-garis p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="judul-dialog-lokasi" className="judul text-lg font-semibold">
                  {judul}
                </h2>
                <p className="mt-0.5 text-sm text-teks-redup">{petunjuk}</p>
              </div>
              <button
                type="button"
                onClick={onTutup}
                aria-label="Tutup"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-kecil)] text-xl text-teks-redup hover:bg-permukaan-2"
              >
                ×
              </button>
            </div>
            <p className="mt-3 text-sm font-medium">1. Cari namanya</p>
            <div className="mt-1">
              <CariTempatKerja
                terpilih={null}
                sedangMenghitung={false}
                onPilih={(t) => {
                  permintaan.current++;
                  setMencariAlamat(false);
                  setDigeser(false);
                  setCalon(t);
                }}
                onHapus={() => {}}
                riwayat={riwayat}
                placeholder="Nama kantor, pabrik, hotel, atau alamat"
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={pakaiLokasiku}
                disabled={gps === "mencari"}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-kecil)] border border-garis-kuat px-3 text-sm hover:bg-permukaan-2 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-9"
              >
                <span aria-hidden="true">◎</span>
                {gps === "mencari" ? "Membaca lokasimu…" : "Pakai lokasiku sekarang"}
              </button>
              {gps === "galat" && (
                <p role="alert" className="text-xs text-teks-redup">
                  {pesanGps}
                </p>
              )}
            </div>
          </div>

          <div className="relative min-h-[240px] flex-1">
            <PetaPilihTitik titik={calon} onPindah={geser} />
            <p className="pointer-events-none absolute inset-x-3 top-3 z-[500] mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-[var(--radius-kecil)] bg-permukaan/95 px-3 py-1.5 text-center text-xs shadow">
              <b>2.</b> {calon ? "Kurang tepat? Geser penandanya atau ketuk titik yang benar." : "Atau langsung ketuk lokasinya di peta."}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-garis p-4">
            <div aria-live="polite" className="min-w-0 flex-1">
              {calon ? (
                <>
                  <p className="text-sm font-medium">{calon.nama}</p>
                  <p className="truncate text-xs text-teks-redup">
                    {mencariAlamat ? "Mencari nama jalannya…" : calon.alamat}
                  </p>
                </>
              ) : (
                <p className="text-sm text-teks-redup">Belum ada lokasi yang dipilih.</p>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onTutup}
                className="inline-flex min-h-11 items-center rounded-[var(--radius-kecil)] border border-garis-kuat px-4 text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!calon || mencariAlamat}
                onClick={() => calon && onPakai(calon, digeser ? "peta" : "cari")}
                className="inline-flex min-h-11 items-center rounded-[var(--radius-kecil)] bg-hutan px-4 text-sm font-semibold text-di-atas-hutan disabled:opacity-50"
              >
                Pakai lokasi ini
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
