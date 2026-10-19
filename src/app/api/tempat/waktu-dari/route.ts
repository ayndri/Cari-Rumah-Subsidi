/**
 * Waktu tempuh dan jarak rute dari satu perumahan ke beberapa tempat pilihan pengguna.
 *
 * Dipakai halaman rincian untuk tempat yang pernah dicari pengguna (tempat kerja, hotel,
 * rumah keluarga, dan seterusnya). Satu permintaan TomTom Matrix Routing v2: 1 asal, sampai
 * 8 tujuan, profil mobil dengan pola lalu lintas historis, sama dengan kriteria tempat kerja.
 */

const BATAS = { latMin: -8.9, latMaks: -6.6, lonMin: 110.8, lonMaks: 114.7 };
const MAKS_TUJUAN = 8;

type Titik = { lat: number; lon: number };
export type WaktuTempat = { detik: number; meter: number } | null;

const simpanan = new Map<string, WaktuTempat>();

function sah(t: unknown): t is Titik {
  const { lat, lon } = (t ?? {}) as Partial<Titik>;
  return (
    typeof lat === "number" && typeof lon === "number" &&
    lat >= BATAS.latMin && lat <= BATAS.latMaks && lon >= BATAS.lonMin && lon <= BATAS.lonMaks
  );
}

const kunciDari = (a: Titik, b: Titik) => `${a.lat.toFixed(4)},${a.lon.toFixed(4)}>${b.lat.toFixed(4)},${b.lon.toFixed(4)}`;

export async function POST(request: Request) {
  let asal: Titik, tujuan: Titik[];
  try {
    const isi = (await request.json()) as { asal?: unknown; tujuan?: unknown };
    if (!sah(isi.asal) || !Array.isArray(isi.tujuan) || !isi.tujuan.every(sah)) throw new Error();
    asal = isi.asal;
    tujuan = isi.tujuan.slice(0, MAKS_TUJUAN);
  } catch {
    return Response.json({ pesan: "Permintaan tidak terbaca atau titiknya di luar Jawa Timur." }, { status: 400 });
  }
  if (tujuan.length === 0) return Response.json({ hasil: [] });

  const belum = tujuan.filter((t) => !simpanan.has(kunciDari(asal, t)));
  if (belum.length > 0) {
    const kunci = process.env.TOMTOM_API_KEY;
    if (!kunci) {
      return Response.json({ pesan: "Layanan perutean belum disiapkan di server ini." }, { status: 503 });
    }
    try {
      const res = await fetch(`https://api.tomtom.com/routing/matrix/2?key=${kunci}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          origins: [{ point: { latitude: asal.lat, longitude: asal.lon } }],
          destinations: belum.map((t) => ({ point: { latitude: t.lat, longitude: t.lon } })),
          options: { departAt: "any", traffic: "historical", travelMode: "car", routeType: "fastest" },
        }),
      });
      if (!res.ok) throw new Error(`TomTom Matrix ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = (await res.json()) as {
        data?: { destinationIndex: number; routeSummary?: { travelTimeInSeconds: number; lengthInMeters: number } }[];
      };
      belum.forEach((t) => simpanan.set(kunciDari(asal, t), null));
      for (const sel of data.data ?? []) {
        const t = belum[sel.destinationIndex];
        if (t && sel.routeSummary) {
          simpanan.set(kunciDari(asal, t), {
            detik: sel.routeSummary.travelTimeInSeconds,
            meter: sel.routeSummary.lengthInMeters,
          });
        }
      }
    } catch (e) {
      console.error("waktu ke tempat:", e);
      return Response.json(
        { pesan: "Waktu tempuh belum bisa dihitung. Layanan perutean sedang tidak bisa dihubungi." },
        { status: 502 },
      );
    }
  }
  return Response.json({ hasil: tujuan.map((t) => simpanan.get(kunciDari(asal, t)) ?? null) });
}
