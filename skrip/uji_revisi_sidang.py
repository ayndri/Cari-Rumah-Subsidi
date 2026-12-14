"""Uji revisi sidang 4 Desember 2026: unit habis, tempat ibadah sesuai agama, lokasi pengguna."""
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
hasil = []
def cek(nama, ok, info=""):
    hasil.append(ok); print(("LOLOS " if ok else "GAGAL ") + nama + (" | " + str(info) if info else ""), flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    for nm, vp in {"desktop": (1366, 768), "ponsel": (390, 844)}.items():
        ctx = b.new_context(viewport={"width": vp[0], "height": vp[1]}, geolocation={"latitude": -7.4726, "longitude": 112.4381}, permissions=["geolocation"])
        pg = ctx.new_page(); err = []; pg.on("pageerror", lambda e: err.append(str(e)))
        pg.goto(URL + "/cari", wait_until="domcontentloaded"); pg.evaluate("() => { sessionStorage.clear(); localStorage.clear(); }"); pg.reload(wait_until="domcontentloaded")
        pg.wait_for_selector("text=Rumah yang cocok"); pg.wait_for_timeout(1500)

        # 1. Unit habis
        kotak = pg.get_by_label("Tampilkan juga", exact=False)
        teks_kotak = pg.locator("label", has_text="unit subsidinya sudah habis").inner_text()
        cek(f"{nm}: kotak 'tampilkan yang habis' ada", kotak.count() == 1, teks_kotak)
        cek(f"{nm}: awalnya tidak ada kartu 'Unit habis'", pg.get_by_text("Unit habis", exact=True).count() == 0)
        satu = [x for x in pg.locator("article").first.inner_text().splitlines() if x.strip()][1]
        cek(f"{nm}: peringkat 1 bawaan", True, satu)
        baris_awal = pg.locator("table tbody tr").count()
        kotak.check(); pg.wait_for_timeout(600)
        baris_semua = pg.locator("table tbody tr").count()
        cek(f"{nm}: dicentang -> daftar bertambah & ada tanda Unit habis", baris_semua > baris_awal and pg.get_by_text("Unit habis", exact=True).count() > 0, f"{baris_awal} -> {baris_semua}")
        kotak.uncheck(); pg.wait_for_timeout(400)

        # 2. Lokasi pengguna sebagai tujuan
        pg.get_by_label("Tambah kriteria lain").select_option(label="Dekat tempat kerja atau tujuan")
        pg.get_by_role("button", name="Pilih lokasi tujuanmu →").first.click()
        dlg = pg.locator("dialog[open]")
        dlg.get_by_role("button", name="Pakai lokasiku sekarang").click()
        pg.wait_for_function("() => document.querySelector('dialog[open]')?.innerText.includes('Lokasimu sekarang')", timeout=20000)
        cek(f"{nm}: tombol GPS mengisi titik lokasi pengguna", "Lokasimu sekarang" in dlg.inner_text())
        dlg.get_by_role("button", name="Pakai lokasi ini").click()
        try:
            pg.wait_for_function("() => [...document.querySelectorAll('article')].some(a => a.innerText.includes('ke tujuanmu') || a.innerText.includes('tujuanmu agak jauh'))", timeout=40000)
            cek(f"{nm}: hasil memakai waktu ke lokasi pengguna", True)
        except Exception as e:
            cek(f"{nm}: hasil memakai waktu ke lokasi pengguna", False, pg.locator("#judul-kepentingan").locator("..").inner_text()[:300].replace("\n", " / "))

        # 3. Tempat ibadah sesuai agama di rincian
        pg.goto(URL + "/perumahan/garden-mansion", wait_until="domcontentloaded")
        daftar = lambda: pg.locator("h3", has_text="Tempat ibadah terdekat").locator("xpath=../following-sibling::ul[1]/li")
        pg.wait_for_timeout(800)
        cek(f"{nm}: agama belum dipilih -> semua agama tampil", daftar().count() == 6, daftar().count())
        pg.get_by_label("Agamamu").select_option("hindu"); pg.wait_for_timeout(300)
        cek(f"{nm}: pilih Hindu -> hanya pura", daftar().count() == 1 and "Hindu" in daftar().first.inner_text(), daftar().first.inner_text().replace("\n", " "))
        pg.reload(wait_until="domcontentloaded"); pg.wait_for_timeout(800)
        cek(f"{nm}: setelah muat ulang tetap Hindu", daftar().count() == 1 and "Hindu" in daftar().first.inner_text())
        pg.get_by_role("button", name="Lihat tempat ibadah agama lain").click()
        cek(f"{nm}: lihat agama lain -> 6 baris", daftar().count() == 6)
        pg.goto(URL + "/cari", wait_until="domcontentloaded"); pg.wait_for_selector("text=Rumah yang cocok")
        cek(f"{nm}: agama dari rincian terbawa ke halaman cari", "hindu" in (pg.evaluate("() => sessionStorage.getItem('cari-rumah:pilihan:v1')") or ""))
        pg.goto(URL + "/perumahan/griya-dahayu-canggu", wait_until="domcontentloaded")
        cek(f"{nm}: rincian perumahan habis menyebut habis", "habis (0 unit di SiKumbang)" in pg.content())

        cek(f"{nm}: tanpa error JS", not err, "; ".join(err))
        ctx.close()
    b.close()
print(f"{sum(hasil)}/{len(hasil)} lolos")
