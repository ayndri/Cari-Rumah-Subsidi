"""Uji kode SiKumbang di formulir Tambah perumahan TANPA menyimpan apa pun.

  python uji_tambah_sikumbang.py <url>

1. Lewat antarmuka: isi formulir dengan kode SiKumbang, permintaan POST ke /api/admin/perumahan
   DICEGAT di peramban (dijawab palsu), lalu diperiksa bahwa peramban sudah menemukan lokasinya
   dan ikut mengirimkannya. Basis data tidak tersentuh.
2. Langsung ke server: kode yang tidak ada (sikumbang: null) dan data yang tidak cocok dengan
   kodenya harus ditolak. Keduanya ditolak sebelum tahap menyimpan.
"""
import json, re, sys, os
from playwright.sync_api import sync_playwright

URL = sys.argv[1].rstrip("/")
KODE = "MJK1320152021T001"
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
    pg.goto(URL + "/admin/login", wait_until="networkidle"); pg.wait_for_timeout(1500)
    pg.locator("input[name=nama]").fill(nama); pg.locator("input[name=sandi]").fill(sandi)
    pg.locator("form button[type=submit]").click()
    pg.wait_for_url(re.compile(r"/admin(?!/login)"), timeout=30000)
    pg.goto(URL + "/admin/perumahan", wait_until="networkidle"); pg.wait_for_timeout(1500)

    # --- 1. antarmuka, POST dicegat
    tangkap = []
    def cegat(route):
        if route.request.method == "POST":
            tangkap.append(json.loads(route.request.post_data or "{}"))
            route.fulfill(status=400, content_type="application/json", body=json.dumps({"pesan": "UJI: dicegat, tidak disimpan."}))
        else:
            route.continue_()
    pg.route("**/api/admin/perumahan", cegat)
    pg.get_by_role("button", name="+ Tambah perumahan").click()
    isi = {"nama": "Uji otomatis jangan disimpan", "harga": "166000000", "luasBangunan": "30", "luasLahan": "60",
           "latitude": "-7,51384", "longitude": "112,46006", "kodeSikumbang": KODE}
    for k, v in isi.items():
        pg.locator(f"#f-{k}").fill(v)
    pg.locator("#f-kecamatan").select_option("Sooko")
    pg.locator("dialog form button[type=submit]").click()
    pg.wait_for_selector("text=UJI: dicegat", timeout=90000)
    k = tangkap[0] if tangkap else {}
    s = k.get("sikumbang") or {}
    cek("peramban menemukan kode dan ikut mengirim lokasinya", s.get("idLokasi") == KODE,
        f"{len(s.get('tipeRumah') or [])} tipe, {s.get('jumlahUnit')} unit")
    cek("kiriman hanya kolom yang dipakai", set(s) <= {"idLokasi", "namaPerumahan", "nama", "jumlahUnit", "tipeRumah", "aktivasi", "koordinatPerumahan", "kecamatan", "kelurahan", "pengembang"}, ",".join(s))
    pg.unroute("**/api/admin/perumahan")

    # --- 2. langsung ke server, ditolak sebelum menyimpan
    dasar = {"nama": "Uji otomatis jangan disimpan", "kecamatan": "Sooko", "harga": 166000000, "luasBangunan": 30,
             "luasLahan": 60, "latitude": -7.51384, "longitude": 112.46006}
    def post(badan):
        r = pg.request.post(URL + "/api/admin/perumahan", data=badan, timeout=90000)
        return r.status, r.json().get("pesan", "")
    st, ps = post({**dasar, "kodeSikumbang": "MJK9999999999T999", "sikumbang": None})
    cek("kode tidak ada ditolak", st == 400 and "tidak ditemukan" in ps, f"{st} {ps}")
    st, ps = post({**dasar, "kodeSikumbang": KODE, "sikumbang": {"idLokasi": "MJK1320152021T002"}})
    cek("data yang tidak cocok dengan kode ditolak", st == 400 and "tidak cocok" in ps, f"{st} {ps}")
    cek("tidak ada perumahan uji yang tersimpan",
        pg.goto(URL + "/admin/perumahan", wait_until="networkidle") and "Uji otomatis jangan disimpan" not in pg.content())
    cek("tanpa error JS", not err, "; ".join(err))
    b.close()
print(f"{sum(hasil)}/{len(hasil)} lolos")
