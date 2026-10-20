"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KUNCI_ASAL } from "@/lib/pilihan";

/** Kembali ke halaman pencarian yang terakhir dibuka: /cari (urutan) atau /bandingkan (AHP). */
export default function TautanKembali({ className }: { className?: string }) {
  const [asal, setAsal] = useState("/cari");
  useEffect(() => {
    try {
      const s = sessionStorage.getItem(KUNCI_ASAL);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage baru ada setelah hidrasi
      if (s === "/bandingkan") setAsal(s);
    } catch {
      // Tanpa penyimpanan, kembali ke /cari.
    }
  }, []);
  return (
    <Link href={asal} className={className}>
      ← Kembali ke pencarian
    </Link>
  );
}
