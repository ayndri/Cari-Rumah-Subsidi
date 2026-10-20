"""Uji halaman /bandingkan (bobot AHP dari perbandingan berpasangan pengguna, 20 Okt 2026).

Pakai: python skrip/uji_bandingkan.py [folder_tangkapan] [url]

Bobot yang tampil dibandingkan dengan perhitungan ulang di skrip ini memakai rumus yang sama
dengan hitung_ahp_dari_gform.py (rata-rata geometrik baris, CR = CI / RI).
"""
import math
import re
import sys
import time

from playwright.sync_api import sync_playwright

URL = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:3123"
OUT = sys.argv[1] if len(sys.argv) > 1 else "."
RI = [0, 0, 0, 0.58, 0.9, 1.12, 1.24, 1.32]
hasil = []

INTI = ["Rumahnya luas", "Tanahnya luas", "Dekat sekolah", "Dekat pasar", "Dekat fasilitas kesehatan"]


def cek(nama, syarat, info=""):
    hasil.append((nama, bool(syarat), info))
    print(("LOLOS " if syarat else "GAGAL ") + nama, info)


def ahp(n, jawaban):
    """jawaban: {(i, j): nilai bertanda} untuk i < j. Mengembalikan bobot dan CR."""
    m = [[1.0] * n for _ in range(n)]
    for (i, j), v in jawaban.items():
        x = float(v) if v > 0 else 1 / -v
        m[i][j], m[j][i] = x, 1 / x
    gm = [math.prod(r) ** (1 / n) for r in m]
    w = [x / sum(gm) for x in gm]
    aw = [sum(m[i][j] * w[j] for j in range(n)) for i in range(n)]
    lm = sum(aw[i] / w[i] for i in range(n)) / n
    return w, ((lm - n) / (n - 1)) / RI[n] if n > 2 else 0


with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    hal = b.new_page(viewport={"width": 1440, "height": 1000})
    hal.on("dialog", lambda d: d.accept())  # konfirmasi hapus jawaban / ulangi dari awal
    for _ in range(30):
        try:
            hal.goto(f"{URL}/bandingkan", timeout=5000)
            break
        except Exception:
            time.sleep(1)
    hal.evaluate("() => { sessionStorage.clear(); }")
    hal.reload()
    hal.wait_for_selector("text=Rumah yang cocok")
    kartu = hal.locator("section[aria-labelledby=judul-banding]")
    panel = hal.locator("section[aria-labelledby=judul-pilih-banding]")

    def progres():
        return re.search(r"(\d+) dari (\d+) dijawab", kartu.inner_text()).groups()

    def jawab(a, b_, nilai):
        """Menjawab pertanyaan yang sedang tampil (pasangan a, b_) lewat baris skala 4-3-2-1-2-3-4.
        nilai: 1, atau +-3/5/7 (positif = a lebih penting)."""
        teks = kartu.inner_text()
        assert a in teks and b_ in teks, (a, b_, teks[:200])
        if nilai == 1:
            kartu.get_by_role("button", name="Sama penting", exact=True).click()
            return
        arti = {3: "sedikit", 5: "lebih", 7: "jauh"}[abs(nilai)]
        kartu.get_by_role("button", name=f"{a if nilai > 0 else b_} {arti} lebih penting", exact=True).click()

    def ringkasan_bobot():
        baris = hal.locator("p", has_text="Bobot dari perbandinganmu").inner_text()
        return {m.group(1).strip(): int(m.group(2)) for m in re.finditer(r"([a-z ²]+?) (\d+)%", baris.split(":", 1)[1])}

    # 1. Keadaan awal: lima kriteria inti, sepuluh pertanyaan, daftar sudah tampil
    cek("awal lima kriteria = 10 pertanyaan", progres() == ("0", "10") and "5 hal = 10 pertanyaan" in panel.inner_text(),
        str(progres()))
    cek("daftar rekomendasi sudah tampil sebelum menjawab", hal.locator("article").count() >= 5)
    cek("tautan ke cara urutan", hal.get_by_role("link", name="Cukup urutkan saja →").count() == 1)
    cek("arahan cara memakai tampil", "Cara memakai halaman ini" in panel.inner_text())

    # 2. Semua sama penting: bobot rata 20%, CR 0
    for i in range(5):
        for j in range(i + 1, 5):
            jawab(INTI[i], INTI[j], 1)
    rb = ringkasan_bobot()
    cek("semua sama penting = bobot rata", progres() == ("10", "10") and set(rb.values()) == {20}, str(rb))
    cek("semua sama penting konsisten", "Jawabanmu konsisten" in hal.locator("section[aria-labelledby=judul-bobot-banding]").inner_text())

    # 3. Jawaban bertingkat: bobot sama dengan perhitungan ulang
    kartu.locator("summary").click()
    kartu.get_by_role("button", name="Hapus semua jawaban").click()
    cek("hapus semua jawaban", progres() == ("0", "10"))
    peringkat = [4, 1, 0, 2, 3]  # faskes > tanah > rumah > sekolah > pasar
    pos = {k: r for r, k in enumerate(peringkat)}
    jw = {}
    for i in range(5):
        for j in range(i + 1, 5):
            selisih = pos[j] - pos[i]
            v = {1: 3, 2: 5}.get(abs(selisih), 7) * (1 if selisih > 0 else -1)
            jawab(INTI[i], INTI[j], v)
            jw[(i, j)] = v
    w, cr = ahp(5, jw)
    harap = {INTI[i].lower(): round(w[i] * 100) for i in range(5)}
    rb = ringkasan_bobot()
    cek("bobot sama dengan rumus AHP kuesioner", rb == harap, f"tampil {rb} harap {harap}")
    teks_cr = hal.locator("section[aria-labelledby=judul-bobot-banding]").inner_text()
    cek("CR tampil sesuai hitungan", f"{cr:.3f}".replace(".", ",") in teks_cr, f"CR {cr:.4f}")
    teratas = hal.locator("article").first.inner_text()
    hal.screenshot(path=f"{OUT}/b1-bandingkan.png")

    # 4. Tersimpan saat dimuat ulang
    hal.reload()
    hal.wait_for_selector("text=Rumah yang cocok")
    cek("jawaban tersimpan setelah dimuat ulang", progres() == ("10", "10") and ringkasan_bobot() == harap)

    # 5. Dinamis: lepas dua kriteria (3 tersisa), lalu jawaban saling bertentangan
    def pakai(nama, ya):
        if ya:
            panel.locator("select").last.select_option(label=nama)
        else:
            panel.get_by_role("button", name=f"Hapus {nama}", exact=True).click()

    pakai("Dekat pasar", False)
    pakai("Dekat fasilitas kesehatan", False)
    cek("tiga kriteria = 3 pertanyaan, jawaban lama tetap", progres() == ("3", "3"), str(progres()))
    kartu.locator("summary").click() if not kartu.locator("details[open]").count() else None
    kartu.get_by_role("button", name=re.compile("^Rumahnya luas vs Tanahnya luas")).click()
    jawab("Rumahnya luas", "Tanahnya luas", 7)
    kartu.get_by_role("button", name=re.compile("^Rumahnya luas vs Dekat sekolah")).click()
    jawab("Rumahnya luas", "Dekat sekolah", -7)
    kartu.get_by_role("button", name=re.compile("^Tanahnya luas vs Dekat sekolah")).click()
    jawab("Tanahnya luas", "Dekat sekolah", 7)
    teks_cr = hal.locator("section[aria-labelledby=judul-bobot-banding]").inner_text()
    cek("jawaban bertentangan: CR di atas 0,1", "di atas batas 0,1" in teks_cr, teks_cr[-160:].replace("\n", " "))
    cr_awal = float(re.search(r"\(CR\) (\d+,\d+)", teks_cr).group(1).replace(",", "."))
    cek("saran jawaban tampil", "Saran:" in teks_cr and hal.get_by_role("button", name="Pakai saran ini").count() == 1)
    hal.get_by_role("button", name="Pakai saran ini").click()
    teks_cr = hal.locator("section[aria-labelledby=judul-bobot-banding]").inner_text()
    cr_baru = float(re.search(r"\(CR\) (\d+,\d+)", teks_cr).group(1).replace(",", "."))
    cek("pakai saran menurunkan CR", cr_baru < cr_awal, f"{cr_awal} -> {cr_baru}")
    # kembalikan jawaban yang saling bertentangan untuk langkah berikutnya
    kartu.get_by_role("button", name=re.compile("^Rumahnya luas vs Tanahnya luas")).click()
    jawab("Rumahnya luas", "Tanahnya luas", 7)
    kartu.get_by_role("button", name=re.compile("^Rumahnya luas vs Dekat sekolah")).click()
    jawab("Rumahnya luas", "Dekat sekolah", -7)
    kartu.get_by_role("button", name=re.compile("^Tanahnya luas vs Dekat sekolah")).click()
    jawab("Tanahnya luas", "Dekat sekolah", 7)
    cek("tetap ada rekomendasi walau tidak konsisten", hal.locator("article").count() >= 3)

    # 6. Batas dua: kriteria terakhir tidak bisa dilepas
    pakai("Dekat sekolah", False)
    cek("paling sedikit dua kriteria", panel.get_by_role("button", name="Hapus Tanahnya luas", exact=True).is_disabled())

    # 7. Tambah kriteria tambahan: pertanyaan bertambah, jawaban lama dipakai lagi
    pakai("Dekat sekolah", True)
    pakai("Tidak rawan banjir", True)
    cek("kriteria tambahan menambah pertanyaan", progres() == ("3", "6"), str(progres()))

    # 8. Batas tujuh
    for nama in ("Dekat pasar", "Dekat fasilitas kesehatan"):
        pakai(nama, True)
    pakai("Dekat jalan raya utama", True)
    cek("tujuh kriteria = 21 pertanyaan", progres()[1] == "21", str(progres()))
    cek("kriteria kedelapan tidak bisa ditambah", panel.locator("select").last.is_disabled())

    # Hal dasar bisa dihapus lalu diganti hal lain
    pakai("Rumahnya luas", False)
    pakai("Dekat SPBU", True)
    cek("hal dasar bisa diganti hal tambahan", "Rumahnya luas" not in panel.locator("ul").first.inner_text()
        and "Dekat SPBU" in panel.locator("ul").first.inner_text() and progres()[1] == "21", str(progres()))

    # 9. Rincian kembali ke /bandingkan, dan /cari tetap memakai urutan
    hal.locator("article").first.get_by_role("link").first.click()
    hal.wait_for_url(re.compile("/perumahan/"))
    kembali = hal.get_by_role("link", name="← Kembali ke pencarian")
    kembali.wait_for()
    cek("rincian kembali ke /bandingkan", kembali.get_attribute("href") == "/bandingkan")
    hal.goto(f"{URL}/cari")
    hal.wait_for_selector("text=Rumah yang cocok")
    cek("/cari punya tautan ke /bandingkan",
        hal.get_by_role("link", name="Bandingkan sendiri tiap hal dua-dua (AHP) →").count() == 1)
    cek("/cari tetap memakai urutan", hal.get_by_text("Apa yang penting buat kamu?").count() == 1)

    # 9a. Ulangi dari awal: kembali ke lima hal dasar tanpa jawaban
    hal.goto(f"{URL}/bandingkan")
    hal.wait_for_selector("text=Rumah yang cocok")
    panel.get_by_role("button", name="Ulangi dari awal").click()
    cek("ulangi dari awal: lima hal, belum dijawab", progres() == ("0", "10") and "5 hal = 10 pertanyaan" in panel.inner_text(),
        str(progres()))
    cek("tombol ulangi hilang di keadaan awal", panel.get_by_role("button", name="Ulangi dari awal").count() == 0)

    # 9b. Kriteria tipe yang dicari (di /cari) dan daftar tipe di rincian
    hal.goto(f"{URL}/cari")
    hal.evaluate("() => sessionStorage.clear()")
    hal.reload()
    hal.wait_for_selector("text=Rumah yang cocok")
    hal.get_by_label("Tambah kriteria lain").select_option(label="Ada tipe yang kamu cari")
    baris_tipe = hal.locator("#judul-kepentingan").locator("..").locator("li", has_text="Ada tipe yang kamu cari")
    cek("kriteria tipe minta tipe dulu", "Pilih tipenya dulu" in baris_tipe.inner_text())
    baris_tipe.locator("select").select_option("36")
    hal.wait_for_function("() => document.body.innerText.includes('Urutanmu:')")
    teratas = hal.locator("article").first.inner_text()
    cek("tipe 36 dipakai, teratas punya tipe 36", "Tipe dicari" in teratas and "\nada" in teratas, teratas[:160].replace("\n", " | "))
    hal.goto(f"{URL}/perumahan/garden-mansion")
    teks = hal.locator("main").inner_text()
    cek("rincian menampilkan daftar tipe", "Tipe subsidi yang ditawarkan" in teks and "36/66" in teks and "36/72" in teks)

    # 10. Ponsel
    hp = b.new_page(viewport={"width": 390, "height": 844})
    hp.goto(f"{URL}/bandingkan")
    hp.wait_for_selector("text=Rumah yang cocok")
    lebar = hp.evaluate("() => document.documentElement.scrollWidth")
    cek("ponsel tanpa gulir mendatar", lebar <= 390, str(lebar))
    hp.screenshot(path=f"{OUT}/b2-ponsel.png", full_page=False)
    b.close()

print(f"\n{sum(h[1] for h in hasil)}/{len(hasil)} lolos")
