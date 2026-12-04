"""Uji daftar "Perumahan subsidi baru di SiKumbang" dan tombol Tambahkan, TANPA menyimpan apa pun.

  python uji_perumahan_baru.py <url>

Klik Perbarui (periksa saja), pastikan daftar perumahan baru muncul, klik Tambahkan pada yang
pertama, pastikan formulir terisi sesuai SiKumbang, lalu tekan Simpan dengan POST ke
/api/admin/perumahan DICEGAT di peramban. Tombol "Simpan data terbaru ini" tidak diklik.
"""
import json, re, sys, os
from playwright.sync_api import sync_playwright

URL = sys.argv[1].rstrip("/")
env = open(os.path.join(os.path.dirname(__file__), "..", ".env.local"), encoding="utf-8").read()
nama = re.search(r"^ADMIN_USERNAME=(\S+)", env, re.M).group(1)
sandi = re.search(r"^ADMIN_PASSWORD=(\S+)", env, re.M).group(1)
hasil = []
def cek(n, ok, info=""):
    hasil.append(ok); print(("LOLOS " if ok else "GAGAL ") + n + (" | " + info if info else ""))

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    pg = b.new_page(viewport={"width": 1366, "height": 900})
    err = []; pg.on("pageerror", lambda e: err.append(str(e)))
    jawab = {}
    pg.on("response", lambda r: r.url.endswith("/api/admin/sikumbang") and r.ok and jawab.update(r.json()))
    pg.goto(URL + "/admin/login", wait_until="networkidle"); pg.wait_for_timeout(1500)
    pg.locator("input[name=nama]").fill(nama); pg.locator("input[name=sandi]").fill(sandi)
    pg.locator("form button[type=submit]").click()
    pg.wait_for_url(re.compile(r"/admin(?!/login)"), timeout=30000)
    pg.goto(URL + "/admin/perumahan", wait_until="networkidle"); pg.wait_for_timeout(1500)

    pg.get_by_role("button", name="Perbarui data dari SiKumbang").click()
    pg.wait_for_selector("text=/perumahan ditemukan di SiKumbang/", timeout=90000)
    baru = jawab.get("baru", [])
    teks = pg.locator("section", has_text="Data SiKumbang Tapera").first.inner_text()
    m = re.search(r"Perumahan subsidi baru di SiKumbang: (\d+)", teks)
    cek("daftar perumahan baru tampil", bool(m) and int(m.group(1)) == len(baru) > 0, m.group(0) if m else "")
    cek("semua kandidat aktif-subsidi tanpa masalah", all(k["masalah"] is None for k in baru),
        "; ".join(k["nama"] for k in baru))

    tangkap = []
    def cegat(route):
        if route.request.method == "POST":
            tangkap.append(json.loads(route.request.post_data or "{}"))
            route.fulfill(status=400, content_type="application/json", body=json.dumps({"pesan": "UJI: dicegat, tidak disimpan."}))
        else:
            route.continue_()
    pg.route("**/api/admin/perumahan", cegat)

    k = baru[0]
    pg.locator("section", has_text="Data SiKumbang Tapera").get_by_role("button", name="Tambahkan").first.click()
    pg.wait_for_selector("dialog[open]", timeout=10000)
    nilai = {f: pg.locator(f"#f-{f}").input_value() for f in
             ["nama", "developer", "desa", "harga", "luasBangunan", "luasLahan", "latitude", "longitude", "kodeSikumbang"]}
    nilai["kecamatan"] = pg.locator("#f-kecamatan").input_value()
    koma = lambda x: str(x).replace(".", ",")
    harap = {"nama": k["nama"], "kecamatan": k["kecamatan"], "harga": str(round(k["harga"])),
             "luasBangunan": koma(k["luasBangunan"]), "luasLahan": koma(k["luasLahan"]),
             "latitude": koma(k["latitude"]), "longitude": koma(k["longitude"]), "kodeSikumbang": k["kode"]}
    beda = {f: (nilai[f], v) for f, v in harap.items() if nilai[f] != v}
    cek("formulir terisi sesuai SiKumbang", not beda, k["nama"] if not beda else str(beda))

    pg.locator("dialog form button[type=submit]").click()
    pg.wait_for_selector("text=UJI: dicegat", timeout=30000)
    kirim = tangkap[0] if tangkap else {}
    cek("kiriman membawa lokasi SiKumbang tanpa mencari ulang", (kirim.get("sikumbang") or {}).get("idLokasi") == k["kode"])
    cek("kiriman memakai nilai formulir", kirim.get("kodeSikumbang") == k["kode"] and kirim.get("kecamatan") == k["kecamatan"])
    pg.unroute("**/api/admin/perumahan")
    pg.goto(URL + "/admin/perumahan", wait_until="networkidle")
    ringkas = pg.locator("h1", has_text="Kelola Data Perumahan").locator("xpath=following-sibling::p").first.inner_text()
    cek("tidak ada yang tersimpan (jumlah perumahan aktif tetap)", ringkas.startswith("84 perumahan aktif"), ringkas[:40])
    cek("tanpa error JS", not err, "; ".join(err))
    b.close()
print(f"{sum(hasil)}/{len(hasil)} lolos")
