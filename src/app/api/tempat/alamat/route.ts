import type { NextRequest } from "next/server";

/**
 * Nama dan alamat untuk titik yang diketuk pengguna di peta.
 *
 * Memakai TomTom Reverse Geocoding dengan kunci yang sama seperti pencarian tempat kerja.
 * Kalau layanan tidak menjawab, titiknya tetap bisa dipakai; namanya saja yang umum.
 */

// Kotak kasar Jawa Timur, sama dengan batas perhitungan waktu tempuh tempat kerja.
const BATAS = { latMin: -8.9, latMaks: -6.6, lonMin: 110.8, lonMaks: 114.7 };

export async function GET(request: NextRequest) {
  const lat = Number(request.nextUrl.searchParams.get("lat"));
  const lon = Number(request.nextUrl.searchParams.get("lon"));
  if (
    !Number.isFinite(lat) || !Number.isFinite(lon) ||
    lat < BATAS.latMin || lat > BATAS.latMaks || lon < BATAS.lonMin || lon > BATAS.lonMaks
  ) {
    return Response.json({ pesan: "Titiknya di luar Jawa Timur." }, { status: 400 });
  }
  const cadangan = { nama: "Titik pilihanmu di peta", alamat: `${lat.toFixed(5)}, ${lon.toFixed(5)}` };

  const kunci = process.env.TOMTOM_API_KEY;
  if (!kunci) return Response.json(cadangan);

  const url = new URL(`https://api.tomtom.com/search/2/reverseGeocode/${lat},${lon}.json`);
  url.search = new URLSearchParams({ key: kunci, language: "id-ID", radius: "200" }).toString();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`TomTom Reverse ${res.status}`);
    const data = (await res.json()) as {
      addresses?: { address?: { freeformAddress?: string; streetName?: string; municipalitySubdivision?: string } }[];
    };
    const a = data.addresses?.[0]?.address;
    if (!a?.freeformAddress) return Response.json(cadangan);
    return Response.json({
      nama: a.streetName ? `Dekat ${a.streetName}` : (a.municipalitySubdivision ?? cadangan.nama),
      alamat: a.freeformAddress,
    });
  } catch (e) {
    console.error("alamat titik:", e);
    return Response.json(cadangan);
  }
}
