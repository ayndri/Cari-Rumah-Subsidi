"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/**
 * Peta kecil di dalam jendela pilih lokasi. Satu penanda yang bisa digeser; mengetuk peta juga
 * memindahkan penanda ke titik itu. Setiap pindah dilaporkan lewat `onPindah`.
 */

const PUSAT_MOJOKERTO: [number, number] = [-7.47, 112.44];

const PENANDA = L.divIcon({
  className: "",
  html:
    '<span style="display:block;width:26px;height:26px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);' +
    'background:var(--amber);border:3px solid var(--permukaan);box-shadow:0 1px 4px rgb(0 0 0 / .35)"></span>',
  iconSize: [26, 26],
  iconAnchor: [13, 26],
});

export default function PetaPilihTitik({
  titik,
  onPindah,
}: {
  titik: { lat: number; lon: number } | null;
  onPindah: (lat: number, lon: number) => void;
}) {
  const wadah = useRef<HTMLDivElement>(null);
  const peta = useRef<L.Map | null>(null);
  const tanda = useRef<L.Marker | null>(null);
  const pindahTerbaru = useRef(onPindah);
  useEffect(() => {
    pindahTerbaru.current = onPindah;
  }, [onPindah]);

  useEffect(() => {
    if (!wadah.current || peta.current) return;
    const m = L.map(wadah.current, { center: PUSAT_MOJOKERTO, zoom: 11 });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; kontributor <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    m.getContainer().style.cursor = "crosshair";
    m.on("click", (e: L.LeafletMouseEvent) => pindahTerbaru.current(e.latlng.lat, e.latlng.lng));
    peta.current = m;
    // Jendela baru saja terbuka; ukuran wadah baru pasti setelah tata letak selesai.
    const t = setTimeout(() => m.invalidateSize(), 60);
    return () => {
      clearTimeout(t);
      m.remove();
      peta.current = null;
      tanda.current = null;
    };
  }, []);

  useEffect(() => {
    const m = peta.current;
    if (!m) return;
    if (!titik) {
      tanda.current?.remove();
      tanda.current = null;
      return;
    }
    const ll: [number, number] = [titik.lat, titik.lon];
    if (!tanda.current) {
      tanda.current = L.marker(ll, { icon: PENANDA, draggable: true, autoPan: true, keyboard: true, alt: "Lokasi pilihan" })
        .on("dragend", (e) => {
          const p = (e.target as L.Marker).getLatLng();
          pindahTerbaru.current(p.lat, p.lng);
        })
        .addTo(m);
    } else {
      tanda.current.setLatLng(ll);
    }
    if (!m.getBounds().pad(-0.15).contains(ll) || m.getZoom() < 14) m.setView(ll, Math.max(m.getZoom(), 16));
  }, [titik]);

  return <div ref={wadah} className="h-full w-full" />;
}
