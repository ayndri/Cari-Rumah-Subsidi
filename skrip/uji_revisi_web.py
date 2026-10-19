"""Uji fitur revisi web 19 Okt 2026 (nomor urut, kriteria banjir & jalan raya, pilih titik di peta, tempat tersimpan, foto, mode uji tetap tiga tingkat). Pakai: python skrip/uji_revisi_web.py [folder_tangkapan] [url]"""
import sys
import time

from playwright.sync_api import expect, sync_playwright

URL = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:3123"
OUT = sys.argv[1] if len(sys.argv) > 1 else "."
hasil = []


def cek(nama, syarat, info=""):
    hasil.append((nama, bool(syarat), info))
    print(("LOLOS " if syarat else "GAGAL ") + nama, info)


with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    hal = b.new_page(viewport={"width": 1440, "height": 1000})
    for _ in range(30):
        try:
            hal.goto(f"{URL}/cari", timeout=5000)
            break
        except Exception:
            time.sleep(1)
    hal.wait_for_selector("text=Rumah yang cocok")

    # 3. Belum ada nomor: daftar tetap muncul dengan bobot AHP, Garden Mansion teratas
    teratas = hal.locator("article").first.inner_text()
    cek("tanpa nomor memakai AHP, #1 Garden Mansion", "Garden Mansion" in teratas)
    cek("pesan penilaian calon pembeli tampil", hal.get_by_text("Belum ada yang kamu pilih").is_visible())
    hal.screenshot(path=f"{OUT}/1-awal.png")

    # 4. Nomor urut
    hal.get_by_role("button", name="Dekat sekolah: pilih sebagai nomor 1").click()
    hal.get_by_role("button", name="Tanahnya luas: pilih sebagai nomor 2").click()
    ringkas = hal.get_by_text("Urutanmu:").locator("..").inner_text()
    cek("ringkasan urutan", "1. dekat sekolah" in ringkas and "2. tanahnya luas" in ringkas, ringkas[:120])
    teratas2 = hal.locator("article").first.inner_text().split("\n")
    cek("daftar berubah setelah diberi nomor", "Garden Mansion" not in " ".join(teratas2[:4]), teratas2[:4])

    # 2. Kriteria baru
    hal.get_by_text("Tambah hal lain").click()
    hal.get_by_role("button", name="Tidak rawan banjir: pilih sebagai nomor 3").click()
    hal.get_by_role("button", name="Dekat jalan raya utama: pilih sebagai nomor 4").click()
    ringkas = hal.get_by_text("Urutanmu:").locator("..").inner_text()
    cek("kriteria banjir dan jalan raya terpakai", "3. tidak rawan banjir" in ringkas and "4. dekat jalan raya utama" in ringkas)
    cek("tiap nomor dipakai sekali", hal.get_by_role("button", name="Dekat pasar: pilih sebagai nomor 5").count() == 1)

    # Membatalkan nomor 1: nomor sesudahnya naik satu
    hal.get_by_role("button", name="Dekat sekolah: batalkan nomor 1").click()
    ringkas = hal.get_by_text("Urutanmu:").locator("..").inner_text()
    cek("batal nomor 1, urutan merapat", "1. tanahnya luas" in ringkas and "3. dekat jalan raya utama" in ringkas, ringkas[:140])
    hal.get_by_role("button", name="Dekat sekolah: pilih sebagai nomor 4").click()
    cek("kartu menampilkan bahaya banjir", hal.locator("article").first.get_by_text("Bahaya banjir").count() > 0)
    cek("kartu teratas punya foto", hal.locator("article").first.locator("img").count() > 0)
    hal.screenshot(path=f"{OUT}/2-nomor.png")

    # 1. Pilih tempat kerja di peta
    hal.get_by_role("button", name="Atau pilih titiknya di peta").click()
    expect(hal.get_by_text("Ketuk peta")).to_be_visible()
    peta = hal.locator("#peta-sebaran .leaflet-container")
    kotak = peta.bounding_box()
    hal.mouse.click(kotak["x"] + kotak["width"] * 0.62, kotak["y"] + kotak["height"] * 0.35)
    hal.wait_for_selector("text=Ganti tempat kerja", timeout=15000)
    hal.wait_for_function("() => !document.body.innerText.includes('Menghitung waktu tempuh dari 84')", timeout=30000)
    nama_titik = hal.locator("#tempat-kerja").inner_text()
    cek("tempat kerja dari ketukan peta", "Ganti tempat kerja" in nama_titik, nama_titik[:120].replace("\n", " | "))
    tersimpan = hal.evaluate("() => JSON.parse(localStorage.getItem('cari-rumah:tempat:v1') || '[]')")
    cek("tempat tersimpan di riwayat", len(tersimpan) == 1 and tersimpan[0]["dari"] == "peta", str(tersimpan)[:150])
    hal.screenshot(path=f"{OUT}/3-peta.png")

    # 5. Rincian: foto dan waktu ke tempat tersimpan
    hal.goto(f"{URL}/perumahan/garden-mansion")
    cek("galeri foto di rincian", hal.locator("figure img").count() >= 3, str(hal.locator("figure img").count()))
    expect(hal.get_by_text("Dari sini ke tempat-tempatmu")).to_be_visible()
    hal.wait_for_function("() => !document.body.innerText.includes('menghitung…')", timeout=30000)
    teks = hal.locator("#judul-tempatku").locator("..").inner_text()
    cek("waktu ke tempat tersimpan", "menit" in teks, teks[:200].replace("\n", " | "))
    cek("baris jalan raya utama dan banjir", hal.get_by_text("Jalan raya utama").count() > 0 and hal.get_by_text("Bahaya banjir:").count() > 0)
    hal.screenshot(path=f"{OUT}/4-rincian.png", full_page=True)

    # Mode uji tetap tiga tingkat, tanpa kriteria baru
    hal.goto(f"{URL}/cari")
    hal.evaluate("() => sessionStorage.setItem('cari-rumah:uji:v1', JSON.stringify({tahap: 'pengaturan'}))")
    hal.reload()
    hal.wait_for_selector("text=Rumah yang cocok")
    cek("mode uji memakai tiga tingkat", hal.get_by_role("button", name="Paling penting").count() >= 5)
    cek("mode uji tanpa nomor", hal.get_by_role("button", name="Dekat sekolah: pilih sebagai nomor 1").count() == 0)
    hal.get_by_text("Tambah hal lain").click()
    cek("mode uji tanpa kriteria banjir", hal.get_by_text("Tidak rawan banjir").count() == 0)
    hal.screenshot(path=f"{OUT}/5-uji.png")

    # Ponsel
    hp = b.new_page(viewport={"width": 390, "height": 844})
    hp.goto(f"{URL}/cari")
    hp.wait_for_selector("text=Rumah yang cocok")
    lebar = hp.evaluate("() => document.documentElement.scrollWidth")
    cek("ponsel tanpa gulir mendatar", lebar <= 390, str(lebar))
    hp.screenshot(path=f"{OUT}/6-ponsel.png", full_page=False)
    b.close()

print(f"\n{sum(h[1] for h in hasil)}/{len(hasil)} lolos")
