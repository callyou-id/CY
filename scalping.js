/* =========================================================
   call you — STAR GROUP | Modul Radar Scalping (scalping.js)
   Live Data Merger Scalping, Evaluasi Setup Intraday,
   Rekomendasi Utama Scalping, Kartu Radar & Salin Sinyal
   ========================================================= */

function getMergedLiveScalp(s) {
  if (!s || !s.ticker) return s;
  const tk = String(s.ticker).toUpperCase();
  const cached = clientLiveCache[tk];

  const basePrice = Number(s.harga_sekarang || 0);
  const cLive = Number(cached?.harga_live || 0);
  const livePx = cLive > 0 ? cLive : basePrice;

  const initPct = Number(s.persen_harian || 0);
  const inferredPrevClose = Number(s.prev_close || s.harga_close || cached?.prev_close || 0) > 0
    ? Number(s.prev_close || s.harga_close || cached?.prev_close)
    : (basePrice > 0 && (1 + initPct / 100) !== 0 ? Math.round(basePrice / (1 + initPct / 100)) : basePrice);

  let persenHarian = initPct;
  if (typeof cached?.persen_live === "number" && (cLive > 0 || cached.persen_live !== 0)) {
    persenHarian = cached.persen_live;
  } else if (cLive > 0 && inferredPrevClose > 0 && cLive !== inferredPrevClose) {
    persenHarian = Number((((cLive - inferredPrevClose) / inferredPrevClose) * 100).toFixed(2));
  }

  let lonjakan5m = Number(s.lonjakan_5m || 0);
  const cachedSeries = Array.isArray(cached?.intraday_series) ? cached.intraday_series : [];
  const fbSeries = Array.isArray(s.intraday_series) ? s.intraday_series : [];
  const intra = cachedSeries.length >= fbSeries.length && cachedSeries.length >= 2
    ? cachedSeries
    : fbSeries;

  if (intra.length >= 2) {
    const prevBar = Number(intra[intra.length - 2]?.price || intra[intra.length - 2] || 0);
    const lastBar = Number(intra[intra.length - 1]?.price || intra[intra.length - 1] || 0);
    if (prevBar > 0 && lastBar > 0) {
      lonjakan5m = Number((((lastBar - prevBar) / prevBar) * 100).toFixed(2));
    }
  }

  const rawEntry = Number(s.area_beli_max || livePx || basePrice);
  const { entry, tp: tp1, sl } = kalibrasiLevelTpsl(rawEntry, s.target_tp1, s.cut_loss, "SCALPING");
  const tick = getIdxTick(entry);
  const risk = Math.max(tick * 2, entry - sl);

  let tp2 = roundToIdxTick(Number(s.target_tp2 || 0), "ceil");
  if (tp2 <= tp1) {
    tp2 = tp1 + Math.max(tick * 2, Math.ceil((risk * 1.0) / tick) * tick);
  }

  const highPx = Math.max(livePx, Number(cached?.high_today || 0), Number(s.high_today || 0));
  const lowCandidates = [livePx, Number(cached?.low_today || 0), Number(s.low_today || 0)].filter(v => v > 0);
  const lowPx = lowCandidates.length > 0 ? Math.min(...lowCandidates) : livePx;
  const statusLiveTpsl = deteksiHitTpslKronologis(
    intra,
    tp1,
    sl,
    highPx,
    lowPx,
    isMarketOpenWIB() ? "LIVE MARKET" : "SESI AKTIF"
  );

  return {
    ...s,
    prev_close: inferredPrevClose,
    harga_sekarang: livePx,
    harga_open: Number(cached?.harga_open || s.harga_open || 0),
    high_today: highPx,
    low_today: lowPx,
    persen_harian: persenHarian,
    lonjakan_5m: lonjakan5m,
    area_beli_max: entry,
    target_tp1: tp1,
    target_tp2: tp2,
    cut_loss: sl,
    status_live_tpsl: statusLiveTpsl,
    live_updated_wib: cached?.live_updated_wib || s.live_updated_wib || "",
    intraday_series: intra
  };
}

function evaluasiKelayakanScalp(s) {
  const wrStat = getStatistikWinrateEmiten(s.ticker);
  const lonjakan5m = Number(s.lonjakan_5m || 0);
  const persenHarian = Number(s.persen_harian || 0);

  const momentumValid = lonjakan5m > 0 && persenHarian >= -0.5;

  let ptsWinrate = 24;
  if (wrStat.hasHistory) {
    ptsWinrate = (wrStat.winrate / 100) * 40;
  }

  const relVol = Number(s.lonjakan_volume || 0);
  const statusUpper = String(s.status_scalp || "").toUpperCase();
  const statusBonus = statusUpper === "HOT BREAKOUT" ? 12 : statusUpper === "SCALP READY" ? 9 : 4;
  const volPts = relVol >= 2.0
    ? Math.min(18, 13 + ((relVol - 2.0) / 3.0) * 5)
    : Math.max(0, (relVol / 2.0) * 9);
  const ptsMomentum = momentumValid ? (statusBonus + volPts) : 0;

  const ptsVwap = s.above_vwap ? 20 : 5;

  const valM = Number(s.nilai_transaksi_miliar || 0);
  const ptsLikuiditas = valM >= 1.5
    ? Math.min(10, 7 + ((valM - 1.5) / 8.5) * 3)
    : Math.max(0, (valM / 1.5) * 4);

  const skor = Math.round(ptsWinrate + ptsMomentum + ptsVwap + ptsLikuiditas);
  const lolosWinrate = !wrStat.hasHistory || wrStat.winrate >= 70;
  const layak = momentumValid && lolosWinrate && skor >= 75;

  return { skor, layak, wrStat };
}

function renderRekomendasiScalping(listByPrice, animClass = "") {
  const box = document.getElementById("box-rekomendasi-scalp");
  if (!box) return;

  const isHalted = Boolean(appState.shock_halt || newsState.shock_halt);
  const riskScore = Number(newsState.risk_score || 3);

  if (isHalted || riskScore >= 7) {
    box.innerHTML = `
      <div class="bg-surface border border-stroke rounded-2xl p-4 sm:p-5 space-y-2">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-xs font-extrabold text-white uppercase tracking-wider">Rekomendasi Utama Scalping</span>
          <span class="px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-[10px] font-mono font-bold text-rose-400">STANDBY • RISK ${riskScore}/10</span>
        </div>
        <p class="text-xs text-slate-400">Rekomendasi utama dikosongkan sementara karena risiko makro level ${riskScore}/10.</p>
      </div>`;
    return;
  }

  const candidates = listByPrice
    .map(s => ({ item: s, eval: evaluasiKelayakanScalp(s) }))
    .filter(x => x.eval.layak)
    .sort((a, b) => b.eval.skor - a.eval.skor || (b.item.lonjakan_volume || 0) - (a.item.lonjakan_volume || 0))
    .slice(0, 2);

  if (candidates.length === 0) {
    box.innerHTML = "";
    return;
  }

  const callDate = scalpState.tanggal && scalpState.tanggal !== "-" ? scalpState.tanggal : "-";
  const callTime = scalpState.updated_wib && scalpState.updated_wib !== "-" ? scalpState.updated_wib : "-";

  box.innerHTML = `
    <div class="flex items-end justify-between px-1">
      <div>
        <h3 class="text-base font-extrabold text-white">Rekomendasi Utama Scalping</h3>
        <p class="text-xs text-slate-400">Setup Intraday Skor ≥ 75/100 (R:R ≥ 1 : 1,4)</p>
      </div>
      <span class="px-2.5 py-0.5 rounded-full bg-[#0D2B20] border border-[#1B4B39] text-[10px] font-mono font-bold text-[#00D67E]">
        ${candidates.length} PILIHAN
      </span>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      ${candidates.map(({ item: s, eval: ev }, idx) => {
        const wrLabel = ev.wrStat.hasHistory
          ? `WR ${ev.wrStat.winrate}% (${ev.wrStat.tp}/${ev.wrStat.total})`
          : `Skor ${ev.skor}/100`;
        const itemCallDate = s.tanggal_call || callDate;
        const itemCallTime = s.jam_call || callTime;
        const series = s.series_intraday || s.riwayat_harga || null;
        const livePct = Number(s.persen_harian || 0);
        const isHitTp = s.status_live_tpsl === "HIT TP";
        const isHitSl = s.status_live_tpsl === "HIT SL";
        const badgeLabel = isHitTp ? "HIT TP ✓" : isHitSl ? "HIT SL ✕" : "BUY";
        const badgeClass = isHitSl
          ? "bg-rose-500 text-white"
          : "bg-[#00D67E] text-[#05140E]";

        const chartHtml = buatChartSinyalSVG(`scalp_rec_${s.ticker}_${idx}`, {
          ticker: s.ticker,
          price: s.harga_sekarang,
          pct: livePct,
          tone: isHitSl || livePct < 0 ? "rose" : "mint",
          compact: true,
          series,
          intradaySeries: s.intraday_series || s.series_intraday || null,
          signalPayload: {
            ticker: s.ticker,
            strategyType: "SCALPING",
            badge: "BUY SCALP",
            subtitle: `Radar Scalping • ${itemCallDate} ${itemCallTime} • Vol ${s.lonjakan_volume}x`,
            close: s.prev_close || s.harga_sekarang,
            live: s.harga_sekarang,
            open: s.harga_open || 0,
            pct: livePct,
            entry: s.area_beli_max,
            tp: s.target_tp1,
            sl: s.cut_loss,
            reason: s.catatan || "-",
            series,
            intradaySeries: s.intraday_series || s.series_intraday || null
          }
        });
        return `
          <div class="signal-card bg-surface border border-[#1E4A39] rounded-2xl p-4 space-y-3${animClass}">
            <div class="flex items-start justify-between gap-2.5">
              <div class="flex items-center gap-3 min-w-0">
                <div class="h-10 w-10 shrink-0 rounded-xl bg-white text-[#080D0B] font-mono font-extrabold text-xs flex items-center justify-center">
                  ${escapeHtmlAttr(s.ticker)}
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-lg font-extrabold font-mono text-white">${s.ticker}</span>
                    <span class="text-xs font-mono font-bold ${livePct >= 0 ? 'text-[#00D67E]' : 'text-rose-400'}">${formatPersenDinamis(livePct)}</span>
                    <span class="px-2 py-0.5 rounded-full bg-elevated border border-stroke text-[10px] font-mono text-[#00D67E]">${wrLabel}</span>
                  </div>
                  <p class="text-[11px] font-mono text-slate-400 truncate">${itemCallDate} • ${itemCallTime} • Vol ${s.lonjakan_volume}x</p>
                </div>
              </div>
              <span class="px-3 py-1 rounded-lg ${badgeClass} text-[11px] font-mono font-extrabold shrink-0">${badgeLabel}</span>
            </div>

            ${chartHtml}

            <div class="grid grid-cols-3 gap-2 text-xs font-mono items-end">
              <div>
                <span class="text-[11px] text-slate-400 block">Entry</span>
                <strong class="text-white text-sm font-extrabold block mt-0.5">${formatIdr(s.area_beli_max)}</strong>
              </div>
              <div>
                <span class="text-[11px] text-slate-400 block mb-1">Target TP</span>
                <span class="inline-block w-full text-center bg-[#0D2B20] border border-[#184E3A] text-[#00E58B] font-bold py-1 px-2 rounded-lg text-xs">${formatIdr(s.target_tp1)}</span>
              </div>
              <div>
                <span class="text-[11px] text-slate-400 block mb-1">Cut Loss SL</span>
                <span class="inline-block w-full text-center bg-[#2B1218] border border-[#4C1D28] text-rose-400 font-bold py-1 px-2 rounded-lg text-xs">${formatIdr(s.cut_loss)}</span>
              </div>
            </div>
          </div>`;
      }).join("")}
    </div>`;
}

function renderScalping(silentUpdate = false) {
  const container = document.getElementById("container-scalping");
  const badgeSession = document.getElementById("scalp-session-badge");
  const updatedEl = document.getElementById("scalp-updated-wib");
  const badgePill = document.getElementById("badge-scalp");
  const navDot = document.getElementById("scalp-nav-dot");
  const liveDot = document.getElementById("scalp-live-dot");
  if (!container) return;

  const animClass = !silentUpdate && !renderedOnceFlags.scalp ? " animate-card" : "";
  const isLive = scalpState.session_code === "SESI_1" || scalpState.session_code === "SESI_2";
  const listRaw = Array.isArray(scalpState.daftar_scalping)
    ? scalpState.daftar_scalping.map(getMergedLiveScalp)
    : [];

  if (badgeSession) {
    badgeSession.textContent = scalpState.session_label || "MENUNGGU SESI BURSA";
    badgeSession.className = isLive
      ? "px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-[#0D2B20] text-[#00D67E] border border-[#1B4B39]"
      : "px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-elevated text-amber-300 border border-stroke";
  }

  if (badgePill) {
    badgePill.textContent = listRaw.length > 0 ? `${listRaw.length}` : (isLive ? "LIVE" : "STANDBY");
  }

  if (navDot) {
    navDot.className = isLive
      ? "h-2 w-2 rounded-full bg-[#00D67E] animate-pulse"
      : "h-2 w-2 rounded-full bg-amber-400";
  }

  if (liveDot) {
    liveDot.className = isLive
      ? "h-2.5 w-2.5 rounded-full bg-[#00D67E] animate-ping"
      : "h-2.5 w-2.5 rounded-full bg-amber-400";
  }

  const callDate = scalpState.tanggal && scalpState.tanggal !== "-" ? scalpState.tanggal : "-";
  const callTime = scalpState.updated_wib && scalpState.updated_wib !== "-" ? scalpState.updated_wib : "-";

  if (updatedEl) {
    updatedEl.textContent = callTime !== "-"
      ? `Call Signal: ${callDate} • ${callTime}`
      : "Menunggu pemindaian sesi aktif...";
  }

  const listByPrice = listRaw.filter(s => {
    const harga = Number(s.harga_sekarang || 0);
    return maxHargaFilter === 0 || (harga > 0 && harga <= maxHargaFilter);
  });

  renderRekomendasiScalping(listByPrice, animClass);

  const filterVal = document.getElementById("filter-scalp-status")?.value || "ALL";
  const list = listByPrice.filter(s => filterVal === "ALL" || s.status_scalp === filterVal);

  setElText("count-reguler-scalp", `${list.length} emiten`);

  if (list.length === 0) {
    container.innerHTML = `
      <div class="md:col-span-2 bg-surface border border-stroke rounded-2xl p-10 text-center space-y-2">
        <p class="text-sm font-bold text-slate-200">
          ${maxHargaFilter > 0 ? `Tidak Ada Sinyal Scalping dengan Harga ≤ ${formatIdr(maxHargaFilter)}` : "Belum Ada Lonjakan Intraday Terdeteksi"}
        </p>
        <p class="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
          Radar memindai arus transaksi 5 menit dan rasio volume selama sesi BEI (09:00 – 15:50 WIB).
        </p>
      </div>`;
    return;
  }

  renderedOnceFlags.scalp = true;
  container.innerHTML = list.map((s, idx) => {
    const isHot = s.status_scalp === "HOT BREAKOUT";
    const isReady = s.status_scalp === "SCALP READY";
    const ev = evaluasiKelayakanScalp(s);
    const isHitTp = s.status_live_tpsl === "HIT TP";
    const isHitSl = s.status_live_tpsl === "HIT SL";

    const badgeStyle = isHitTp
      ? "bg-[#00D67E] text-[#05140E] border-[#00D67E]"
      : isHitSl
      ? "bg-rose-500 text-white border-rose-500"
      : !ev.layak
      ? "bg-rose-500/15 text-rose-400 border-rose-500/40"
      : isHot
      ? "bg-[#00D67E] text-[#05140E] border-[#00D67E]"
      : isReady
      ? "bg-[#0D2B20] text-[#00D67E] border-[#1B4B39]"
      : "bg-elevated text-amber-300 border-stroke";

    const badgeText = isHitTp
      ? "HIT TP ✓"
      : isHitSl
      ? "HIT SL ✕"
      : !ev.layak
      ? "HOLD / WAIT"
      : (isHot ? "BUY HOT" : s.status_scalp);

    const harga = Number(s.harga_sekarang || 1);
    const livePct = Number(s.persen_harian || 0);
    const m5Pct = Number(s.lonjakan_5m || 0);
    const m5Label = `${m5Pct >= 0 ? "+" : ""}${m5Pct.toFixed(2)}%`;
    const itemCallDate = s.tanggal_call || callDate;
    const itemCallTime = s.jam_call || callTime;
    const series = s.series_intraday || s.riwayat_harga || null;

    const chartHtml = buatChartSinyalSVG(`scalp_${s.ticker}_${idx}`, {
      ticker: s.ticker,
      price: harga,
      pct: livePct,
      tone: isHitSl || livePct < 0 ? "rose" : (isHitTp || isHot || isReady ? "mint" : "amber"),
      series,
      intradaySeries: s.intraday_series || s.series_intraday || null,
      signalPayload: {
        ticker: s.ticker,
        strategyType: "SCALPING",
        badge: badgeText,
        subtitle: `Scalping Intraday • Vol ${s.lonjakan_volume}x • VWAP ${s.vwap}`,
        close: s.prev_close || harga,
        live: harga,
        open: s.harga_open || 0,
        pct: livePct,
        entry: s.area_beli_max,
        tp: s.target_tp1,
        sl: s.cut_loss,
        reason: s.catatan || "-",
        series,
        intradaySeries: s.intraday_series || s.series_intraday || null
      }
    });

    return `
      <article class="signal-card bg-surface border border-stroke rounded-2xl p-4 sm:p-5 space-y-3.5${animClass}">
        <div class="flex justify-between items-start gap-2.5">
          <div class="flex items-center gap-3 min-w-0">
            <div class="h-10 w-10 shrink-0 rounded-xl bg-white text-[#080D0B] font-mono font-extrabold text-xs flex items-center justify-center shadow-sm">
              ${escapeHtmlAttr(s.ticker)}
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <h3 class="text-lg font-extrabold font-mono text-white tracking-tight">${s.ticker}</h3>
                <span class="text-xs font-mono font-bold ${livePct >= 0 ? 'text-[#00D67E]' : 'text-rose-400'}">${formatPersenDinamis(livePct)}</span>
                <span class="px-2 py-0.5 rounded-full bg-elevated border border-stroke text-[10px] font-mono text-slate-200">${formatIdr(harga)}</span>
              </div>
              <p class="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                5m: <span class="${m5Pct >= 0 ? 'text-[#00D67E]' : 'text-rose-400'}">${m5Label}</span> • Vol ${s.lonjakan_volume}x • VWAP ${s.vwap}
              </p>
            </div>
          </div>
          <span class="px-3 py-1 text-[10px] font-mono font-extrabold rounded-lg border shrink-0 ${badgeStyle}">${badgeText}</span>
        </div>

        ${chartHtml}

        <div class="grid grid-cols-3 gap-2 text-xs font-mono items-end">
          <div>
            <span class="text-[11px] text-slate-400 block">Entry (Max)</span>
            <strong class="text-white text-sm font-extrabold block mt-0.5">${formatIdr(s.area_beli_max)}</strong>
            <span class="text-[9px] text-slate-400">Live ${formatIdr(harga)}</span>
          </div>
          <div>
            <span class="text-[11px] text-slate-400 block mb-1">Target TP</span>
            <span class="inline-block w-full text-center bg-[#0D2B20] border border-[#184E3A] text-[#00E58B] font-bold py-1.5 px-2 rounded-lg text-xs">${formatIdr(s.target_tp1)}</span>
            <span class="text-[9px] text-slate-400 block text-center mt-0.5">TP2: ${formatIdr(s.target_tp2)}</span>
          </div>
          <div>
            <span class="text-[11px] text-slate-400 block mb-1">Cut Loss SL</span>
            <span class="inline-block w-full text-center bg-[#2B1218] border border-[#4C1D28] text-rose-400 font-bold py-1.5 px-2 rounded-lg text-xs">${formatIdr(s.cut_loss)}</span>
            <span class="text-[9px] text-slate-400 block text-center mt-0.5">Skor ${ev.skor}/100</span>
          </div>
        </div>

        <div class="bg-canvas border border-stroke px-3.5 py-2.5 rounded-xl">
          <p class="text-xs text-slate-300 leading-relaxed">${s.catatan || "-"}</p>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stroke text-xs">
          <div class="flex items-center gap-2">
            <button type="button" onclick="salinSinyalScalping('${s.ticker}')" class="bg-elevated hover:bg-stroke border border-stroke text-slate-200 font-semibold px-3.5 py-1.5 rounded-full transition">
              Salin Sinyal
            </button>
            <span class="text-[10px] font-mono text-slate-500">${itemCallDate} • ${itemCallTime}</span>
          </div>
          <div class="flex items-center gap-2.5 font-mono text-[11px]">
            <a href="https://www.tradingview.com/chart/?symbol=IDX:${s.ticker}" target="_blank" rel="noopener" class="text-slate-300 hover:text-[#00D67E] hover:underline">TradingView ↗</a>
            <span class="text-slate-600">|</span>
            <a href="https://stockbit.com/symbol/${s.ticker}" target="_blank" rel="noopener" class="text-slate-300 hover:text-[#00D67E] hover:underline">Stockbit ↗</a>
          </div>
        </div>
      </article>`;
  }).join("");
}

function salinSinyalScalping(ticker) {
  const raw = (scalpState.daftar_scalping || []).find(x => x.ticker === ticker);
  if (!raw) return;
  const s = getMergedLiveScalp(raw);
  const ev = evaluasiKelayakanScalp(s);
  const tpPct = s.area_beli_max > 0 ? (((s.target_tp1 - s.area_beli_max) / s.area_beli_max) * 100).toFixed(2) : "0.00";
  const slPct = s.area_beli_max > 0 ? (((s.cut_loss - s.area_beli_max) / s.area_beli_max) * 100).toFixed(2) : "0.00";
  const teks = [
    `RADAR SCALPING LIVE — call you (STAR GROUP)`,
    `Tanggal Call: ${s.tanggal_call || scalpState.tanggal || '-'} (${s.jam_call || scalpState.updated_wib || '-'})`,
    `Emiten: ${s.ticker} [${s.status_scalp} • ${s.status_live_tpsl} • Skor ${ev.skor}/100]`,
    `Harga Live: ${formatIdr(s.harga_sekarang)} (${formatPersenDinamis(s.persen_harian)} | 5m: ${s.lonjakan_5m >= 0 ? '+' : ''}${s.lonjakan_5m}% | Vol: ${s.lonjakan_volume}x)`,
    `Batas Max Beli: ${formatIdr(s.area_beli_max)}`,
    `TP1 (+${tpPct}%): ${formatIdr(s.target_tp1)} | TP2: ${formatIdr(s.target_tp2)}`,
    `Cut Loss / SL (${slPct}%): ${formatIdr(s.cut_loss)}`,
    `Catatan: ${s.catatan}`
  ].join("\n");
  navigator.clipboard.writeText(teks);
  showToast(`Sinyal scalping ${ticker} disalin.`, "ok");
}
