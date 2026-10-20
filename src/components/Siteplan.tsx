/**
 * Siteplan perumahan langsung dari SiKumbang Tapera. Gambarnya tidak disimpan di situs ini: status
 * kavling (tersedia, dibooking, terjual) berubah setiap hari, jadi yang ditampilkan selalu keadaan
 * terkini saat halaman dibuka. Warna kavling mengikuti SiKumbang (fungsi warna di aplikasinya).
 */
const WARNA = [
  { warna: "#f7ca18", arti: "Subsidi tersedia" },
  { warna: "#28a745", arti: "Siap huni" },
  { warna: "#e67e22", arti: "Dalam pembangunan" },
  { warna: "#007bff", arti: "Dibooking" },
  { warna: "#dc3545", arti: "Terjual" },
  { warna: "#718096", arti: "Komersil" },
];

export default function Siteplan({ kode, nama }: { kode: string; nama: string }) {
  const halaman = `https://sikumbang.tapera.go.id/lokasi-perumahan/${kode}/siteplan`;
  return (
    <section aria-labelledby="judul-siteplan" className="mt-4 rounded-[var(--radius-kartu)] border border-garis bg-permukaan p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="judul-siteplan" className="judul text-lg font-semibold">
          Siteplan
        </h2>
        <a href={halaman} target="_blank" rel="noopener noreferrer" className="text-sm text-daun underline underline-offset-2">
          Buka di SiKumbang →
        </a>
      </div>
      <p className="mt-1 text-sm text-teks-redup">
        Denah kavling dari SiKumbang Tapera, keadaan saat halaman ini dibuka. Warnanya:
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-teks-redup">
        {WARNA.map((w) => (
          <li key={w.arti} className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-2.5 w-6 rounded-full" style={{ background: w.warna }} />
            {w.arti}
          </li>
        ))}
      </ul>
      <a href={halaman} target="_blank" rel="noopener noreferrer" className="mt-3 block overflow-hidden rounded-[var(--radius-kecil)] border border-garis bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG dari SiKumbang, dimuat langsung supaya statusnya terkini */}
        <img
          src={`https://sikumbang.tapera.go.id/lokasi-perumahan/${kode}/siteplan.svg?width=1600`}
          alt={`Siteplan ${nama} dari SiKumbang Tapera`}
          loading="lazy"
          className="h-auto max-h-[80vh] w-full object-contain"
        />
      </a>
    </section>
  );
}
