import type { TempatKerja, TempatTersimpan } from "./tipe";

/**
 * Tempat yang pernah dicari pengguna (tempat kerja, hotel, rumah orang tua, dan seterusnya).
 *
 * Disimpan di localStorage peramban, bukan di server: daftar ini milik pengunjung sendiri
 * dan tidak perlu dikirim ke mana pun. Halaman rincian membacanya untuk menghitung waktu
 * tempuh dari perumahan yang sedang dilihat ke tiap tempat.
 */
export const KUNCI_TEMPAT = "cari-rumah:tempat:v1";
export const BATAS_TEMPAT = 8;
/** Dikirim setiap kali daftar berubah, supaya komponen lain di halaman yang sama ikut diperbarui. */
export const PERISTIWA_TEMPAT = "cari-rumah:tempat-berubah";

export function bacaTempat(): TempatTersimpan[] {
  try {
    const isi = JSON.parse(localStorage.getItem(KUNCI_TEMPAT) ?? "[]") as TempatTersimpan[];
    return Array.isArray(isi) ? isi.filter((t) => Number.isFinite(t.lat) && Number.isFinite(t.lon)) : [];
  } catch {
    return [];
  }
}

function tulis(daftar: TempatTersimpan[]) {
  try {
    localStorage.setItem(KUNCI_TEMPAT, JSON.stringify(daftar));
  } catch {
    // Mode privat atau penyimpanan penuh: daftar hanya hilang, halaman tetap jalan.
  }
  window.dispatchEvent(new Event(PERISTIWA_TEMPAT));
}

/** Menaruh tempat di urutan teratas. Tempat di titik yang sama (sekitar 10 m) tidak digandakan. */
export function simpanTempat(t: TempatKerja, dari: TempatTersimpan["dari"]): TempatTersimpan {
  const id = `${t.lat.toFixed(4)},${t.lon.toFixed(4)}`;
  const baru: TempatTersimpan = { ...t, id, dari, waktu: new Date().toISOString() };
  tulis([baru, ...bacaTempat().filter((x) => x.id !== id)].slice(0, BATAS_TEMPAT));
  return baru;
}

export function hapusTempat(id: string) {
  tulis(bacaTempat().filter((x) => x.id !== id));
}
