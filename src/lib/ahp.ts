/**
 * AHP untuk halaman "Bandingkan sendiri": pengguna mengisi perbandingan berpasangan atas
 * kriteria yang ia pilih, lalu bobotnya dihitung dari jawaban itu.
 *
 * Caranya sama dengan pengolahan kuesioner (`hitung_ahp_dari_gform.py`), supaya bobot pengguna
 * dan bobot kuesioner dapat dibandingkan:
 *   - skala jawaban: sama penting 1, sedikit lebih penting 3, lebih penting 5, jauh lebih penting 7
 *     (Tabel L1.2 naskah);
 *   - bobot = rata-rata geometrik tiap baris matriks, dinormalisasi;
 *   - lambda maks = rata-rata (Aw)_i / w_i, CI = (lambda maks - n) / (n - 1), CR = CI / RI.
 */

/** Random Index Saaty untuk n = 0 sampai 7. Untuk n <= 2 matriks selalu konsisten. */
const RI = [0, 0, 0, 0.58, 0.9, 1.12, 1.24, 1.32];

export const AMBANG_CR = 0.1;

export const INTENSITAS = [
  { nilai: 3, label: "Sedikit lebih penting" },
  { nilai: 5, label: "Lebih penting" },
  { nilai: 7, label: "Jauh lebih penting" },
] as const;

/**
 * Jawaban per pasangan, dengan kunci `a|b` (urutan a, b mengikuti daftar kriteria). Nilai bertanda:
 * positif berarti a lebih penting, negatif berarti b lebih penting, 1 berarti sama penting.
 */
export type JawabanBanding = Record<string, number>;

export function kunciPasangan(a: string, b: string): string {
  return `${a}|${b}`;
}

/** Semua pasangan dari kriteria terpilih, dalam urutan daftar. n kriteria menghasilkan n(n-1)/2. */
export function daftarPasangan(kunci: string[]): [string, string][] {
  const hasil: [string, string][] = [];
  for (let i = 0; i < kunci.length; i++) for (let j = i + 1; j < kunci.length; j++) hasil.push([kunci[i], kunci[j]]);
  return hasil;
}

/** Nilai a_ij dari jawaban. Pasangan yang belum dijawab dianggap sama penting. */
function nilaiPasangan(jawaban: JawabanBanding, a: string, b: string): number {
  const v = jawaban[kunciPasangan(a, b)];
  if (v !== undefined) return v > 0 ? v : 1 / -v;
  const balik = jawaban[kunciPasangan(b, a)];
  if (balik !== undefined) return balik > 0 ? 1 / balik : -balik;
  return 1;
}

export function matriks(kunci: string[], jawaban: JawabanBanding): number[][] {
  return kunci.map((a) => kunci.map((b) => (a === b ? 1 : nilaiPasangan(jawaban, a, b))));
}

export type HasilAHP = {
  bobot: number[];
  lambdaMaks: number;
  ci: number;
  cr: number;
  /** Pasangan yang paling menyimpang dari bobot akhirnya; null bila konsisten sempurna. */
  palingMenyimpang: [string, string] | null;
};

export function hitungAHP(kunci: string[], jawaban: JawabanBanding): HasilAHP {
  const n = kunci.length;
  if (n === 0) return { bobot: [], lambdaMaks: 0, ci: 0, cr: 0, palingMenyimpang: null };
  if (n === 1) return { bobot: [1], lambdaMaks: 1, ci: 0, cr: 0, palingMenyimpang: null };
  const m = matriks(kunci, jawaban);
  const gm = m.map((baris) => baris.reduce((a, v) => a * v, 1) ** (1 / n));
  const total = gm.reduce((a, v) => a + v, 0);
  const bobot = gm.map((v) => v / total);
  const aw = m.map((baris) => baris.reduce((a, v, j) => a + v * bobot[j], 0));
  const lambdaMaks = aw.reduce((a, v, i) => a + v / bobot[i], 0) / n;
  const ci = n > 2 ? (lambdaMaks - n) / (n - 1) : 0;
  const cr = RI[n] ? ci / RI[n] : 0;

  // Rasio a_ij * w_j / w_i bernilai 1 pada matriks yang konsisten sempurna. Pasangan dengan
  // log rasio terbesar paling bertentangan dengan jawaban lainnya.
  let palingMenyimpang: [string, string] | null = null;
  let terbesar = 1e-9;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const simpang = Math.abs(Math.log((m[i][j] * bobot[j]) / bobot[i]));
      if (simpang > terbesar) {
        terbesar = simpang;
        palingMenyimpang = [kunci[i], kunci[j]];
      }
    }
  }
  return { bobot, lambdaMaks, ci, cr, palingMenyimpang };
}

/** Jawaban yang masih berlaku untuk kriteria terpilih; jawaban pasangan lain disimpan tapi tidak dihitung. */
export function jumlahTerjawab(kunci: string[], jawaban: JawabanBanding): number {
  return daftarPasangan(kunci).filter(([a, b]) => jawaban[kunciPasangan(a, b)] !== undefined).length;
}
