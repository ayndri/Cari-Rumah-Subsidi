import PerbaruiSikumbang from "@/components/PerbaruiSikumbang";
import TabelPerumahanAdmin from "@/components/TabelPerumahanAdmin";
import { barisAdmin } from "@/lib/dataAdmin";
import { bacaPerubahan } from "@/lib/penyimpanan";

export const metadata = { title: "Data perumahan, Panel admin" };

export default async function KelolaPerumahan() {
  const pr = await bacaPerubahan();
  const baris = barisAdmin(pr);
  const terakhir = Object.values(pr.sikumbang).map((s) => s.diambil).sort().at(-1) ?? null;
  const aktif = baris.filter((b) => b.status !== "dihapus").length;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-lg font-semibold">Kelola Data Perumahan</h1>
        <p className="mt-0.5 text-sm text-teks-redup">
          {aktif} perumahan aktif. Data penelitian dari SiKumbang Tapera tidak pernah ditimpa;
          perubahan admin disimpan terpisah dan dapat dikembalikan.
        </p>
      </div>
      <PerbaruiSikumbang terakhir={terakhir} />
      <TabelPerumahanAdmin baris={baris} />
    </div>
  );
}
