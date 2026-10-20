# -*- coding: utf-8 -*-
"""
buat-titik-sekitar.py — Titik OSM untuk menilai perumahan yang ditambah atau dipindah admin.

84 perumahan penelitian mendapat nilai kriteria tambahan dari skrip enrich di folder induk.
Perumahan dari panel admin dinilai di server saat disimpan, dengan cara yang sama:

  jalan     ruas trunk/primary/secondary, cache_banjir_jalan.json (enrich_banjir_jalan.py)
  ibadah    tempat ibadah per agama, pengujian_metode/cache_ibadah_osm.json, dikelompokkan
            dengan aturan enrich_ibadah_agama.py
  angkutan, kampus, spbu
            kueri OSM yang sama dengan enrich_kriteria_lain.py, tetapi untuk seluruh kotak
            Kabupaten Mojokerto. Cache lama hanya mencakup sebaran 84 perumahan ±6 km,
            sedangkan admin boleh menaruh titik di mana saja di kabupaten.

Keluaran src/data/titik-sekitar.json (hanya dibaca di server). Cache kueri OSM di
cache_titik_sekitar.json pada folder induk.

    python skrip/buat-titik-sekitar.py
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import requests

DIR = Path(__file__).resolve().parent
AKAR = DIR.parent
INDUK = AKAR.parent
TUJUAN = AKAR / "src" / "data" / "titik-sekitar.json"
CACHE = INDUK / "cache_titik_sekitar.json"
CACHE_JALAN = INDUK / "cache_banjir_jalan.json"
CACHE_IBADAH = INDUK / "pengujian_metode" / "cache_ibadah_osm.json"

# BATAS di src/lib/perubahan.ts (lintang −7,85 s.d. −7,3; bujur 112,3 s.d. 112,8) ditambah 0,05°,
# supaya titik di tepi kabupaten tetap menemukan fasilitas terdekat yang sebenarnya.
KOTAK = (-7.90, 112.25, -7.25, 112.85)
OSM = {
    "spbu": '["amenity"="fuel"]',
    "angkutan": '["railway"~"^(station|halt)$"]',
    "terminal": '["amenity"="bus_station"]',
    "kampus": '["amenity"~"^(university|college)$"]',
}
UA = {"User-Agent": "skripsi-rumah-subsidi-mojokerto/2.0 (analisis akademik)"}

cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}


def overpass(nama: str, filter_: str) -> list:
    if nama in cache:
        return cache[nama]
    s, w, n, e = KOTAK
    q = f"[out:json][timeout:180];(node{filter_}({s},{w},{n},{e});way{filter_}({s},{w},{n},{e}););out center;"
    for coba in range(6):
        url = ("https://maps.mail.ru/osm/tools/overpass/api/interpreter",
               "https://overpass-api.de/api/interpreter")[coba % 2]
        try:
            r = requests.post(url, data={"data": q}, headers=UA, timeout=240)
            if r.status_code == 200:
                break
            print("  overpass", nama, r.status_code)
        except requests.RequestException as e:
            print("  overpass", nama, e)
        time.sleep(10)
    else:
        raise SystemExit(f"Overpass tidak menjawab untuk {nama}")
    titik = []
    for el in r.json()["elements"]:
        lat = el.get("lat", el.get("center", {}).get("lat"))
        lon = el.get("lon", el.get("center", {}).get("lon"))
        if lat is not None:
            titik.append([round(lat, 6), round(lon, 6), el.get("tags", {}).get("name", "")])
    cache[nama] = titik
    CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    return titik


def dalam(lat: float, lon: float) -> bool:
    s, w, n, e = KOTAK
    return s <= lat <= n and w <= lon <= e


def jalankan() -> None:
    titik = {n: overpass(n, q) for n, q in OSM.items()}
    titik["angkutan"] = titik["angkutan"] + titik.pop("terminal")

    ruas = [
        {"nama": r["nama"], "titik": [[round(a, 5), round(b, 5)] for a, b in r["titik"]]}
        for r in json.loads(CACHE_JALAN.read_text(encoding="utf-8"))["jalan"]
        if any(dalam(a, b) for a, b in r["titik"])
    ]

    sys.path.insert(0, str(INDUK))
    from enrich_ibadah_agama import K, agama, koordinat  # aturan pengelompokan yang sama

    ibadah = {a: [] for a in K}
    for e in json.loads(CACHE_IBADAH.read_text(encoding="utf-8"))["elements"]:
        for a in agama(e.get("tags") or {}):
            lat, lon = koordinat(e)
            ibadah[a].append([round(lat, 6), round(lon, 6), e["tags"].get("name", "")])

    TUJUAN.write_text(
        json.dumps({"kotak": KOTAK, **titik, "jalan": ruas, "ibadah": ibadah, "kandidatIbadah": K},
                   ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print({k: len(v) for k, v in titik.items()}, "ruas", len(ruas),
          "ibadah", {a: len(v) for a, v in ibadah.items()})
    print(f"{TUJUAN.relative_to(AKAR)}: {TUJUAN.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    jalankan()
