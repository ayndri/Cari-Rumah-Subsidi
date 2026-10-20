"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Foto } from "@/lib/data";

const LABEL = { kawasan: "Foto kawasan", tampak: "Tampak depan tipe subsidi", denah: "Denah tipe subsidi" } as const;
/** Label satu foto, dengan nama tipe subsidinya kalau ada (misalnya "Deluxe 1 30/60"). */
const label = (f: { jenis: keyof typeof LABEL; tipe?: string }) => (f.tipe ? `${LABEL[f.jenis]} ${f.tipe}` : LABEL[f.jenis]);

/**
 * Galeri foto perumahan dengan tombol panah kiri dan kanan. Batang gulir disembunyikan; di ponsel
 * foto tetap bisa diusap. Satu ketukan panah menggeser satu halaman penuh.
 *
 * Foto yang diketuk terbuka besar di jendela layar penuh, dengan panah, tombol tutup, dan papan
 * ketik (panah kiri-kanan, Esc).
 */
export default function GaleriFoto({ foto, nama }: { foto: Foto[]; nama: string }) {
  const wadah = useRef<HTMLUListElement>(null);
  const [ujung, setUjung] = useState({ kiri: true, kanan: foto.length <= 1 });
  const jendela = useRef<HTMLDialogElement>(null);
  const [besar, setBesar] = useState<number | null>(null);

  useEffect(() => {
    const d = jendela.current;
    if (!d) return;
    if (besar !== null && !d.open) d.showModal();
    if (besar === null && d.open) d.close();
  }, [besar]);

  const pindah = useCallback(
    (arah: 1 | -1) => setBesar((i) => (i === null ? i : (i + arah + foto.length) % foto.length)),
    [foto.length],
  );

  const perbarui = useCallback(() => {
    const w = wadah.current;
    if (!w) return;
    setUjung({ kiri: w.scrollLeft <= 4, kanan: w.scrollLeft + w.clientWidth >= w.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    perbarui();
    window.addEventListener("resize", perbarui);
    return () => window.removeEventListener("resize", perbarui);
  }, [perbarui]);

  const geser = (arah: 1 | -1) => {
    const w = wadah.current;
    if (w) w.scrollBy({ left: arah * w.clientWidth, behavior: "smooth" });
  };

  const panah = (arah: 1 | -1, mati: boolean) => (
    <button
      type="button"
      onClick={() => geser(arah)}
      disabled={mati}
      aria-label={arah === 1 ? "Foto berikutnya" : "Foto sebelumnya"}
      className={[
        "absolute top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-garis bg-permukaan/95 text-xl text-teks shadow transition hover:bg-permukaan disabled:pointer-events-none disabled:opacity-0",
        arah === 1 ? "right-2" : "left-2",
      ].join(" ")}
    >
      <span aria-hidden>{arah === 1 ? "›" : "‹"}</span>
    </button>
  );

  return (
    <figure className="mt-5">
      <div className="relative">
        <ul
          ref={wadah}
          onScroll={perbarui}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {foto.map((f, i) => (
            <li key={f.src} className="w-full shrink-0 snap-start sm:w-[calc((100%-0.75rem)/2)] lg:w-[calc((100%-1.5rem)/3)]">
              <button
                type="button"
                onClick={() => setBesar(i)}
                aria-label={`Perbesar ${label(f).toLowerCase()} ${i + 1} dari ${foto.length}`}
                className="group relative block aspect-[4/3] w-full cursor-zoom-in overflow-hidden rounded-[var(--radius-kecil)] bg-permukaan-2"
              >
                <span
                  aria-hidden
                  className="absolute right-2 bottom-2 z-10 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  Perbesar
                </span>
                <Image
                  src={f.src}
                  alt={`${label(f)} ${nama}`}
                  fill
                  sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
                  className={f.jenis === "denah" ? "object-contain p-2" : "object-cover"}
                  priority={i === 0}
                />
              </button>
              <p className="mt-1 text-xs text-teks-redup">{label(f)}</p>
            </li>
          ))}
        </ul>
        {panah(-1, ujung.kiri)}
        {panah(1, ujung.kanan)}
      </div>
      <figcaption className="mt-1 text-xs text-teks-redup">
        {foto.length} foto tipe subsidi dari SiKumbang Tapera, diunggah pengembang. Ketuk foto untuk memperbesar. Bisa
        berbeda dengan keadaan sekarang.
      </figcaption>

      <dialog
        ref={jendela}
        onClose={() => setBesar(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") pindah(1);
          if (e.key === "ArrowLeft") pindah(-1);
        }}
        onClick={(e) => e.target === e.currentTarget && setBesar(null)}
        aria-label={`Foto ${nama}`}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-neutral-950 p-0 text-white backdrop:bg-black/80"
      >
        {besar !== null && (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <p className="min-w-0 truncate text-sm">
                <span className="font-semibold">{label(foto[besar])}</span> · {nama}
                <span className="text-white/70"> · {besar + 1} dari {foto.length}</span>
              </p>
              <button
                type="button"
                onClick={() => setBesar(null)}
                aria-label="Tutup"
                className="grid size-11 shrink-0 place-items-center rounded-full text-2xl hover:bg-white/15"
              >
                ×
              </button>
            </div>
            <div
              className="relative min-h-0 flex-1"
              onClick={(e) => e.target === e.currentTarget && setBesar(null)}
            >
              <Image
                key={foto[besar].src}
                src={foto[besar].src}
                alt={`${label(foto[besar])} ${nama}`}
                fill
                sizes="100vw"
                className={["object-contain", foto[besar].jenis === "denah" ? "bg-white" : ""].join(" ")}
              />
              {foto.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => pindah(-1)}
                    aria-label="Foto sebelumnya"
                    className="absolute top-1/2 left-3 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-3xl hover:bg-black/75"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => pindah(1)}
                    aria-label="Foto berikutnya"
                    className="absolute top-1/2 right-3 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-3xl hover:bg-black/75"
                  >
                    ›
                  </button>
                </>
              )}
            </div>
            <p className="px-4 py-2 text-center text-xs text-white/70">
              Foto dari SiKumbang Tapera, diunggah pengembang.
            </p>
          </div>
        )}
      </dialog>
    </figure>
  );
}
