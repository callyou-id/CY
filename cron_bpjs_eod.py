# Bagian pembentukan item sinyal di cron_bpjs_eod.py
item_sinyal = {
    "ticker": ticker,
    "sinyal": "WATCHLIST PAGI",          # Sebelumnya "VALID BPJS"
    "harga_close": int(harga_close),
    "max_beli_pagi": int(max_beli_pagi), # Contoh: close + 1.5% (dibulatkan ke fraksi BEI)
    "target_tp": int(target_tp),         # Minimal +3%
    "cut_loss": int(cut_loss),           # Default -2%
    "status_gap": "MENUNGGU OB 09:01",
    "skor_broksum": int(skor_broksum),   # Skala 0-100 dari hasil seleksi AI + Broksum
    "skor_orderbook": 0,
    "skor_final": 0
}
