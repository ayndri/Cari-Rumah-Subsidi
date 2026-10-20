# -*- coding: utf-8 -*-
"""
ambil-foto.py — Mengambil foto perumahan dari SiKumbang Tapera untuk halaman website.

Sumbernya endpoint yang sama dengan scraper dataset (ajax/lokasi/search, kode wilayah 3516).
Tiap lokasi punya `foto` (foto kawasan dari pengembang) dan tiap tipe rumah punya `fotoTampak`
dan `fotoDenah`. Yang diambil hanya tampak dan denah SEMUA tipe subsidi, berikut nama tipenya.
Foto kawasan tidak dipakai lagi (20 Oktober 2026): isinya bebas diunggah pengembang dan sering
memotret rumah komersil di kawasan yang sama, misalnya rumah dua lantai, sehingga menyesatkan
di situs rumah subsidi.

Foto diperkecil ke lebar 1200 px dan disimpan sebagai WebP di public/foto/<id>/, daftarnya di
src/data/foto.json. Perumahan dicocokkan lewat kode_sikumbang (= idLokasi SiKumbang).

    python skrip/ambil-foto.py
"""
from __future__ import annotations

import csv
import io
import json
import time
from pathlib import Path

import requests
from PIL import Image

DIR = Path(__file__).resolve().parent
AKAR = DIR.parent
DATASET = AKAR.parent / "dataset_google_motor_mobil.csv"
PERUMAHAN = AKAR / "src" / "data" / "perumahan.json"
KELUAR_FOTO = AKAR / "public" / "foto"
KELUAR_JSON = AKAR / "src" / "data" / "foto.json"
BASE = "https://sikumbang.tapera.go.id"
LEBAR = 1200

SESI = requests.Session()
SESI.headers.update({"User-Agent": "Mozilla/5.0 (skripsi rumah subsidi Mojokerto)",
                     "X-Requested-With": "XMLHttpRequest", "Referer": f"{BASE}/"})


def semua_lokasi() -> dict[str, dict]:
    hasil, halaman = {}, 1
    while True:
        r = SESI.get(f"{BASE}/ajax/lokasi/search", timeout=60, params={
            "selectedSearch": "wilayah", "skalaPerumahan": "semua", "kodeWilayah": "3516",
            "sort": "terbaru", "searchBy": "nama-perumahan", "page": halaman, "limit": 18})
        r.raise_for_status()
        data = r.json().get("data") or []
        if not data:
            return hasil
        for item in data:
            hasil[item["idLokasi"]] = item
        halaman += 1
        time.sleep(1)


def url_penuh(p: str) -> str:
    return p if p.startswith("http") else BASE + p


def simpan_foto(url: str, tujuan: Path) -> bool:
    if tujuan.exists():
        return True
    try:
        r = SESI.get(url_penuh(url), timeout=60)
        r.raise_for_status()
        im = Image.open(io.BytesIO(r.content)).convert("RGB")
    except Exception as e:  # foto yang rusak atau hilang di SiKumbang dilewati saja
        print("   gagal", url, e)
        return False
    if im.width > LEBAR:
        im = im.resize((LEBAR, round(im.height * LEBAR / im.width)), Image.LANCZOS)
    tujuan.parent.mkdir(parents=True, exist_ok=True)
    im.save(tujuan, "WEBP", quality=72, method=6)
    time.sleep(0.3)
    return True


def main() -> None:
    with DATASET.open(encoding="utf-8-sig", newline="") as f:
        baris = list(csv.DictReader(f))
    web = json.loads(PERUMAHAN.read_text(encoding="utf-8"))
    assert len(baris) == len(web), "dataset dan perumahan.json tidak sejajar"
    for b, w in zip(baris, web):
        assert abs(float(b["latitude"]) - w["latitude"]) < 1e-6, (b["nama_perumahan"], w["id"])

    lokasi = semua_lokasi()
    print(f"{len(lokasi)} lokasi SiKumbang di Kabupaten Mojokerto")
    daftar: dict[str, list[dict]] = {}
    tanpa = []
    for b, w in zip(baris, web):
        item = lokasi.get(b["kode_sikumbang"])
        if not item:
            tanpa.append(w["nama"])
            continue
        # Semua tipe subsidi (Graha Bhinneka Central: Deluxe 1, 2, 3). Tampak lebih dulu supaya foto
        # pertama, yang dipakai kartu rekomendasi, selalu rumah subsidinya.
        tipe = [t for t in (item.get("tipeRumah") or []) if t.get("status") == "subsidi"]
        nama_tipe = lambda t: f"{(t.get('nama') or '').strip()} {t.get('luasBangunan', 0):g}/{t.get('luasTanah', 0):g}".strip()
        calon = [("tampak", t.get("fotoTampak"), nama_tipe(t)) for t in tipe]
        calon += [("denah", t.get("fotoDenah"), nama_tipe(t)) for t in tipe]
        foto, sudah = [], set()
        for jenis, url, nama in calon:
            if not url or url in sudah:
                continue
            sudah.add(url)
            berkas = KELUAR_FOTO / w["id"] / f"{len(foto) + 1}-{jenis}.webp"
            if simpan_foto(url, berkas):
                foto.append({"src": f"/foto/{w['id']}/{berkas.name}", "jenis": jenis, "tipe": nama})
        daftar[w["id"]] = foto
        print(f"{w['nama'][:40]:40s} {len(foto)} foto")
    KELUAR_JSON.write_text(json.dumps(daftar, indent=1, ensure_ascii=False), encoding="utf-8")
    ukuran = sum(p.stat().st_size for p in KELUAR_FOTO.rglob("*.webp")) / 1e6
    print(f"Selesai: {sum(1 for v in daftar.values() if v)} perumahan berfoto, {ukuran:.1f} MB")
    if tanpa:
        print("Tidak ditemukan di SiKumbang:", ", ".join(tanpa))


if __name__ == "__main__":
    main()
