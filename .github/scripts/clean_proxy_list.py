#!/usr/bin/env python3
"""Bersihkan daftar proxy Arus: tes koneksi TCP tiap entri, buang yang mati.

- Membaca proxyList.txt (format IP,port,CC,Org) dan kvProxyList.json
  ({"CC": ["IP:port", ...]}), mengetes gabungan target uniknya.
- Target yang gagal dites ulang sekali; hanya yang gagal dua kali dibuang.
- Pengaman: bila yang hidup < 50% dari total (mis. jaringan runner bermasalah),
  skrip berhenti tanpa mengubah file apa pun.
- Hanya mengubah kedua file daftar; kode worker tidak disentuh.
"""
import concurrent.futures
import json
import socket
import sys

TIMEOUT = 4.0
WORKERS = 50


def tcp_alive(target):
    ip, _, port = target.rpartition(":")
    try:
        with socket.create_connection((ip, int(port)), timeout=TIMEOUT):
            return True
    except Exception:
        return False


def test_all(targets):
    alive = set()
    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as ex:
        for target, ok in zip(targets, ex.map(tcp_alive, targets)):
            if ok:
                alive.add(target)
    return alive


def main():
    lines = [l.rstrip("\n") for l in open("proxyList.txt", encoding="utf-8")]
    entries = []  # (target, baris asli)
    for line in lines:
        parts = line.strip().split(",")
        if len(parts) >= 2 and parts[0].count(".") == 3 and parts[1].isdigit():
            entries.append((f"{parts[0]}:{parts[1]}", line.strip()))
    if len(entries) < 50:
        print(f"proxyList.txt hanya {len(entries)} entri valid — berhenti, tidak mengubah apa pun.")
        return 1

    try:
        kv = json.load(open("kvProxyList.json", encoding="utf-8"))
    except Exception:
        kv = {}

    targets = sorted({t for t, _ in entries} |
                     {t for lst in kv.values() for t in lst})
    print(f"Mengetes {len(targets)} target unik "
          f"({len(entries)} baris proxyList + kv)...")

    alive = test_all(targets)
    failed = [t for t in targets if t not in alive]
    print(f"Putaran 1: hidup {len(alive)}, gagal {len(failed)} — tes ulang yang gagal...")
    if failed:
        alive |= test_all(failed)
    dead = [t for t in targets if t not in alive]
    print(f"Hasil akhir: hidup {len(alive)}/{len(targets)}, mati {len(dead)}")

    if len(alive) < len(targets) * 0.5:
        print("PENGAMAN: yang hidup < 50% — kemungkinan jaringan runner bermasalah. "
              "Tidak mengubah file apa pun.")
        return 1
    if not dead:
        print("Tidak ada yang mati, daftar tidak berubah.")
        return 0

    dead_set = set(dead)
    kept = [line for target, line in entries if target not in dead_set]
    with open("proxyList.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(kept) + "\n")
    print(f"proxyList.txt: {len(entries)} -> {len(kept)} baris")

    if kv:
        before = sum(len(v) for v in kv.values())
        kv = {cc: [t for t in lst if t not in dead_set]
              for cc, lst in kv.items()}
        kv = {cc: lst for cc, lst in kv.items() if lst}
        after = sum(len(v) for v in kv.values())
        with open("kvProxyList.json", "w", encoding="utf-8") as f:
            json.dump(kv, f, indent=2)
            f.write("\n")
        print(f"kvProxyList.json: {before} -> {after} entri")
    return 0


if __name__ == "__main__":
    sys.exit(main())
