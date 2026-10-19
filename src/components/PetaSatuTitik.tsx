"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { bacaTempat, PERISTIWA_TEMPAT } from "@/lib/tempat";

/**
 * Peta untuk satu perumahan pada halaman rincian.
 *
 * Perbesarannya lebih rapat daripada peta sebaran supaya jalan di sekitar
 * perumahan ikut terbaca, karena yang ingin diketahui pengunjung halaman ini
 * bukan posisinya di kabupaten, tapi keadaan lingkungan sekitarnya.
 *
 * Tempat yang pernah dicari pengunjung ikut digambar sebagai penanda kotak, dan peta
 * diperkecil secukupnya supaya perumahan dan tempat-tempat itu terlihat bersama.
 */

function lolos(teks: string): string {
  return teks.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const PENANDA_TEMPAT = L.divIcon({
  className: "",
  html:
    '<span style="display:block;width:16px;height:16px;border-radius:4px;' +
    'background:var(--teks);border:2px solid var(--permukaan)"></span>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

export default function PetaSatuTitik({
  latitude,
  longitude,
  nama,
}: {
  latitude: number;
  longitude: number;
  nama: string;
}) {
  const wadah = useRef<HTMLDivElement>(null);
  const peta = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!wadah.current || peta.current) return;

    const m = L.map(wadah.current, {
      center: [latitude, longitude],
      zoom: 15,
      scrollWheelZoom: false,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; kontributor <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);

    L.marker([latitude, longitude], {
      icon: L.divIcon({
        className: "",
        html:
          '<span style="display:block;width:20px;height:20px;border-radius:9999px;' +
          'background:var(--amber);border:3px solid var(--permukaan)"></span>',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      }),
      alt: nama,
      zIndexOffset: 1000,
    })
      .addTo(m)
      .bindPopup(`<strong>${lolos(nama)}</strong>`);

    const lapisTempat = L.layerGroup().addTo(m);
    const gambarTempat = () => {
      lapisTempat.clearLayers();
      const tempat = bacaTempat();
      for (const t of tempat) {
        L.marker([t.lat, t.lon], { icon: PENANDA_TEMPAT, alt: t.nama, keyboard: true })
          .bindPopup(`<strong>${lolos(t.nama)}</strong><br>${lolos(t.alamat)}`)
          .addTo(lapisTempat);
      }
      if (tempat.length > 0) {
        const batas = L.latLngBounds([[latitude, longitude], ...tempat.map((t) => [t.lat, t.lon] as [number, number])]);
        m.fitBounds(batas, { padding: [30, 30], maxZoom: 15 });
      } else {
        m.setView([latitude, longitude], 15);
      }
    };
    gambarTempat();
    window.addEventListener(PERISTIWA_TEMPAT, gambarTempat);

    m.on("focus", () => m.scrollWheelZoom.enable());
    m.on("blur", () => m.scrollWheelZoom.disable());
    peta.current = m;

    return () => {
      window.removeEventListener(PERISTIWA_TEMPAT, gambarTempat);
      m.remove();
      peta.current = null;
    };
  }, [latitude, longitude, nama]);

  return <div ref={wadah} className="h-full w-full" />;
}
