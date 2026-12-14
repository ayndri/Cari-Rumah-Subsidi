"""Uji perbaikan: memilih agama langsung menandai 'Dekat tempat ibadah' penting; kosongkan agama melepasnya."""
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
hasil = []
def cek(nama, ok, info=""):
    hasil.append(ok); print(("LOLOS " if ok else "GAGAL ") + nama + (" | " + info if info else ""))
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    for nm, vp in {"desktop": (1366, 768), "ponsel": (390, 844)}.items():
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]})
        err = []; pg.on("pageerror", lambda e: err.append(str(e)))
        pg.goto(URL + "/cari", wait_until="domcontentloaded"); pg.evaluate("() => { sessionStorage.clear(); localStorage.clear(); }"); pg.reload(wait_until="domcontentloaded")
        pg.wait_for_selector("text=Rumah yang cocok")
        baris = lambda n: pg.locator("#judul-kepentingan").locator("..").locator("li", has_text=n)
        ring = lambda: " | ".join([x for x in a.inner_text().splitlines() if x.strip()][1] for a in pg.locator("article").all()[:5])
        awal = ring()
        cek(f"{nm}: awal Garden Mansion nomor 1", awal.startswith("Garden Mansion"), awal)
        pg.get_by_label("Tambah kriteria lain").select_option(label="Dekat tempat ibadah")
        ib = baris("Dekat tempat ibadah")
        tekan = lambda x: ib.get_by_role("button", name=x, exact=True).get_attribute("aria-pressed")
        cek(f"{nm}: sebelum agama dipilih, kriteria belum dipakai", tekan("Penting") != "true")
        ib.locator("select").first.select_option("hindu"); pg.wait_for_timeout(800)
        cek(f"{nm}: pilih Hindu -> tombol Penting menyala", tekan("Penting") == "true")
        sesudah = ring()
        cek(f"{nm}: urutan hasil berubah", sesudah != awal, sesudah)
        cek(f"{nm}: kartu teratas menyebut pura", "pura" in pg.locator("article").first.inner_text().lower())
        ib.get_by_role("button", name="Paling penting", exact=True).click(); pg.wait_for_timeout(500)
        ib.locator("select").first.select_option("islam"); pg.wait_for_timeout(600)
        cek(f"{nm}: ganti agama tidak menurunkan 'Paling penting'", tekan("Paling penting") == "true")
        ib.locator("select").first.select_option(""); pg.wait_for_timeout(600)
        cek(f"{nm}: agama dikosongkan -> kriteria dilepas", tekan("Penting") != "true" and tekan("Paling penting") != "true")
        pg.reload(wait_until="domcontentloaded"); pg.wait_for_selector("text=Rumah yang cocok")
        cek(f"{nm}: tanpa error JS", not err, "; ".join(err))
        pg.close()
    b.close()
print(f"{sum(hasil)}/{len(hasil)} lolos")
