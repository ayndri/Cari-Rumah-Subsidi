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

    # 4. Tingkat dan urutan per baris
    baris = lambda nama: hal.locator("#judul-kepentingan").locator("..").locator("li", has_text=nama)
    ringkasan = lambda: hal.get_by_text("Urutanmu:").locator("..").inner_text()
    baris("Dekat sekolah").get_by_role("button", name="Paling penting").click()
    baris("Tanahnya luas").get_by_role("button", name="Paling penting").click()
    cek("dua paling penting tetap berurutan", "1. dekat sekolah" in ringkasan() and "2. tanahnya luas" in ringkasan(), ringkasan()[:120])
    hal.get_by_label("Urutan Tanahnya luas").select_option("1")
    cek("urutan bisa diganti", "1. tanahnya luas" in ringkasan() and "2. dekat sekolah" in ringkasan(), ringkasan()[:120])
    baris("Dekat pasar").get_by_role("button", name="Penting", exact=True).click()
    cek("penting di belakang paling penting", "3. dekat pasar" in ringkasan())
    cek("nomor penting dibatasi kelompoknya", hal.get_by_label("Urutan Dekat pasar").is_disabled())
    teratas2 = hal.locator("article").first.inner_text().split("\n")
    cek("daftar berubah setelah memilih", "Garden Mansion" not in " ".join(teratas2[:4]), teratas2[:4])

    # 2. Kriteria tambahan lewat daftar pilihan
    cek("kriteria tambahan tidak langsung tampil", baris("Tidak rawan banjir").count() == 0)
    hal.get_by_label("Tambah kriteria lain").select_option(label="Tidak rawan banjir")
    cek("kriteria tambahan muncul sebagai penting", "4. tidak rawan banjir" in ringkasan(), ringkasan()[:160])
    baris("Tidak rawan banjir").get_by_role("button", name="Paling penting").click()
    hal.get_by_label("Urutan Tidak rawan banjir").select_option("1")
    cek("kriteria tambahan bisa jadi nomor 1", ringkasan().split("Urutanmu:")[1].strip().startswith("1. tidak rawan banjir"), ringkasan()[:160])
    pilihan = hal.get_by_label("Tambah kriteria lain")
    cek("daftar kriteria berkelompok", pilihan.locator("optgroup").count() == 3, str(pilihan.locator("optgroup").count()))
    cek("kriteria dari data rumah tersedia", all(pilihan.locator("option", has_text=n).count() == 1 for n in
        ["Harganya lebih murah", "Masih banyak unit subsidi ditawarkan", "Dekat stasiun atau terminal", "Dekat SPBU"]))
    pilihan.select_option(label="Harganya lebih murah")
    cek("kriteria harga terpakai", "harganya lebih murah" in ringkasan() and hal.locator("article").first.get_by_text("Harga", exact=True).count() > 0)
    hal.get_by_role("button", name="Hapus kriteria Harganya lebih murah").click()
    hal.get_by_label("Kecamatan").select_option("Dawarblandong")
    mati = hal.get_by_label("Tambah kriteria lain").locator("option[disabled]").all_inner_texts()
    cek("kriteria yang sama semua dimatikan per kecamatan", any("sama semua" in t for t in mati), str(mati)[:160])
    hal.get_by_label("Kecamatan").select_option("Semua Kecamatan")
    hal.get_by_label("Tambah kriteria lain").select_option(label="Dekat jalan raya utama")
    cek("kriteria jalan raya terpakai", "5. dekat jalan raya utama" in ringkasan(), ringkasan()[:200])
    cek("kartu menampilkan bahaya banjir", hal.locator("article").first.get_by_text("Bahaya banjir").count() > 0)
    cek("kartu teratas punya foto", hal.locator("article").first.locator("img").count() > 0)
    hal.screenshot(path=f"{OUT}/2-nomor.png")
    baris("Dekat jalan raya utama").get_by_role("button", name="Hapus kriteria Dekat jalan raya utama").click()
    cek("kriteria tambahan bisa dihapus", baris("Dekat jalan raya utama").count() == 0 and "jalan raya" not in ringkasan())

    # 3. Semua tidak penting: kembali ke bobot AHP
    hal.get_by_role("button", name="Ulangi dari awal").click()
    for nama in ["Rumahnya luas", "Tanahnya luas", "Dekat sekolah", "Dekat pasar", "Dekat fasilitas kesehatan"]:
        baris(nama).get_by_role("button", name="Tidak penting").click()
    cek("semua tidak penting tetap ada daftar AHP",
        hal.get_by_text("Semua kamu tandai tidak penting").is_visible() and "Garden Mansion" in hal.locator("article").first.inner_text())

    # 1. Pilih tempat kerja di peta, dari barisnya sendiri (bukan bilah atas)
    cek("tidak ada isian tempat kerja di bilah atas", hal.locator("#tempat-kerja").count() == 0)
    hal.get_by_label("Tambah kriteria lain").select_option(label="Dekat tempat kerja")
    cek("baris tempat kerja minta lokasi", "Pilih lokasinya dulu" in baris("Dekat tempat kerja").inner_text())
    baris("Dekat tempat kerja").get_by_role("button", name="Pilih lokasi tempat kerjamu →").click()
    jendela = hal.locator("dialog[open]")
    expect(jendela.get_by_role("heading", name="Lokasi tempat kerjamu")).to_be_visible()
    cek("tombol pakai mati sebelum memilih", jendela.get_by_role("button", name="Pakai lokasi ini").is_disabled())
    jendela.locator("input[type=search]").fill("stasiun mojokerto")
    jendela.locator("[role=option]").first.wait_for(timeout=15000)
    saran = jendela.locator("[role=option]").first.inner_text()
    cek("hasil cari menyebut jenisnya", "·" in saran, saran.replace("\n", " | ")[:120])
    jendela.locator("[role=option]").first.click()
    cek("hasil cari tampil di peta jendela", jendela.locator(".leaflet-marker-icon").count() == 1)
    peta = jendela.locator(".leaflet-container")
    kotak = peta.bounding_box()
    hal.mouse.click(kotak["x"] + kotak["width"] * 0.6, kotak["y"] + kotak["height"] * 0.6)
    hal.wait_for_function("() => !document.querySelector('dialog[open]').innerText.includes('Mencari nama jalannya')", timeout=15000)
    cek("ketuk peta memindahkan titik", "Pakai lokasi ini" in jendela.inner_text() and jendela.get_by_role("button", name="Pakai lokasi ini").is_enabled())
    hal.screenshot(path=f"{OUT}/3a-jendela.png")
    jendela.get_by_role("button", name="Pakai lokasi ini").click()
    hal.wait_for_selector("text=Ganti lokasi", timeout=15000)
    hal.wait_for_function("() => !document.body.innerText.includes('menghitung waktu tempuh dari 84')", timeout=30000)
    nama_titik = baris("Dekat tempat kerja").inner_text()
    cek("tempat kerja dari jendela lokasi", "Ganti lokasi" in nama_titik
        and baris("Dekat tempat kerja").get_by_role("button", name="Penting", exact=True).get_attribute("aria-pressed") == "true", nama_titik[:120].replace("\n", " | "))
    tersimpan = hal.evaluate("() => JSON.parse(localStorage.getItem('cari-rumah:tempat:v1') || '[]')")
    cek("tempat tersimpan di riwayat", len(tersimpan) == 1 and tersimpan[0]["dari"] == "peta", str(tersimpan)[:150])
    hal.screenshot(path=f"{OUT}/3-peta.png")

    # Sekolah tertentu sebagai pengganti sekolah terdekat
    baris("Dekat sekolah").get_by_role("button", name="Pilih sekolah tertentu").click()
    jendela = hal.locator("dialog[open]")
    jendela.locator("input[type=search]").fill("SMP Negeri 1 Mojosari")
    jendela.locator("[role=option]").first.wait_for(timeout=15000)
    jendela.locator("[role=option]").first.click()
    nama_sekolah = jendela.locator("p.text-sm.font-medium").last.inner_text()
    jendela.get_by_role("button", name="Pakai lokasi ini").click()
    hal.wait_for_function("() => !document.querySelector('#judul-kepentingan').parentElement.innerText.includes('menghitung')", timeout=30000)
    if baris("Dekat sekolah").get_by_role("button", name="Penting", exact=True).get_attribute("aria-pressed") != "true":
        baris("Dekat sekolah").get_by_role("button", name="Paling penting").click()
    cek("sekolah pilihan tampil di baris", nama_sekolah in baris("Dekat sekolah").inner_text(), nama_sekolah)
    cek("kartu memakai sekolah pilihan", hal.locator("article").first.get_by_text(nama_sekolah).count() > 0)
    baris("Dekat sekolah").get_by_role("button", name="Pakai sekolah terdekat").click()
    cek("kembali ke sekolah terdekat", "Ke sekolah terdekat" in baris("Dekat sekolah").inner_text())

    # 5. Rincian: foto dan waktu ke tempat tersimpan
    hal.goto(f"{URL}/perumahan/garden-mansion")
    cek("galeri foto di rincian", hal.locator("figure img").count() >= 3, str(hal.locator("figure img").count()))
    expect(hal.get_by_text("Dari sini ke tempat-tempatmu")).to_be_visible()
    hal.wait_for_function("() => !document.body.innerText.includes('menghitung…')", timeout=30000)
    teks = hal.locator("#judul-tempatku").locator("..").inner_text()
    cek("waktu ke tempat tersimpan", "menit" in teks, teks[:200].replace("\n", " | "))
    cek("baris jalan raya utama dan banjir", hal.get_by_text("Jalan raya utama").count() > 0 and hal.get_by_text("Bahaya banjir:").count() > 0)
    hal.get_by_role("button", name="+ Tambah tempat").click()
    jendela = hal.locator("dialog[open]")
    jendela.locator("input[type=search]").fill("hotel mojokerto")
    jendela.locator("[role=option]").first.wait_for(timeout=15000)
    jendela.locator("[role=option]").first.click()
    jendela.get_by_role("button", name="Pakai lokasi ini").click()
    hal.wait_for_function("() => !document.body.innerText.includes('menghitung…')", timeout=30000)
    jumlah = hal.locator("#judul-tempatku").locator("..").locator("li").count()
    cek("tambah tempat lewat jendela di rincian (tempat kerja, sekolah, hotel)", jumlah == 3, str(jumlah))
    hal.screenshot(path=f"{OUT}/4-rincian.png", full_page=True)

    # Mode uji tetap tiga tingkat, tanpa kriteria baru
    hal.goto(f"{URL}/cari")
    hal.evaluate("() => sessionStorage.setItem('cari-rumah:uji:v1', JSON.stringify({tahap: 'pengaturan'}))")
    hal.reload()
    hal.wait_for_selector("text=Rumah yang cocok")
    cek("mode uji memakai tiga tingkat", hal.get_by_role("button", name="Paling penting").count() >= 5)
    cek("mode uji tetap punya isian tempat kerja di bilah atas", hal.locator("#tempat-kerja").count() == 1)
    cek("mode uji tanpa urutan", hal.get_by_label("Tambah kriteria lain").count() == 0 and hal.locator("select[aria-label^=Urutan]").count() == 0)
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
