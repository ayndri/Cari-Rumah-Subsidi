"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Header from "@/components/Header";
import PilihKepentingan from "@/components/PilihKepentingan";
import PilihUrutan from "@/components/PilihUrutan";
import PilihBanding from "@/components/PilihBanding";
import BandingPasangan from "@/components/BandingPasangan";
import Link from "next/link";
import { hitungAHP, kunciPasangan } from "@/lib/ahp";
import DialogLokasi from "@/components/DialogLokasi";
import dynamic from "next/dynamic";
import HasilRekomendasi, { TabelUrutan } from "@/components/HasilRekomendasi";
import { AGAMA, KECAMATAN, KRITERIA, MODA, PILIHAN_TIPE, semuaBaris } from "@/lib/data";
import { bobotDariAHP, bobotDariKepentingan, bobotDariNomor, hitungPeringkat } from "@/lib/perangkingan";
import { barisKePerumahan, gabungBaris, kriteriaBerlaku, PERUBAHAN_KOSONG, type Perubahan } from "@/lib/perubahan";
import {
  aturNomor,
  aturPakai,
  aturTingkat,
  BANDING_AWAL,
  KUNCI_ASAL,
  KUNCI_SIMPAN,
  KUNCI_UJI,
  lepasKriteria,
  nomorDari,
  PILIHAN_AWAL,
  SEMUA_KECAMATAN,
  tambahKriteria,
  TINGKAT_AWAL,
  type PilihanBanding,
  type PilihanUrut,
  type Simpanan,
} from "@/lib/pilihan";
import { bacaTempat, PERISTIWA_TEMPAT, simpanTempat } from "@/lib/tempat";
import BilahUji from "@/components/BilahUji";
import type {
  Agama,
  KunciKriteria,
  Moda,
  StatusData,
  TempatKerja,
  TempatTersimpan,
  TingkatPenting,
  WaktuKerja,
} from "@/lib/tipe";

/**
 * Leaflet membaca `window` saat modulnya dimuat, jadi peta hanya dirender di
 * peramban. Selama memuat, tempatnya tetap dipesan supaya tata letaknya tidak
 * melompat.
 */
const PetaLeaflet = dynamic(() => import("@/components/PetaLeaflet"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center rounded-[var(--radius-kartu)] border border-garis bg-permukaan-2">
      <p className="text-sm text-teks-redup">Memuat peta…</p>
    </div>
  ),
});

const BATAS_KRITERIA = 7;

/**
 * Pilihan dari kotak pencarian halaman depan (?kec=&utama=&moda=). Kalau ada,
 * ia mengalahkan pilihan tersimpan, karena itu permintaan terbaru pengguna.
 */
function bacaAlamat(): Partial<Simpanan> | null {
  const q = new URLSearchParams(window.location.search);
  if (![...q.keys()].some((k) => ["kec", "utama", "moda"].includes(k))) return null;

  const hasil: Partial<Simpanan> = { tingkat: { ...TINGKAT_AWAL }, urut: PILIHAN_AWAL };
  const kec = q.get("kec");
  if (kec && KECAMATAN.includes(kec)) hasil.kecamatan = kec;
  const moda = q.get("moda");
  if (MODA.some((m) => m.nilai === moda)) hasil.moda = moda as Moda;
  const utama = KRITERIA.find((k) => k.inti && k.kunci === q.get("utama"));
  if (utama) {
    hasil.tingkat = { ...TINGKAT_AWAL, [utama.kunci]: "paling" };
    // Pilihan utama dari halaman depan jadi paling penting nomor 1; empat hal dasar lainnya
    // penting, berurutan menurut bobot kuesioner AHP.
    const sisa = KRITERIA.filter((k) => k.inti && k.kunci !== utama.kunci).sort((a, b) => b.bobotDasar - a.bobotDasar);
    hasil.urut = {
      tingkat: { [utama.kunci]: "paling", ...Object.fromEntries(sisa.map((k) => [k.kunci, "penting"])) },
      urutan: [utama.kunci, ...sisa.map((k) => k.kunci)],
      ditambah: [],
    };
  }
  return hasil;
}

function bacaSimpanan(): Simpanan | null {
  try {
    const mentah = sessionStorage.getItem(KUNCI_SIMPAN);
    if (!mentah) return null;
    const s = JSON.parse(mentah) as Simpanan;
    // Data yang sudah tidak cocok dengan versi aplikasi sekarang diabaikan saja.
    if (!MODA.some((m) => m.nilai === s.moda) || !KECAMATAN.includes(s.kecamatan)) return null;
    return s;
  } catch {
    return null;
  }
}

/**
 * Halaman pencarian, dengan dua cara menentukan bobot:
 *   urutan   /cari        pengguna memberi tingkat dan nomor urut; bobot Rank Order Centroid
 *   banding  /bandingkan  pengguna membandingkan kriteria dua-dua; bobot AHP dari jawabannya
 * Kecamatan, moda, tempat kerja, sekolah, dan agama dipakai bersama kedua halaman, jadi pindah
 * halaman tidak mengulang isian. Pilihan masing-masing cara juga disimpan sendiri-sendiri.
 */
export default function HalamanCari({ cara }: { cara: "urutan" | "banding" }) {
  const banding_ = cara === "banding";
  const [tingkat, setTingkat] = useState<Record<string, TingkatPenting>>(TINGKAT_AWAL);
  const [urut, setUrut] = useState<PilihanUrut>(PILIHAN_AWAL);
  const [banding, setBanding] = useState<PilihanBanding>(BANDING_AWAL);
  // Responden uji penerimaan (Bagian B) memakai tampilan tiga tingkat yang sama dengan
  // responden sebelumnya. Pengunjung biasa memakai nomor urut.
  const [modeUji, setModeUji] = useState(false);
  const [riwayat, setRiwayat] = useState<TempatTersimpan[]>([]);
  const [dialogKerja, setDialogKerja] = useState(false);
  // Sekolah tertentu (misalnya sekolah anak) sebagai pengganti sekolah terdekat.
  const [sekolah, setSekolah] = useState<{ tempat: TempatKerja; waktu: WaktuKerja | null } | null>(null);
  const [dialogSekolah, setDialogSekolah] = useState(false);
  const [galatSekolah, setGalatSekolah] = useState("");
  const nomorSekolah = useRef(0);
  const [moda, setModa] = useState<Moda>("motor");
  const [kecamatan, setKecamatan] = useState(SEMUA_KECAMATAN);
  const [idTerpilih, setIdTerpilih] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusData>("siap");
  // Perubahan dari panel admin (luas, harga, perumahan nonaktif, bobot tambahan).
  // Selama belum termuat, data penelitian dipakai apa adanya.
  const [perubahan, setPerubahan] = useState<Perubahan>(PERUBAHAN_KOSONG);

  useEffect(() => {
    let batal = false;
    fetch("/api/perubahan", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((isi: Perubahan | null) => {
        if (!batal && isi) setPerubahan(isi);
      })
      .catch(() => {
        // Tanpa perubahan admin, halaman tetap berjalan dengan data penelitian.
      });
    return () => {
      batal = true;
    };
  }, []);

  const kriteria = useMemo(
    () => kriteriaBerlaku(KRITERIA, perubahan).filter((k) => !modeUji || !k.bukanUji),
    [perubahan, modeUji],
  );

  useEffect(() => {
    const segarkan = () => setRiwayat(bacaTempat());
    segarkan();
    window.addEventListener(PERISTIWA_TEMPAT, segarkan);
    window.addEventListener("storage", segarkan);
    return () => {
      window.removeEventListener(PERISTIWA_TEMPAT, segarkan);
      window.removeEventListener("storage", segarkan);
    };
  }, []);

  const [tempatKerja, setTempatKerja] = useState<TempatKerja | null>(null);
  const [waktuKerja, setWaktuKerja] = useState<WaktuKerja | null>(null);
  const [agama, setAgama] = useState<Agama | null>(null);
  /** Perumahan yang unit subsidinya habis menurut SiKumbang disembunyikan, kecuali diminta. */
  const [sertakanHabis, setSertakanHabis] = useState(false);
  const [tipeCari, setTipeCari] = useState<number | null>(null);
  const [menghitungKerja, setMenghitungKerja] = useState(false);
  const [galatKerja, setGalatKerja] = useState("");
  // Kalau pengguna mengganti lokasi sebelum hitungan lama selesai, jawaban lama dibuang.
  const nomorPermintaan = useRef(0);

  // Dipulihkan setelah hidrasi: halaman ini dirender statis, dan sessionStorage
  // baru ada di peramban. Sebelum pemulihan selesai, tidak ada yang disimpan,
  // supaya nilai bawaan tidak menimpa pilihan lama.
  const [siapSimpan, setSiapSimpan] = useState(false);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- alamat dan sessionStorage hanya bisa dibaca setelah hidrasi */
    try {
      sessionStorage.setItem(KUNCI_ASAL, banding_ ? "/bandingkan" : "/cari");
    } catch {
      // Tanpa penyimpanan, tautan kembali dari rincian menuju /cari.
    }
    const dariAlamat = banding_ ? null : bacaAlamat();
    let pilihanBaru: Simpanan | null = null;
    if (dariAlamat) {
      // Langsung disimpan sebelum alamatnya dibersihkan. Kalau efek ini jalan lagi
      // (React menjalankannya dua kali saat pengembangan), yang terbaca tetap
      // pilihan baru ini, bukan simpanan lama.
      pilihanBaru = {
        tingkat: dariAlamat.tingkat ?? TINGKAT_AWAL,
        moda: dariAlamat.moda ?? "motor",
        kecamatan: dariAlamat.kecamatan ?? SEMUA_KECAMATAN,
        idTerpilih: null,
        tempatKerja: null,
        waktuKerja: null,
        agama: null,
        urut: dariAlamat.urut ?? PILIHAN_AWAL,
      };
      try {
        sessionStorage.setItem(KUNCI_SIMPAN, JSON.stringify(pilihanBaru));
      } catch {
        // Tanpa penyimpanan, pilihan tetap dipasang untuk kunjungan ini.
      }
      // Alamat dibersihkan supaya kembali dari rincian tidak menimpa perubahan berikutnya.
      window.history.replaceState(window.history.state, "", "/cari");
    }

    const s = pilihanBaru ?? bacaSimpanan();
    if (s) {
      setTingkat({ ...TINGKAT_AWAL, ...s.tingkat });
      setModa(s.moda);
      setKecamatan(s.kecamatan);
      setIdTerpilih(s.idTerpilih);
      setTempatKerja(s.waktuKerja ? s.tempatKerja : null);
      setWaktuKerja(s.tempatKerja ? s.waktuKerja : null);
      setAgama(AGAMA.some((a) => a.nilai === s.agama) ? (s.agama as Agama) : null);
      if (s.urut && Array.isArray(s.urut.urutan)) setUrut({ ...PILIHAN_AWAL, ...s.urut });
      if (s.sekolah?.waktu) setSekolah(s.sekolah);
      if (typeof s.tipeCari === "number" && PILIHAN_TIPE.includes(s.tipeCari)) setTipeCari(s.tipeCari);
      if (s.banding && Array.isArray(s.banding.dipakai) && s.banding.dipakai.length >= 2) {
        setBanding({ ...BANDING_AWAL, ...s.banding });
      }
    }
    try {
      const uji = JSON.parse(sessionStorage.getItem(KUNCI_UJI) ?? "null") as { tahap?: string } | null;
      setModeUji(!banding_ && uji?.tahap === "pengaturan");
    } catch {
      setModeUji(false);
    }
    // Peragaan untuk penguji: /cari?keadaan=memuat atau ?keadaan=gagal.
    // Tidak ada tombolnya di layar supaya pengunjung umum tidak bingung.
    const keadaan = new URLSearchParams(window.location.search).get("keadaan");
    if (keadaan === "memuat" || keadaan === "gagal") setStatus(keadaan);

    setSiapSimpan(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [banding_]);

  useEffect(() => {
    if (!siapSimpan) return;
    const isi: Simpanan = {
      tingkat, moda, kecamatan, idTerpilih, tempatKerja, waktuKerja, agama, urut, banding, tipeCari,
      sekolah: sekolah?.waktu ? { tempat: sekolah.tempat, waktu: sekolah.waktu } : null,
    };
    try {
      sessionStorage.setItem(KUNCI_SIMPAN, JSON.stringify(isi));
    } catch {
      // Mode privat atau penyimpanan penuh: fitur ini dilewati tanpa mengganggu halaman.
    }
  }, [siapSimpan, tingkat, moda, kecamatan, idTerpilih, tempatKerja, waktuKerja, agama, urut, banding, tipeCari, sekolah]);

  /** Waktu tempuh ke tempat kerja untuk moda yang sedang dipilih, kalau sudah ada. */
  const waktuKerjaModa = waktuKerja?.[moda] ?? null;
  const kerjaSiap = waktuKerjaModa !== null;

  const adaPerubahan = useMemo(
    () => KRITERIA.some((k) => tingkat[k.kunci] !== TINGKAT_AWAL[k.kunci]),
    [tingkat],
  );

  /** Kriteria dalam urutan pengguna yang datanya siap. Kosong berarti belum ada yang dipilih. */
  const kriteriaBernomor = useMemo(
    () =>
      urut.urutan
        .map((kunci) => kriteria.find((k) => k.kunci === kunci))
        .filter(
          (k): k is (typeof kriteria)[number] =>
            Boolean(k) &&
            (!k!.butuhTitikAcuan || kerjaSiap) &&
            (!k!.butuhAgama || agama !== null) &&
            (!k!.butuhTipe || tipeCari !== null),
        ),
    [kriteria, urut, kerjaSiap, agama, tipeCari],
  );
  const nomor = useMemo(() => nomorDari({ ...urut, urutan: kriteriaBernomor.map((k) => k.kunci) }), [urut, kriteriaBernomor]);
  const pakaiNomor = !banding_ && !modeUji && kriteriaBernomor.length > 0;

  /** Kriteria yang dibandingkan di halaman AHP, yang datanya siap, dalam urutan daftar. */
  const kriteriaBanding = useMemo(
    () =>
      kriteria.filter(
        (k) =>
          banding.dipakai.includes(k.kunci) &&
          (!k.butuhTitikAcuan || kerjaSiap) &&
          (!k.butuhAgama || agama !== null) &&
          (!k.butuhTipe || tipeCari !== null),
      ),
    [kriteria, banding.dipakai, kerjaSiap, agama, tipeCari],
  );
  const hasilAHP = useMemo(
    () => hitungAHP(kriteriaBanding.map((k) => k.kunci), banding.jawaban),
    [kriteriaBanding, banding.jawaban],
  );

  const kriteriaAktif = useMemo(() => {
    if (banding_) return kriteriaBanding;
    if (!modeUji) {
      // Belum ada yang bernomor: kelima kriteria inti dengan bobot kuesioner AHP.
      return pakaiNomor ? kriteriaBernomor : kriteria.filter((k) => k.inti);
    }
    return kriteria.filter(
      (k) =>
        (tingkat[k.kunci] ?? "abaikan") !== "abaikan" &&
        (!k.butuhTitikAcuan || kerjaSiap) &&
        (!k.butuhAgama || agama !== null),
    );
  }, [banding_, kriteriaBanding, modeUji, pakaiNomor, kriteriaBernomor, kriteria, tingkat, kerjaSiap, agama]);

  /**
   * Selama pengguna belum menandai apa pun sebagai paling penting, sistem
   * memakai bobot hasil kuesioner AHP apa adanya, dinormalisasi ulang terhadap
   * kriteria yang menyala. Begitu ada yang ditandai, bobotnya dihitung dari
   * tingkat kepentingan itu.
   */
  const adaPaling = useMemo(
    () => modeUji && kriteriaAktif.some((k) => tingkat[k.kunci] === "paling"),
    [modeUji, kriteriaAktif, tingkat],
  );

  const bobot = useMemo(() => {
    if (banding_) return hasilAHP.bobot;
    if (pakaiNomor) return bobotDariNomor(kriteriaAktif, nomor);
    return adaPaling ? bobotDariKepentingan(kriteriaAktif, tingkat) : bobotDariAHP(kriteriaAktif);
  }, [banding_, hasilAHP, pakaiNomor, adaPaling, kriteriaAktif, tingkat, nomor]);

  /** Waktu tempuh berbeda antarmoda, jadi daftarnya disusun ulang saat moda diganti. */
  const semuaPerumahan = useMemo(
    () =>
      gabungBaris(semuaBaris(), perubahan).map((b) => {
        const p = barisKePerumahan(b, moda, waktuKerjaModa, agama, tipeCari);
        // Sekolah pilihan menggantikan sekolah terdekat; mode uji tetap memakai sekolah terdekat.
        const keSekolah = !modeUji ? sekolah?.waktu?.[moda] : null;
        return keSekolah ? { ...p, nilai: { ...p.nilai, sekolah: keSekolah[p.id] ?? null } } : p;
      }),
    [moda, waktuKerjaModa, perubahan, agama, tipeCari, sekolah, modeUji],
  );

  /**
   * Kriteria tambahan yang nilainya sama untuk semua perumahan di daftar saat ini (misalnya harga
   * di satu kecamatan). Memilihnya tidak mengubah apa pun, jadi ditandai di daftar pilihan.
   */
  const tanpaBeda = useMemo(() => {
    const kandidat =
      kecamatan === SEMUA_KECAMATAN ? semuaPerumahan : semuaPerumahan.filter((p) => p.kecamatan === kecamatan);
    return new Set(
      kriteria
        .filter((k) => !k.inti && !k.butuhTitikAcuan && !k.butuhAgama && !k.butuhTipe)
        .filter((k) => new Set(kandidat.map((p) => p.nilai[k.kunci]).filter((v) => typeof v === "number")).size < 2)
        .map((k) => k.kunci),
    );
  }, [kriteria, semuaPerumahan, kecamatan]);

  // Kecamatan dari data penelitian, ditambah kecamatan perumahan yang ditambahkan admin.
  const pilihanKecamatan = useMemo(() => {
    const lain = semuaPerumahan.map((p) => p.kecamatan).filter((k) => !KECAMATAN.includes(k));
    return [SEMUA_KECAMATAN, ...Array.from(new Set([...KECAMATAN.slice(1), ...lain])).sort((a, b) => a.localeCompare(b, "id"))];
  }, [semuaPerumahan]);

  /**
   * Revisi sidang 4 Desember 2026: perumahan yang unit subsidinya habis (0 unit di SiKumbang) tidak
   * ikut direkomendasikan, karena rumahnya sudah tidak bisa dibeli. Unit yang belum tercatat (null)
   * tetap ikut. Mode uji tidak disaring supaya jawaban responden UAT tetap sebanding.
   */
  const sekecamatan = useMemo(
    () => (kecamatan === SEMUA_KECAMATAN ? semuaPerumahan : semuaPerumahan.filter((p) => p.kecamatan === kecamatan)),
    [kecamatan, semuaPerumahan],
  );
  const jumlahHabis = useMemo(() => sekecamatan.filter((p) => p.nilai.unitDitawarkan === 0).length, [sekecamatan]);
  const saringHabis = !modeUji && !sertakanHabis;

  const peringkat = useMemo(() => {
    const kandidat = saringHabis ? sekecamatan.filter((p) => p.nilai.unitDitawarkan !== 0) : sekecamatan;
    return hitungPeringkat(kandidat, kriteriaAktif, bobot);
  }, [sekecamatan, saringHabis, kriteriaAktif, bobot]);

  function ubahTingkat(kunci: KunciKriteria, nilai: TingkatPenting) {
    setTingkat((lama) => {
      const sekarang = lama[kunci] ?? "abaikan";
      if (sekarang === nilai) return lama;

      const jumlahAktif = KRITERIA.filter(
        (k) => (lama[k.kunci] ?? "abaikan") !== "abaikan",
      ).length;

      // Lebih dari tujuh kriteria membuat yang di bawah nyaris tidak berpengaruh.
      if (sekarang === "abaikan" && jumlahAktif >= BATAS_KRITERIA) return lama;
      // Di bawah dua kriteria tidak ada yang bisa dibandingkan.
      if (nilai === "abaikan" && jumlahAktif <= 2) return lama;

      return { ...lama, [kunci]: nilai };
    });
  }

  async function pilihSekolah(t: TempatKerja, dari: TempatTersimpan["dari"]) {
    simpanTempat(t, dari);
    const nomor = ++nomorSekolah.current;
    setSekolah({ tempat: t, waktu: null });
    setGalatSekolah("");
    try {
      const res = await fetch("/api/tempat-kerja/waktu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: t.lat, lon: t.lon }),
      });
      const data = (await res.json()) as WaktuKerja & { pesan?: string };
      if (nomor !== nomorSekolah.current) return;
      if (!res.ok) throw new Error(data.pesan ?? "Waktu tempuh ke sekolah itu belum bisa dihitung.");
      setSekolah({ tempat: t, waktu: data });
    } catch (e) {
      if (nomor !== nomorSekolah.current) return;
      setSekolah(null);
      setGalatSekolah((e as Error).message || "Waktu tempuh ke sekolah itu belum bisa dihitung.");
    }
  }

  function tambahDariDaftar(kunci: KunciKriteria) {
    const k = kriteria.find((x) => x.kunci === kunci);
    const siap =
      Boolean(k) && (!k!.butuhTitikAcuan || kerjaSiap) && (!k!.butuhAgama || agama !== null) && (!k!.butuhTipe || tipeCari !== null);
    setUrut((lama) => tambahKriteria(lama, kunci, siap));
  }

  async function pilihTempatKerja(t: TempatKerja, dari: TempatTersimpan["dari"] = "cari") {
    simpanTempat(t, dari);
    const nomor = ++nomorPermintaan.current;
    setTempatKerja(t);
    setWaktuKerja(null);
    setGalatKerja("");
    setMenghitungKerja(true);
    try {
      const res = await fetch("/api/tempat-kerja/waktu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: t.lat, lon: t.lon }),
      });
      const data = (await res.json()) as WaktuKerja & { pesan?: string };
      if (nomor !== nomorPermintaan.current) return;
      if (!res.ok) throw new Error(data.pesan ?? "Waktu tempuh belum bisa dihitung.");
      setWaktuKerja(data);
      // Orang yang repot mencari lokasi kerjanya jelas menganggapnya penting.
      ubahTingkat("tempatKerja", "penting");
      setUrut((lama) => {
        const p = tambahKriteria(lama, "tempatKerja", true);
        return p.tingkat.tempatKerja ? p : aturTingkat(p, "tempatKerja", "penting");
      });
      setBanding((lama) => aturPakai(lama, "tempatKerja", true));
    } catch (e) {
      if (nomor !== nomorPermintaan.current) return;
      setTempatKerja(null);
      setGalatKerja((e as Error).message || "Waktu tempuh belum bisa dihitung.");
    } finally {
      if (nomor === nomorPermintaan.current) setMenghitungKerja(false);
    }
  }

  function hapusTempatKerja() {
    nomorPermintaan.current++;
    setTempatKerja(null);
    setWaktuKerja(null);
    setMenghitungKerja(false);
    setGalatKerja("");
    setTingkat((lama) => ({ ...lama, tempatKerja: "abaikan" }));
    setUrut((lama) => lepasKriteria(lama, "tempatKerja"));
  }

  const jumlahTakTerutekan = waktuKerjaModa
    ? Object.values(waktuKerjaModa).filter((v) => v === null).length
    : 0;

  const namaModa = MODA.find((m) => m.nilai === moda)?.label.toLowerCase() ?? moda;

  let keteranganKerja = "";
  if (galatKerja) keteranganKerja = galatKerja;
  else if (!tempatKerja) keteranganKerja = "";
  else if (waktuKerja && !kerjaSiap)
    keteranganKerja = `Untuk moda ${namaModa} belum bisa dihitung, jadi tempat kerja tidak ikut dinilai.`;
  else if (kerjaSiap)
    keteranganKerja =
      (moda === "motor"
        ? "Dihitung dengan rute mobil TomTom, karena layanan hitung massalnya tidak punya profil sepeda motor."
        : "Dihitung dengan rute mobil TomTom.") +
      (jumlahTakTerutekan > 0
        ? ` ${jumlahTakTerutekan} perumahan tidak bisa dirutekan ke sana dan tidak ikut diurutkan selama kriteria ini dipakai.`
        : "");

  const aksiSekolah = (
    <>
      {sekolah ? (
        <span>
          Ke <b className="font-medium text-teks">{sekolah.tempat.nama}</b>
          {!sekolah.waktu && " · menghitung…"}
          {" · "}
          <button type="button" onClick={() => setDialogSekolah(true)} className="text-daun underline underline-offset-2">
            Ganti
          </button>
          {" · "}
          <button
            type="button"
            onClick={() => {
              nomorSekolah.current++;
              setSekolah(null);
            }}
            className="text-daun underline underline-offset-2"
          >
            Pakai sekolah terdekat
          </button>
        </span>
      ) : (
        <span>
          Ke sekolah terdekat ·{" "}
          <button type="button" onClick={() => setDialogSekolah(true)} className="text-daun underline underline-offset-2">
            Pilih sekolah tertentu
          </button>
        </span>
      )}
      {galatSekolah && <span className="block text-amber">{galatSekolah}</span>}
      <DialogLokasi
        terbuka={dialogSekolah}
        judul="Sekolah pilihanmu"
        petunjuk="Misalnya sekolah anakmu. Waktu tempuh dari ke-84 perumahan dihitung ke sekolah ini."
        awal={sekolah?.tempat ?? null}
        riwayat={riwayat}
        onTutup={() => setDialogSekolah(false)}
        onPakai={(t, dari) => {
          setDialogSekolah(false);
          pilihSekolah(t, dari);
        }}
      />
    </>
  );

  /** Pilihan lokasi tempat kerja di barisnya sendiri, seperti sekolah tertentu. */
  const aksiKerja = (
    <>
      {tempatKerja ? (
        <span>
          Ke <b className="font-medium text-teks">{tempatKerja.nama}</b>
          {menghitungKerja && " · menghitung waktu tempuh dari 84 perumahan…"}
          {" · "}
          <button type="button" onClick={() => setDialogKerja(true)} className="text-daun underline underline-offset-2">
            Ganti lokasi
          </button>
          {" · "}
          <button type="button" onClick={hapusTempatKerja} className="text-daun underline underline-offset-2">
            Hapus lokasi
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => setDialogKerja(true)}
          className="inline-flex min-h-11 items-center font-semibold text-daun underline underline-offset-2 sm:min-h-8"
        >
          Pilih lokasi tujuanmu →
        </button>
      )}
      {keteranganKerja && (
        <span aria-live="polite" className={["block", galatKerja ? "text-amber" : ""].join(" ")}>
          {keteranganKerja}
        </span>
      )}
      {!modeUji && (
        <DialogLokasi
          terbuka={dialogKerja}
          judul="Lokasi tujuanmu"
          petunjuk="Tempat kerja, rumah keluarga, atau lokasimu sekarang. Waktu tempuh dari ke-84 perumahan dihitung ke titik ini."
          awal={tempatKerja}
          riwayat={riwayat}
          onTutup={() => setDialogKerja(false)}
          onPakai={(t, dari) => {
            setDialogKerja(false);
            pilihTempatKerja(t, dari);
          }}
        />
      )}
    </>
  );

  /** Pilihan tipe di baris "Ada tipe yang kamu cari". */
  const aksiTipe = (
    <label className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
      Tipe yang kamu cari
      <select
        value={tipeCari ?? ""}
        onChange={(e) => {
          const v = e.target.value ? Number(e.target.value) : null;
          setTipeCari(v);
          // Begitu tipenya dipilih, kriterianya langsung dipakai, seperti tempat kerja.
          if (v !== null) {
            setUrut((lama) => (lama.urutan.includes("tipeCari") ? lama : aturTingkat(lama, "tipeCari", "penting")));
          }
        }}
        className="min-h-11 flex-1 rounded-[var(--radius-kecil)] border border-garis bg-permukaan px-2 text-sm text-teks sm:min-h-9"
      >
        <option value="">Pilih dulu</option>
        {PILIHAN_TIPE.map((lb) => (
          <option key={lb} value={lb}>
            Tipe {lb} (luas bangunan {lb} m²)
          </option>
        ))}
      </select>
    </label>
  );

  // Catatan baris yang lokasinya belum ada; tombol pemilihnya ada di aksiKerja.
  const catatanKerja = kerjaSiap ? undefined : "Pilih lokasinya dulu.";

  return (
    <div className="flex min-h-screen flex-col">
      <Header jejak={banding_ ? "Bandingkan sendiri" : "Cari rumah"} />
      {!banding_ && <BilahUji />}

      <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-1">
          <h1 className="judul text-2xl font-semibold sm:text-3xl">
            {banding_ ? "Bandingkan sendiri, dua-dua" : "Rumah subsidi mana yang cocok buat kamu?"}
          </h1>
          <p className="text-sm text-teks-redup">
            {semuaPerumahan.length} perumahan subsidi di Kabupaten Mojokerto, harganya hampir sama.
            Yang dibandingkan luas dan waktu tempuhnya.
          </p>
        </div>
        {!modeUji && (
          <p className="mt-1 text-sm text-teks-redup">
            {banding_ ? (
              <>
                Kamu menilai sendiri seberapa penting tiap hal dibanding hal lain, seperti kuesioner AHP.
                Lebih teliti, tapi pertanyaannya lebih banyak.{" "}
                <Link href="/cari" className="text-daun underline underline-offset-2">
                  Cukup urutkan saja →
                </Link>
              </>
            ) : (
              <>
                Mau lebih teliti?{" "}
                <Link href="/bandingkan" className="text-daun underline underline-offset-2">
                  Bandingkan sendiri tiap hal dua-dua (AHP) →
                </Link>
              </>
            )}
          </p>
        )}

        {/* Bilah pencarian: bentuknya sama dengan kotak cari di halaman depan. */}
        <section
          aria-label="Saring pencarian"
          className="mt-4 grid gap-4 rounded-[var(--radius-kartu)] border border-garis-kuat bg-permukaan p-4 md:grid-cols-[minmax(0,220px)_auto_minmax(0,1fr)] md:items-start"
        >
          <div>
            <label htmlFor="kecamatan" className="text-sm font-medium">
              Kecamatan
            </label>
            <select
              id="kecamatan"
              value={kecamatan}
              onChange={(e) => setKecamatan(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-[var(--radius-kecil)] border border-garis-kuat bg-permukaan px-3 text-sm"
            >
              {pilihanKecamatan.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            {!modeUji && jumlahHabis > 0 && (
              <label className="mt-2 flex cursor-pointer items-start gap-2 text-xs leading-snug text-teks-redup">
                <input
                  type="checkbox"
                  checked={sertakanHabis}
                  onChange={(e) => setSertakanHabis(e.target.checked)}
                  className="mt-0.5 cursor-pointer"
                />
                <span>
                  Tampilkan juga {jumlahHabis} perumahan yang unit subsidinya sudah habis menurut SiKumbang
                </span>
              </label>
            )}
          </div>

          <fieldset>
            <legend className="text-sm font-medium">Sehari-hari pergi naik</legend>
            <div className="mt-1 flex gap-1 rounded-[var(--radius-kecil)] bg-permukaan-2 p-1">
              {MODA.map((m) => (
                <button
                  key={m.nilai}
                  type="button"
                  onClick={() => setModa(m.nilai)}
                  aria-pressed={moda === m.nilai}
                  title={m.keterangan}
                  className={[
                    "inline-flex min-h-11 flex-1 items-center justify-center rounded-[var(--radius-kecil)] px-3 text-sm whitespace-nowrap transition sm:min-h-9",
                    moda === m.nilai
                      ? "bg-pilih font-semibold text-di-atas-pilih"
                      : "text-teks-redup hover:bg-garis hover:text-teks",
                  ].join(" ")}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Mode uji penerimaan tetap memakai isian tempat kerja di bilah atas, sama dengan responden
              sebelumnya. Pengunjung biasa memilihnya di baris "Dekat tempat kerja". */}
          {modeUji ? (
          <div id="tempat-kerja">
            <p className="text-sm font-medium">
              Tempat kerjamu <span className="font-normal text-teks-redup">(tidak wajib)</span>
            </p>
            <div className="mt-1">
              {tempatKerja ? (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[var(--radius-kecil)] border border-garis bg-permukaan-2 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{tempatKerja.nama}</span>
                    <span className="block truncate text-xs text-teks-redup">
                      {menghitungKerja ? "Menghitung waktu tempuh dari 84 perumahan…" : tempatKerja.alamat}
                    </span>
                  </span>
                  <span className="flex gap-4">
                    <button
                      type="button"
                      onClick={() => setDialogKerja(true)}
                      className="inline-flex min-h-11 items-center text-sm text-daun underline underline-offset-2 sm:min-h-9"
                    >
                      Ganti tempat kerja
                    </button>
                    <button
                      type="button"
                      onClick={hapusTempatKerja}
                      className="inline-flex min-h-11 items-center text-sm text-teks-redup underline underline-offset-2 sm:min-h-9"
                    >
                      Hapus
                    </button>
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setDialogKerja(true)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-[var(--radius-kecil)] border border-garis bg-permukaan px-3 text-left text-sm text-teks-redup hover:border-garis-kuat sm:min-h-10"
                >
                  <span>Pilih lokasi tempat kerjamu</span>
                  <span aria-hidden className="text-daun">Cari atau tunjuk di peta →</span>
                </button>
              )}
              <DialogLokasi
                terbuka={dialogKerja}
                judul="Lokasi tempat kerjamu"
                petunjuk="Waktu tempuh dari ke-84 perumahan dihitung ke titik ini."
                awal={tempatKerja}
                riwayat={riwayat}
                onTutup={() => setDialogKerja(false)}
                onPakai={(t, dari) => {
                  setDialogKerja(false);
                  pilihTempatKerja(t, dari);
                }}
              />
            </div>
            {keteranganKerja && (
              <p
                aria-live="polite"
                className={["mt-1 text-xs", galatKerja ? "text-amber" : "text-teks-redup"].join(" ")}
              >
                {keteranganKerja}
              </p>
            )}
          </div>
          ) : (
            <p className="self-center text-sm text-teks-redup">
              Tempat kerja atau sekolah anak? Tambahkan sebagai hal yang penting, lalu pilih lokasinya di barisnya.
            </p>
          )}
        </section>

        {/* Di HP daftar hasil ada di bawah panel kepentingan; jalan pintas ke sana. */}
        <a
          href="#judul-hasil"
          className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-daun underline underline-offset-4 lg:hidden"
        >
          Lihat hasilnya
        </a>

        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-4 lg:row-span-2 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:[scrollbar-width:thin] xl:row-span-1">
            {banding_ ? (
              <PilihBanding
                semuaKriteria={kriteria}
                dipakai={banding.dipakai}
                siap={new Set(kriteriaBanding.map((k) => k.kunci))}
                onTambah={(kunci) => setBanding((lama) => aturPakai(lama, kunci, true))}
                onHapus={(kunci) => setBanding((lama) => aturPakai(lama, kunci, false))}
                adaPerubahan={
                  Object.keys(banding.jawaban).length > 0 ||
                  banding.dipakai.join() !== BANDING_AWAL.dipakai.join()
                }
                onSetelUlang={() => {
                  if (
                    Object.keys(banding.jawaban).length > 0 &&
                    !window.confirm("Kembali ke lima hal dasar dan hapus semua jawaban perbandingan?")
                  ) {
                    return;
                  }
                  setBanding(BANDING_AWAL);
                }}
                tanpaBeda={tanpaBeda}
                aksiBaris={{ sekolah: aksiSekolah, tempatKerja: aksiKerja, tipeCari: aksiTipe }}
                catatanTitikAcuan={catatanKerja}
                agama={agama}
                onUbahAgama={setAgama}
              />
            ) : modeUji ? (
            <PilihKepentingan
              semuaKriteria={kriteria}
              tingkat={tingkat}
              adaPerubahan={adaPerubahan}
              onUbah={ubahTingkat}
              onSetelUlang={() => setTingkat(TINGKAT_AWAL)}
              titikAcuanSiap={kerjaSiap}
              agama={agama}
              onUbahAgama={(a) => {
                setAgama(a);
                // Tanpa agama kriteria ini tidak bisa dihitung, jadi dimatikan sekalian.
                if (!a) setTingkat((lama) => ({ ...lama, ibadah: "abaikan" }));
              }}
              catatanTitikAcuan={
                kerjaSiap && tempatKerja
                  ? `Dari ${tempatKerja.nama}`
                  : "Isi tempat kerjamu di bilah atas dulu."
              }
            />
            ) : (
              <PilihUrutan
                semuaKriteria={kriteria}
                tingkat={urut.tingkat}
                urutan={urut.urutan}
                ditambah={urut.ditambah}
                onTingkat={(kunci, t) => setUrut((lama) => aturTingkat(lama, kunci, t))}
                onNomor={(kunci, n) => setUrut((lama) => aturNomor(lama, kunci, n))}
                onTambah={tambahDariDaftar}
                onHapusTambahan={(kunci) => setUrut((lama) => lepasKriteria(lama, kunci, true))}
                onSetelUlang={() => setUrut(PILIHAN_AWAL)}
                tanpaBeda={tanpaBeda}
                aksiBaris={{ sekolah: aksiSekolah, tempatKerja: aksiKerja, tipeCari: aksiTipe }}
                tipeSiap={tipeCari !== null}
                titikAcuanSiap={kerjaSiap}
                agama={agama}
                onUbahAgama={(a) => {
                  setAgama(a);
                  // Begitu agamanya dipilih, kriterianya langsung dipakai, seperti tempat kerja dan tipe.
                  setUrut((lama) =>
                    !a
                      ? lepasKriteria(lama, "ibadah")
                      : lama.urutan.includes("ibadah")
                        ? lama
                        : aturTingkat(lama, "ibadah", "penting"),
                  );
                }}
                catatanTitikAcuan={catatanKerja}
              />
            )}
          </aside>

          <section
            aria-labelledby="judul-hasil"
            className="flex flex-col gap-3 lg:col-start-2 lg:row-start-2 xl:row-start-1"
          >
            {banding_ && (
              <BandingPasangan
                kriteria={kriteriaBanding}
                jawaban={banding.jawaban}
                hasil={hasilAHP}
                onJawab={(a, b, nilai) =>
                  setBanding((lama) => {
                    const jawaban = { ...lama.jawaban };
                    delete jawaban[kunciPasangan(b, a)];
                    jawaban[kunciPasangan(a, b)] = nilai;
                    return { ...lama, jawaban };
                  })
                }
                onUlang={() => setBanding((lama) => ({ ...lama, jawaban: {} }))}
              />
            )}
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 id="judul-hasil" className="judul scroll-mt-4 text-lg font-semibold">
                Rumah yang cocok
              </h2>
              {status === "siap" && peringkat.length > 0 && (
                <p className="text-sm text-teks-redup">
                  Lima teratas dari {peringkat.length} perumahan
                  {kecamatan !== SEMUA_KECAMATAN ? ` di ${kecamatan}` : ""}
                </p>
              )}
            </div>
            {/* Pengingat dasar penilaian, karena panel kepentingan bisa tak terlihat saat menggulir. */}
            <p className="-mt-2 text-sm text-teks-redup">
              {banding_ ? (
                <>
                  Bobot dari perbandinganmu:{" "}
                  <span className="font-medium text-teks">
                    {kriteriaAktif
                      .map((k, i) => ({ k, w: bobot[i] ?? 0 }))
                      .sort((x, y) => y.w - x.w)
                      .map(({ k, w }) => `${k.nama.toLowerCase()} ${Math.round(w * 100)}%`)
                      .join(" · ")}
                  </span>
                </>
              ) : pakaiNomor ? (
                <>
                  Urutanmu:{" "}
                  <span className="font-medium text-teks">
                    {kriteriaAktif.map((k) => `${nomor[k.kunci]}. ${k.nama.toLowerCase()}`).join(" · ")}
                  </span>
                </>
              ) : adaPaling ? (
                <>
                  Paling penting buatmu:{" "}
                  <span className="font-medium text-teks">
                    {kriteriaAktif
                      .filter((k) => tingkat[k.kunci] === "paling")
                      .map((k) => k.nama.toLowerCase())
                      .join(", ")}
                  </span>
                </>
              ) : (
                "Mengikuti penilaian calon pembeli yang mengisi kuesioner"
              )}
              {" · "}
              {kriteriaAktif.length} hal dinilai · {namaModa}
            </p>

            <HasilRekomendasi
              status={status}
              peringkat={peringkat}
              kriteriaAktif={kriteriaAktif}
              idTerpilih={idTerpilih}
              kecamatan={kecamatan}
              onPilih={setIdTerpilih}
              onSetelUlangKecamatan={() => setKecamatan(SEMUA_KECAMATAN)}
              onCobaLagi={() => setStatus("siap")}
              agama={agama}
              namaSekolah={!modeUji && sekolah?.waktu ? sekolah.tempat.nama : null}
            />
          </section>

          <section
            aria-label="Peta sebaran perumahan"
            className="h-[55vh] min-h-[320px] lg:col-start-2 lg:row-start-1 lg:h-[380px] xl:sticky xl:top-4 xl:col-start-3 xl:h-[calc(100vh-2rem)]"
          >
            <PetaLeaflet
              peringkat={status === "siap" ? peringkat : []}
              idTerpilih={idTerpilih}
              onPilih={setIdTerpilih}
              tempatKerja={tempatKerja}
            />
          </section>
        </div>

        {status === "siap" && (
          <div className="mt-6">
            <TabelUrutan
              peringkat={peringkat}
              kriteriaAktif={kriteriaAktif}
              idTerpilih={idTerpilih}
              onPilih={setIdTerpilih}
            />
          </div>
        )}

      </main>
    </div>
  );
}
