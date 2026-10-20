import titikMentah from "@/data/titik-sekitar.json";
import { haversineM } from "./hitungWaktu";
import type { WaktuIbadah } from "./perubahan";

/**
 * Nilai kriteria tambahan yang bergantung pada lokasi, untuk perumahan yang ditambah atau
 * dipindah admin. Caranya sama dengan skrip enrich untuk 84 perumahan penelitian, sehingga
 * perumahan baru tetap ikut diperingkatkan saat kriteria tambahan dipakai:
 *
 *   jalan raya utama   jarak garis lurus ke ruas OSM trunk/primary/secondary (enrich_banjir_jalan.py)
 *   stasiun/terminal, kampus, SPBU
 *                      jarak garis lurus ke titik OSM terdekat (enrich_kriteria_lain.py)
 *   bahaya banjir      Indeks Bahaya Banjir InaRISK BNPB; NoData = di luar zona = 0
 *   tempat ibadah      lihat waktuIbadah() di hitungWaktu.ts
 *
 * Titik OSM disiapkan `skrip/buat-titik-sekitar.py` di src/data/titik-sekitar.json. Berkasnya
 * besar (±1,4 MB), jadi modul ini hanya boleh dipakai di server.
 */
type Titik = [number, number, string];
const DATA = titikMentah as unknown as {
  kotak: [number, number, number, number];
  angkutan: Titik[];
  kampus: Titik[];
  spbu: Titik[];
  jalan: { nama: string; titik: [number, number][] }[];
};

export type Sekitar = Record<"angkutan" | "kampus" | "spbu", { m: number | null; nama: string | null }>;

export type NilaiLokasi = {
  indeksBanjir: number | null;
  jarakJalanUtamaM: number | null;
  jalanUtama: string | null;
  sekitar: Sekitar;
  /** Waktu tempuh ke tempat ibadah per agama, detik; null kalau TomTom gagal. */
  ibadah: WaktuIbadah;
};

function dalamKotak(lat: number, lon: number) {
  const [s, w, n, e] = DATA.kotak;
  return lat >= s && lat <= n && lon >= w && lon <= e;
}

/** Jarak garis lurus ke ruas jalan terdekat, proyeksi ekuirektangular lokal seperti skrip enrich. */
function jalanTerdekat(lat: number, lon: number): { m: number; nama: string } | null {
  const kLat = 111_320;
  const kLon = 111_320 * Math.cos((lat * Math.PI) / 180);
  let terbaik: { m: number; nama: string } | null = null;
  for (const r of DATA.jalan) {
    for (let i = 1; i < r.titik.length; i++) {
      const x1 = (r.titik[i - 1][1] - lon) * kLon, y1 = (r.titik[i - 1][0] - lat) * kLat;
      const x2 = (r.titik[i][1] - lon) * kLon, y2 = (r.titik[i][0] - lat) * kLat;
      const dx = x2 - x1, dy = y2 - y1;
      const t = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / (dx * dx + dy * dy)));
      const m = Math.hypot(x1 + t * dx, y1 + t * dy);
      if (!terbaik || m < terbaik.m) terbaik = { m, nama: r.nama };
    }
  }
  return terbaik;
}

function titikTerdekat(lat: number, lon: number, daftar: Titik[]) {
  let terbaik: { m: number; nama: string } | null = null;
  for (const t of daftar) {
    const m = haversineM([lat, lon], [t[0], t[1]]);
    if (!terbaik || m < terbaik.m) terbaik = { m, nama: t[2] };
  }
  return terbaik;
}

/** Nilai dari data OSM yang tersimpan. Tanpa permintaan ke luar, jadi selalu berhasil. */
export function nilaiSekitar(lat: number, lon: number): Omit<NilaiLokasi, "indeksBanjir" | "ibadah"> {
  // Di luar kotak data, fasilitas terdekat yang sebenarnya mungkin tidak tercatat.
  const ada = dalamKotak(lat, lon);
  const jalan = ada ? jalanTerdekat(lat, lon) : null;
  const sekitar = {} as Sekitar;
  for (const k of ["angkutan", "kampus", "spbu"] as const) {
    const t = ada ? titikTerdekat(lat, lon, DATA[k]) : null;
    sekitar[k] = { m: t ? Math.round(t.m) : null, nama: t?.nama.trim() || null };
  }
  return {
    jarakJalanUtamaM: jalan ? Math.round(jalan.m) : null,
    jalanUtama: jalan?.nama.trim() || null,
    sekitar,
  };
}

const INARISK =
  "https://gis.bnpb.go.id/server/rest/services/inarisk/INDEKS_BAHAYA_BANJIR/ImageServer/identify";

/**
 * Indeks bahaya banjir di satu titik. NoData berarti di luar zona bahaya, jadi 0, sama dengan
 * `buat-data.py`. Layanan BNPB kadang lambat; kalau tidak menjawab, hasilnya null (belum
 * diketahui) dan perumahan itu tidak ikut diperingkatkan selama kriteria banjir dipakai.
 */
export async function indeksBanjir(lat: number, lon: number): Promise<number | null> {
  const url = new URL(INARISK);
  url.search = new URLSearchParams({
    geometry: JSON.stringify({ x: lon, y: lat, spatialReference: { wkid: 4326 } }),
    geometryType: "esriGeometryPoint",
    returnGeometry: "false",
    returnCatalogItems: "false",
    f: "json",
  }).toString();
  for (let coba = 0; coba < 2; coba++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) continue;
      const v = (await res.json()).value;
      if (v === undefined) continue;
      // dibulatkan seperti dataset_banjir_jalan.csv
      return v === null || v === "NoData" ? 0 : Math.round(Number(v) * 1e4) / 1e4;
    } catch {
      // dicoba sekali lagi
    }
  }
  return null;
}
