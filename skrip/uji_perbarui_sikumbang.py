"""Uji tombol "Perbarui data dari SiKumbang" di panel admin, hanya langkah PERIKSA (tidak menyimpan).

  python uji_perbarui_sikumbang.py <url>            jalur peramban (normal)
  python uji_perbarui_sikumbang.py <url> server     SiKumbang diblokir di peramban -> jalur server

Kata sandi admin dibaca dari .env.local. Tombol "Simpan data terbaru ini" tidak pernah diklik.
"""
import json, re, sys, os
from playwright.sync_api import sync_playwright

URL = sys.argv[1].rstrip("/")
PAKSA_SERVER = len(sys.argv) > 2 and sys.argv[2] == "server"
env = open(os.path.join(os.path.dirname(__file__), "..", ".env.local"), encoding="utf-8").read()
nama = re.search(r"^ADMIN_USERNAME=(\S+)", env, re.M).group(1)
sandi = re.search(r"^ADMIN_PASSWORD=(\S+)", env, re.M).group(1)
hasil = []
def cek(n, ok, info=""):
    hasil.append(ok); print(("LOLOS " if ok else "GAGAL ") + n + (" | " + info if info else ""))

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    pg = b.new_page(viewport={"width": 1366, "height": 860})
    err = []; pg.on("pageerror", lambda e: err.append(str(e)))
    kiriman = []
    pg.on("request", lambda r: r.url.endswith("/api/admin/sikumbang") and kiriman.append(json.loads(r.post_data or "{}")))
    if PAKSA_SERVER:
        pg.route(re.compile(r"sikumbang\.tapera\.go\.id"), lambda r: r.abort())
    pg.goto(URL + "/admin/login", wait_until="networkidle")
    pg.wait_for_timeout(1500)  # tunggu React aktif, supaya form tidak terkirim sebagai GET biasa
    pg.locator("input[name=nama]").fill(nama)
    pg.locator("input[name=sandi]").fill(sandi)
    pg.locator("form button[type=submit]").click()
    pg.wait_for_url(re.compile(r"/admin(?!/login)"), timeout=30000)
    pg.goto(URL + "/admin/perumahan", wait_until="networkidle")
    pg.wait_for_timeout(1500)
    pg.get_by_role("button", name="Perbarui data dari SiKumbang").click()
    pg.wait_for_selector("text=Mengambil dari SiKumbang", timeout=10000)
    pg.wait_for_selector("text=/perumahan ditemukan di SiKumbang|tidak bisa dihubungi|gagal|tidak lengkap/", timeout=int(os.environ.get("BATAS", "90000")))
    teks = pg.locator("section", has_text="Data SiKumbang Tapera").first.inner_text()
    baris = [x for x in teks.splitlines() if "ditemukan" in x or "dihubungi" in x or "gagal" in x]
    cek("hasil periksa tampil", any("ditemukan di SiKumbang" in x for x in baris), " / ".join(baris)[:200])
    m = re.search(r"(\d+) dari (\d+) perumahan ditemukan", teks)
    cek("sebagian besar perumahan ditemukan", bool(m) and int(m.group(1)) >= 80, m.group(0) if m else "")
    k = kiriman[0] if kiriman else {}
    if PAKSA_SERVER:
        cek("jalur server dipakai (tanpa daftar dari peramban)", k.get("coba") is True and "mentah" not in k)
    else:
        cek("jalur peramban dipakai (daftar ikut dikirim)", k.get("coba") is True and len(k.get("mentah") or []) >= 100,
            f"{len(k.get('mentah') or [])} lokasi")
    cek("tidak ada yang tersimpan", "Tersimpan." not in teks)
    cek("tombol simpan muncul tapi tidak diklik", pg.get_by_role("button", name="Simpan data terbaru ini").count() == 1)
    cek("tanpa error JS", not err, "; ".join(err))
    b.close()
print(f"{sum(hasil)}/{len(hasil)} lolos")
