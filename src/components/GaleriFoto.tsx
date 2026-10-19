"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Foto } from "@/lib/data";

const LABEL = { kawasan: "Foto kawasan", tampak: "Tampak depan tipe subsidi", denah: "Denah tipe subsidi" } as const;

/**
 * Galeri foto perumahan dengan tombol panah kiri dan kanan. Batang gulir disembunyikan; di ponsel
 * foto tetap bisa diusap. Satu ketukan panah menggeser satu halaman penuh.
 */
export default function GaleriFoto({ foto, nama }: { foto: Foto[]; nama: string }) {
  const wadah = useRef<HTMLUListElement>(null);
  const [ujung, setUjung] = useState({ kiri: true, kanan: foto.length <= 1 });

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
              <div className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-kecil)] bg-permukaan-2">
                <Image
                  src={f.src}
                  alt={`${LABEL[f.jenis]} ${nama}`}
                  fill
                  sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
                  className={f.jenis === "denah" ? "object-contain p-2" : "object-cover"}
                  priority={i === 0}
                />
              </div>
              <p className="mt-1 text-xs text-teks-redup">{LABEL[f.jenis]}</p>
            </li>
          ))}
        </ul>
        {panah(-1, ujung.kiri)}
        {panah(1, ujung.kanan)}
      </div>
      <figcaption className="mt-1 text-xs text-teks-redup">
        {foto.length} foto dari SiKumbang Tapera, diunggah pengembang. Bisa berbeda dengan keadaan sekarang.
      </figcaption>
    </figure>
  );
}
