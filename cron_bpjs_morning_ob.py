import argparse
import time
import requests
from datetime import datetime, timezone, timedelta

WIB = timezone(timedelta(hours=7))

# Konfigurasi Firebase RTDB
FIREBASE_URL = "https://PROJECT-ID-KAMU-default-rtdb.asia-southeast1.firebasedatabase.app"
FIREBASE_AUTH = "DATABASE_SECRET_ATAU_TOKEN"  # Kosongkan "" jika rules terbuka/pakai auth lain


def now_wib():
    return datetime.now(WIB)


def fb_get(path):
    url = f"{FIREBASE_URL}/{path}.json"
    params = {"auth": FIREBASE_AUTH} if FIREBASE_AUTH else {}
    res = requests.get(url, params=params, timeout=10)
    res.raise_for_status()
    return res.json()


def fb_patch(path, payload):
    url = f"{FIREBASE_URL}/{path}.json"
    params = {"auth": FIREBASE_AUTH} if FIREBASE_AUTH else {}
    res = requests.patch(url, params=params, json=payload, timeout=10)
    res.raise_for_status()
    return res.json()


# =====================================================================
# FUNGSI KONEKSI API ORDER BOOK (Sesuaikan dengan endpoint sekuritasmu)
# =====================================================================
def refresh_orderbook_session():
    """Dipanggil pukul 08:40 WIB untuk memastikan Bearer Token / sesi aktif."""
    # TODO: Isi dengan request refresh token / cek endpoint profil sekuritas
    print(f"[{now_wib().strftime('%H:%M:%S')}] Token sesi Order Book siap.")
    return True


def fetch_orderbook_snapshot(ticker):
    """
    Ambil data Order Book & Running Trade 1 emiten.
    Struktur return standar agar rumus skoring tetap konsisten:
    """
    # TODO: Ganti bagian ini dengan request ke endpoint Order Book sekuritas/aggregator
    return {
        "iep": 0,               # Harga proyeksi open (saat 08:45-08:59)
        "last_price": 0,        # Harga transaksi terakhir (saat >= 09:00)
        "open_price": 0,        # Harga open resmi 09:00
        "avg_val_1m": 100_000_000,  # Rata-rata nilai transaksi 1 menit (Rp)
        "bids": [               # 5 papan bid teratas: [{"price": 2460, "lot": 1500}, ...]
            {"price": 0, "lot": 0}
        ],
        "offers": [             # 5 papan offer teratas: [{"price": 2470, "lot": 600}, ...]
            {"price": 0, "lot": 0}
        ],
        "haka_vol": 0,          # Akumulasi lot HAKA sejak 09:00:00
        "haki_vol": 0,          # Akumulasi lot HAKI sejak 09:00:00
    }


# =====================================================================
# RUMUS SKORING ORDER BOOK (0 - 100)
# =====================================================================
def hitung_skor_orderbook(ob, harga_open):
    bids = ob.get("bids", [])[:5]
    offers = ob.get("offers", [])[:5]

    total_bid_lot = sum(b["lot"] for b in bids)
    total_offer_lot = max(1, sum(o["lot"] for o in offers))
    r_bo = total_bid_lot / total_offer_lot

    # 1. Bid-to-Offer Balance & Anti-Fake Bid (Maks 30, penalti -15)
    max_single_bid = max((b["lot"] for b in bids), default=0)
    fake_bid = (total_bid_lot > 0) and ((max_single_bid / total_bid_lot) > 0.65)

    if r_bo > 7.0 or fake_bid:
        s_ratio = -15
    elif 1.5 <= r_bo <= 4.5:
        s_ratio = 30
    elif (1.1 <= r_bo < 1.5) or (4.5 < r_bo <= 7.0):
        s_ratio = 18
    else:
        s_ratio = 5

    # 2. Kerapuhan Tembok Offer 3 Papan Teratas (Maks 25)
    top3_offer_val = sum(o["price"] * o["lot"] * 100 for o in offers[:3])
    avg_val_1m = max(1, ob.get("avg_val_1m", 1))
    w_offer = top3_offer_val / avg_val_1m

    if w_offer <= 1.5:
        s_wall = 25
    elif w_offer <= 3.0:
        s_wall = 15
    else:
        s_wall = 0

    # 3. HAKA Velocity 90 Detik Awal (Maks 30)
    haka = ob.get("haka_vol", 0)
    haki = ob.get("haki_vol", 0)
    total_trade = haka + haki
    h_ratio = (haka / total_trade) if total_trade > 0 else 0.0
    last_price = ob.get("last_price", 0)

    if h_ratio >= 0.68 and last_price >= harga_open:
        s_haka = 30
    elif 0.55 <= h_ratio < 0.68:
        s_haka = 18
    else:
        s_haka = 0

    # 4. Bid Refill / Step-Up (Maks 15)
    best_bid = bids[0]["price"] if bids else 0
    if best_bid > harga_open:
        s_refill = 15
    elif best_bid == harga_open and best_bid > 0:
        s_refill = 8
    else:
        s_refill = 0

    skor_ob = max(0, min(100, s_ratio + s_wall + s_haka + s_refill))
    metrics = {
        "iep": ob.get("iep", 0),
        "bid_offer_ratio": round(r_bo, 2),
        "offer_wall_min": round(w_offer, 2),
        "haka_ratio_90s": round(h_ratio * 100, 1),
        "fake_bid_flag": fake_bid,
        "ringkasan_ob": (
            f"Bid/Offer {round(r_bo, 2)}x, wall {round(w_offer, 1)}m, "
            f"HAKA {round(h_ratio * 100, 1)}% (90d)."
        ),
    }
    return skor_ob, metrics


# =====================================================================
# MODE 1: WARMUP (08:40 WIB)
# =====================================================================
def run_warmup():
    print("=== MODE WARMUP 08:40 WIB ===")
    news_guard = fb_get("bpjs_news") or {}
    if news_guard.get("shock_halt") is True:
        print("Macro Risk Guard AKTIF (shock_halt=true). Sesi pagi dihentikan.")
        return
    refresh_orderbook_session()


# =====================================================================
# MODE 2: WATCHER PRE-OPENING & 90 DETIK OPENING (08:54 - 09:01:30 WIB)
# =====================================================================
def run_watcher():
    print("=== MODE WATCHER ORDER BOOK BPJS ===")
    news_guard = fb_get("bpjs_news") or {}
    if news_guard.get("shock_halt") is True:
        print("Macro Risk Guard AKTIF. Membatalkan watcher pagi.")
        return

    data = fb_get("bpjs_signals") or {}
    daftar_sinyal = data.get("daftar_sinyal", [])
    if not daftar_sinyal:
        print("Tidak ada daftar_sinyal di Firebase.")
        return

    # Tunggu sampai tepat 08:55:00 WIB jika cron mulai pukul 08:54
    while now_wib().hour == 8 and now_wib().minute < 55:
        time.sleep(1)

    # FASE A: Pantau Pre-Opening IEP (08:55:00 - 08:59:50 WIB)
    print("Fase A: Memantau Pre-Opening IEP...")
    while True:
        t = now_wib()
        if t.hour >= 9:
            break

        for idx, item in enumerate(daftar_sinyal):
            if item.get("sinyal") != "WATCHLIST PAGI":
                continue

            ob = fetch_orderbook_snapshot(item["ticker"])
            iep = ob.get("iep", 0)
            if iep > 0 and iep > item.get("max_beli_pagi", 0):
                item["sinyal"] = "LEWATI GAP"
                item["status_gap"] = f"GAP UP (IEP {iep} > Max {item['max_beli_pagi']})"
                fb_patch(f"bpjs_signals/daftar_sinyal/{idx}", item)
                print(f"[{item['ticker']}] Terdeteksi Gap Up di Pre-Opening -> LEWATI GAP")

        time.sleep(10)

    # FASE B: Rekam 90 Detik Awal Pembukaan (09:00:00 - 09:01:30 WIB)
    print("Fase B: Pasar Buka! Merekam HAKA & Order Book selama 90 detik...")
    end_watch = now_wib().replace(hour=9, minute=1, second=30, microsecond=0)
    latest_ob = {}

    while now_wib() < end_watch:
        for item in daftar_sinyal:
            if item.get("sinyal") == "WATCHLIST PAGI":
                latest_ob[item["ticker"]] = fetch_orderbook_snapshot(item["ticker"])
        time.sleep(3)

    # FASE C: Hitung Skor Final & Update Firebase pada 09:01:30 WIB
    print("Fase C: Menghitung skor final BPJS...")
    for idx, item in enumerate(daftar_sinyal):
        if item.get("sinyal") != "WATCHLIST PAGI":
            continue

        ticker = item["ticker"]
        ob = latest_ob.get(ticker) or fetch_orderbook_snapshot(ticker)
        harga_open = ob.get("open_price") or ob.get("last_price") or item["harga_close"]

        # Cek ulang batas gap saat open resmi 09:00
        if harga_open > item["max_beli_pagi"]:
            item["sinyal"] = "LEWATI GAP"
            item["harga_open"] = harga_open
            item["status_gap"] = "GAP UP SAAT OPEN"
        elif harga_open <= item["cut_loss"]:
            item["sinyal"] = "BATAL ORDERBOOK"
            item["harga_open"] = harga_open
            item["status_gap"] = "JEBOL SL SAAT OPEN"
        else:
            skor_ob, ob_metrics = hitung_skor_orderbook(ob, harga_open)
            skor_broksum = item.get("skor_broksum", 75)
            skor_final = round((0.45 * skor_broksum) + (0.55 * skor_ob))

            item["harga_open"] = harga_open
            item["skor_orderbook"] = skor_ob
            item["skor_final"] = skor_final
            item["orderbook_metrics"] = ob_metrics

            if skor_final >= 75 and skor_ob >= 65:
                item["sinyal"] = "VALID BPJS"
                item["status_gap"] = "LAYAK BELI"
            else:
                item["sinyal"] = "BATAL ORDERBOOK"
                item["status_gap"] = f"SKOR OB RENDAH ({skor_ob}/100)"

        fb_patch(f"bpjs_signals/daftar_sinyal/{idx}", item)
        print(f"[{ticker}] Status akhir: {item['sinyal']} | Skor Final: {item.get('skor_final', 0)}")

    fb_patch("bpjs_signals", {"updated_at": now_wib().isoformat()})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["warmup", "watch"], required=True)
    args = parser.parse_args()

    if args.mode == "warmup":
        run_warmup()
    elif args.mode == "watch":
        run_watcher()
