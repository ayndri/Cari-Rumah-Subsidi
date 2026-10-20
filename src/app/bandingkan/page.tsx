import HalamanCari from "@/components/HalamanCari";

export const metadata = {
  title: "Bandingkan sendiri, Cari Rumah Subsidi",
  description:
    "Bandingkan sendiri kriteria rumah subsidi dua-dua seperti kuesioner AHP, lalu lihat perumahan yang paling cocok.",
};

/** Pencarian dengan perbandingan berpasangan oleh pengguna (bobot AHP dari jawabannya). */
export default function Bandingkan() {
  return <HalamanCari cara="banding" />;
}
