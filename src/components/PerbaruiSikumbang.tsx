"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { RingkasanSikumbang } from "@/app/api/admin/sikumbang/route";
import {
  ACARA_DITAMBAH, ACARA_TAMBAH, ambilMentahDariPeramban, isianDariKandidat,
  type IsianDariSikumbang, type KandidatBaru, type LokasiMentah,
} from "@/lib/sikumbang";

/**
 * Tombol "Perbarui data dari SiKumbang" di panel admin. Dua langkah: periksa dulu apa yang akan
 * berubah (tidak menyimpan), baru simpan. Pengambilan ulang dari SiKumbang memakan 10 sampai 40 detik.
 */
export default function PerbaruiSikumbang({ terakhir }: { terakhir: string | null }) {
  const router = useRouter();
  const [sibuk, setSibuk] = useState<null | "periksa" | "simpan">(null);
  const [hasil, setHasil] = useState<RingkasanSikumbang | null>(null);
  const [galat, setGalat] = useState("");
  const [mentah, setMentah] = useState<LokasiMentah[] | null>(null);
  // Kode perumahan baru yang sudah berhasil ditambahkan lewat formulir, supaya hilang dari daftar.
  const [sudah, setSudah] = useState<Set<string>>(new Set());
  useEffect(() => {
    const catat = (e: Event) => setSudah((s) => new Set(s).add((e as CustomEvent<string>).detail));
    window.addEventListener(ACARA_DITAMBAH, catat);
    return () => window.removeEventListener(ACARA_DITAMBAH, catat);
  }, []);

  function tambahkan(k: KandidatBaru) {
    const detail: IsianDariSikumbang = { isi: isianDariKandidat(k), mentah: mentah?.find((m) => m.idLokasi === k.kode) ?? null };
    window.dispatchEvent(new CustomEvent(ACARA_TAMBAH, { detail }));
  }

  async function jalankan(coba: boolean) {
    setSibuk(coba ? "periksa" : "simpan");
    setGalat("");
    // Peramban yang mengambil daftar SiKumbang, karena SiKumbang menolak server Vercel. Daftar
    // yang sama dipakai lagi saat menyimpan, jadi yang disimpan persis yang tadi diperiksa.
    // Kalau peramban gagal, server mencoba sendiri.
    let daftar = coba ? null : mentah;
    if (coba) {
      try {
        daftar = await ambilMentahDariPeramban();
      } catch {
        daftar = null;
      }
      setMentah(daftar);
    }
    try {
      const res = await fetch("/api/admin/sikumbang", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(daftar ? { coba, mentah: daftar } : { coba }),
      });
      const isi = (await res.json().catch(() => ({}))) as RingkasanSikumbang & { pesan?: string };
      if (!res.ok) {
        setGalat(isi.pesan ?? "Data SiKumbang gagal diambil.");
        return;
      }
      setHasil(isi);
      if (isi.disimpan) router.refresh();
    } catch {
      setGalat("Server tidak bisa dihubungi.");
    } finally {
      setSibuk(null);
    }
  }

  const tanggal = (iso: string) =>
    new Date(iso).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" });

  return (
    <section className="rounded-[var(--radius-kartu)] border border-garis bg-permukaan p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Data SiKumbang Tapera</h2>
          <p className="mt-0.5 text-sm text-teks-redup">
            Tipe subsidi, harga per tipe, dan jumlah unit diambil ulang untuk semua perumahan yang punya kode
            SiKumbang. Luas, lokasi, dan waktu tempuh tidak berubah, jadi peringkat bawaan tetap sama.
          </p>
          <p className="mt-1 text-xs text-teks-redup">
            Terakhir diperbarui: {terakhir ? tanggal(terakhir) : "19 Oktober 2026 (data penelitian)"}
          </p>
        </div>
        <button
          type="button"
          disabled={sibuk !== null}
          onClick={() => jalankan(true)}
          className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-kecil)] bg-hutan px-4 text-sm font-semibold text-di-atas-hutan transition hover:opacity-90 disabled:opacity-50 sm:min-h-9"
        >
          {sibuk === "periksa" ? "Mengambil dari SiKumbang…" : "Perbarui data dari SiKumbang"}
        </button>
      </div>

      {sibuk && (
        <p role="status" className="mt-3 text-sm text-teks-redup">
          Sebentar, membaca seluruh daftar perumahan Kabupaten Mojokerto di SiKumbang (biasanya 10 sampai 40 detik).
        </p>
      )}
      {galat && (
        <p role="alert" className="mt-3 text-sm text-amber">
          {galat}
        </p>
      )}

      {hasil && !sibuk && (
        <div className="mt-3 border-t border-garis pt-3 text-sm">
          <p className={hasil.disimpan ? "font-semibold text-daun" : "font-medium"}>
            {hasil.disimpan
              ? `Tersimpan. ${hasil.ditemukan} perumahan diperbarui, ${hasil.berubah.length} di antaranya berubah.`
              : `${hasil.ditemukan} dari ${hasil.diperiksa} perumahan ditemukan di SiKumbang. ${
                  hasil.berubah.length === 0 ? "Tidak ada yang berubah." : `${hasil.berubah.length} berubah:`
                }`}
          </p>
          {hasil.berubah.length > 0 && (
            <ul className="mt-2 flex max-h-64 flex-col gap-1.5 overflow-y-auto">
              {hasil.berubah.map((b) => (
                <li key={b.nama} className="border-b border-garis pb-1.5 last:border-0">
                  <span className="font-medium">{b.nama}</span>
                  <span className="block text-xs text-teks-redup">Sebelum: {b.sebelum}</span>
                  <span className="block text-xs">Sesudah: {b.sesudah}</span>
                </li>
              ))}
            </ul>
          )}
          {hasil.tidakDitemukan.length > 0 && (
            <p className="mt-2 text-xs text-teks-redup">
              Tidak ada lagi di SiKumbang (datanya dibiarkan): {hasil.tidakDitemukan.join(", ")}.
            </p>
          )}
          {hasil.tanpaKode.length > 0 && (
            <p className="mt-1 text-xs text-teks-redup">
              Belum punya kode SiKumbang: {hasil.tanpaKode.join(", ")}. Isi kodenya lewat tombol Ubah.
            </p>
          )}
          {hasil.baru.filter((k) => !sudah.has(k.kode)).length > 0 && (
            <div className="mt-3 border-t border-garis pt-3">
              <p className="font-medium">
                Perumahan subsidi baru di SiKumbang: {hasil.baru.filter((k) => !sudah.has(k.kode)).length}
              </p>
              <p className="mt-0.5 text-xs text-teks-redup">
                Aktif, punya tipe subsidi, dan belum ada di sistem, aturan yang sama dengan 84 perumahan
                penelitian. Harga dan luas dari tipe subsidi termurah. Tombol Tambahkan membuka formulir yang
                sudah terisi; periksa dulu, lalu simpan supaya waktu tempuhnya dihitung (sekitar 10 sampai 20 detik).
              </p>
              <ul className="mt-2 flex max-h-80 flex-col gap-1.5 overflow-y-auto">
                {hasil.baru
                  .filter((k) => !sudah.has(k.kode))
                  .map((k) => (
                    <li key={k.kode} className="flex items-center gap-3 border-b border-garis pb-1.5 last:border-0">
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{k.nama}</span>
                        <span className="block text-xs text-teks-redup">
                          {k.kecamatan || "kecamatan ?"}
                          {k.desa ? `, ${k.desa}` : ""} · {k.luasBangunan}/{k.luasLahan} m² · Rp
                          {Math.round(k.harga / 1e6)} jt · {k.jumlahTipe} tipe subsidi
                          {k.unit !== null ? ` · ${k.unit} unit` : ""}
                        </span>
                        {k.masalah && <span className="block text-xs text-amber">{k.masalah} Lengkapi di formulir.</span>}
                      </span>
                      <button
                        type="button"
                        onClick={() => tambahkan(k)}
                        className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-kecil)] border border-garis-kuat px-3 text-sm font-medium hover:bg-permukaan-2 sm:min-h-8"
                      >
                        Tambahkan
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          )}
          {!hasil.disimpan && hasil.ditemukan > 0 && (
            <button
              type="button"
              onClick={() => jalankan(false)}
              className="mt-3 inline-flex min-h-11 items-center rounded-[var(--radius-kecil)] bg-hutan px-4 text-sm font-semibold text-di-atas-hutan transition hover:opacity-90 sm:min-h-9"
            >
              Simpan data terbaru ini
            </button>
          )}
        </div>
      )}
    </section>
  );
}
