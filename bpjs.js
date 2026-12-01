/* =========================================================
   call you — STAR GROUP | Modul Sinyal 09:00 / BPJS (bpjs.js)
   Evaluasi Kelayakan BPJS, Rekomendasi Utama, Kartu Sinyal,
   Funnel Penyaringan Pasar, & Salin Plan BPJS
   ========================================================= */

function evaluasiKelayakanBPJS(item) {
  const wrStat = getStatistikWinrateEmiten(item.ticker);
  const isAvoid = String(item.sinyal || "").toUpperCase() === "AVOID";

  let ptsWinrate = 24;
  if (wrStat.hasHistory) {
    ptsWinrate = (wrStat.winrate / 100) * 40;
  }

  const dom = Number(item.dominasi_top3 || 0);
  const ptsBandar = dom >= 45
    ? Math.min(30, 22 + ((dom - 45) / 25) * 8)
    : Math.max(0, (dom / 45) * 18);

  const selisih = Number(item.selisih_modal_persen ?? 0);
  let ptsModal = 0;
  if (selisih <= 0) ptsModal = 20;
  else if (selisih <= 3) ptsModal = 20 - (selisih / 3) * 5;
  else ptsModal = Math.max(0, 10 - (selisih - 3) * 3);

  const valM = Number(item.nilai_transaksi_miliar || 0);
  const ptsLikuiditas = valM >= 5
    ? Math.min(10, 7 + ((valM - 5) / 20) * 3)
    : Math.max(0, (valM / 5) * 4);

  const skor = Math.round(ptsWinrate + ptsBandar + ptsModal + ptsLikuiditas);
  const lolosWinrate = !wrStat.hasHistory || wrStat.winrate >= 70;
  const layak = !isAvoid && lolosWinrate && skor >= 75;

  return { skor, layak, wrStat };
}

function perbaruiTampilanSinyal() {
  const isHalted = Boolean(appState.shock_halt || newsState.shock_halt);
  const validCount = isHalted ? 0 : (appState.daftar_sinyal || []).filter(s => s.sinyal === "VALID BPJS").length;
  const avgDom = (!isHalted && (appState.daftar_sinyal || []).length > 0)
    ? (appState.daftar_sinyal.reduce((acc, s) => acc + (s.dominasi_top3 || 0), 0) / appState.daftar_sinyal.length).toFixed(1)
    : 0;

  const statValid = document.getElementById("stat-valid");
  if (statValid) {
    if (isHalted) {
      statValid.textContent = "HALT";
      statValid.className = "text-lg sm:text-2xl font-mono font-bold text-rose-400";
      setElText("stat-valid-sub", "Risk Guard");
    } else {
      statValid.textContent = validCount;
      statValid.className = "text-lg sm:text-2xl font-mono font-bold text-[#00D67E]";
      setElText("stat-valid-sub", "Siap 09:00");
    }
  }

  setElText("stat-dom", `${avgDom}%`);
  setElText("label-eod", appState.tanggal_bursa || "-");

  renderKartu();
  renderFunnel();
}

function salinPlanEmiten(ticker) {
  const rawItem = (appState.daftar_sinyal || []).find(s => s.ticker === ticker);
  if (!rawItem) return;
  const item = getMergedLiveSignal(rawItem, "BPJS");
  const tanggalCall = item.tanggal_call || appState.tanggal_bursa || "-";
  const jamCall = formatWaktuWIB(appState.updated_at);
  const ev = evaluasiKelayakanBPJS(item);
  const tpPct = item.max_beli_pagi > 0 ? (((item.target_tp - item.max_beli_pagi) / item.max_beli_pagi) * 100).toFixed(2) : "0.00";
  const slPct = item.max_beli_pagi > 0 ? (((item.cut_loss - item.max_beli_pagi) / item.max_beli_pagi) * 100).toFixed(2) : "0.00";
  const openLine = item.harga_open > 0
    ? `Open 09:00 WIB: ${formatIdr(item.harga_open)} (${item.status_gap} • Gap ${item.selisih_gap_persen >= 0 ? '+' : ''}${item.selisih_gap_persen}%)`
    : `Open 09:00 WIB: Menunggu Sesi Buka`;

  const teks = [
    `call you — STAR GROUP`,
    `Tanggal Call: ${tanggalCall} (${jamCall})`,
    `Emiten: ${item.ticker} (${item.sinyal} • ${item.status_live_tpsl} • Skor ${ev.skor}/100)`,
    `Status Akumulasi: ${item.status_bandar} (Dominasi Top 3: ${item.dominasi_top3}%)`,
    `Close / Avg Bandar: ${formatIdr(item.harga_close)} / Rp ${item.buy_avg_bandar}`,
    openLine,
    `Batas Max Beli 09:00: ${formatIdr(item.max_beli_pagi)}`,
    `Target TP (+${tpPct}%): ${formatIdr(item.target_tp)}`,
    `Cut Loss / SL (${slPct}%): ${formatIdr(item.cut_loss)}`,
    `Analisis: ${item.alasan}`,
    `Disclaimer: "Kita akan kaya bersama" — Jika TP bersyukur, jika SL disiplin risiko & jangan menghina kami.`
  ].join("\n");
  navigator.clipboard.writeText(teks);
  showToast(`Rencana trading ${ticker} disalin.`, "ok");
}

function salinSemuaValid() {
  if (appState.shock_halt || newsState.shock_halt) {
    showToast("Sinyal sedang ditahan oleh sistem proteksi makro.", "err");
    return;
  }
  const validList = (appState.daftar_sinyal || [])
    .filter(s => s.sinyal === "VALID BPJS" || s.sinyal === "WATCHLIST")
    .map(s => getMergedLiveSignal(s, "BPJS"));
  if (validList.length === 0) {
    showToast("Belum ada sinyal Valid atau Watchlist untuk disalin.", "err");
    return;
  }
  const header = `WATCHLIST EKSEKUSI 09:00 WIB — call you | STAR GROUP (Call ${appState.tanggal_bursa})\n\n`;
  const body = validList.map(i =>
    `${i.ticker} [${i.sinyal} • ${i.status_live_tpsl}] | Max Beli: ${i.max_beli_pagi} | TP: ${i.target_tp} | SL: ${i.cut_loss} | Dom Top 3: ${i.dominasi_top3}%`
  ).join("\n");
  navigator.clipboard.writeText(header + body);
  showToast(`${validList.length} sinyal berhasil disalin.`, "ok");
}

function cekGapOpen() {
  sinkronkanLiveMarketClient(true);
  showToast("Menyinkronkan harga pembukaan 09:00 WIB dari Firebase...", "info");
}

function renderRekomendasiBPJS(listByPrice, animClass = "") {
  const box = document.getElementById("box-rekomendasi-bpjs");
  if (!box) return;

  const isHalted = Boolean(appState.shock_halt || newsState.shock_halt);
  const riskScore = Number(newsState.risk_score || 3);

  if (isHalted || riskScore >= 7) {
    box.innerHTML = `
      <div class="bg-surface border border-stroke rounded-2xl p-4 sm:p-5 space-y-2">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-xs font-extrabold text-white uppercase tracking-wider">Rekomendasi Utama</span>
          <span class="px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-[10px] font-mono font-bold text-rose-400">STANDBY • RISK ${riskScore}/10</span>
        </div>
        <p class="text-xs text-slate-400">Rekomendasi utama dikosongkan sementara karena risiko makro level ${riskScore}/10.</p>
      </div>`;
    return;
  }

  const candidates = listByPrice
    .map(item => ({ item: getMergedLiveSignal(item, "BPJS"), eval: evaluasiKelayakanBPJS(item) }))
    .filter(x => x.eval.layak)
    .sort((a, b) => b.eval.skor - a.eval.skor || (b.item.dominasi_top3 || 0) - (a.item.dominasi_top3 || 0))
    .slice(0, 2);

  if (candidates.length === 0) {
    box.innerHTML = "";
    return;
  }

  const jamUpdateWIB = formatWaktuWIB(appState.updated_at);

  box.innerHTML = `
    <div class="flex items-end justify-between px-1">
      <div>
        <h2 class="text-base sm:text-lg font-extrabold text-white tracking-tight">Rekomendasi Utama</h2>
        <p class="text-xs text-slate-400">Prioritas Akumulasi Bandar Terbaik (Skor ≥ 75/100)</p>
      </div>
      <span class="px-2.5 py-1 rounded-full bg-[#0D2B20] border border-[#1B4B39] text-[10px] font-mono font-bold text-[#00D67E]">
        ${candidates.length} PILIHAN
      </span>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      ${candidates.map(({ item, eval: ev }, idx) => {
        const tanggalCall = item.tanggal_call || appState.tanggal_bursa || "-";
        const wrLabel = ev.wrStat.hasHistory
          ? `WR ${ev.wrStat.winrate}% (${ev.wrStat.tp}/${ev.wrStat.total})`
          : `Skor ${ev.skor}/100`;
        const series = item.riwayat_harga || null;
        const intradaySeries = item.intraday_series || null;
        const livePx = Number(item.harga_live || item.harga_close || 0);
        const openPx = Number(item.harga_open || 0);
        const livePct = Number(item.persen_live ?? item.persen_naik ?? 0);
        const isHitTp = item.status_live_tpsl === "HIT TP";
        const isHitSl = item.status_live_tpsl === "HIT SL";
        const badgeLabel = isHitTp ? "HIT TP ✓" : isHitSl ? "HIT SL ✕" : "BUY";
        const badgeClass = isHitSl
          ? "bg-rose-500 text-white"
          : "bg-[#00D67E] text-[#05140E]";

        const chartHtml = buatChartSinyalSVG(`bpjs_rec_${item.ticker}_${idx}`, {
          ticker: item.ticker,
          price: livePx,
          pct: livePct,
          tone: isHitSl || livePct < 0 ? "rose" : "mint",
          compact: true,
          series,
          intradaySeries,
          signalPayload: {
            ticker: item.ticker,
            strategyType: "BPJS",
            badge: "BUY PRIORITAS",
            subtitle: `${item.status_bandar || "Akumulasi Bandar"} • Dom Top 3: ${item.dominasi_top3}%`,
            close: item.harga_close,
            live: livePx,
            open: openPx,
            pct: livePct,
            entry: item.max_beli_pagi,
            tp: item.target_tp,
            sl: item.cut_loss,
            reason: item.alasan || "-",
            series,
            intradaySeries
          }
        });
        return `
          <div class="signal-card bg-surface border border-[#1F4E3C] rounded-2xl p-4 sm:p-5 space-y-3.5${animClass}">
            <div class="flex items-start justify-between gap-2.5">
              <div class="flex items-center gap-3 min-w-0">
                <div class="h-10 w-10 shrink-0 rounded-xl bg-white text-[#080D0B] font-mono font-extrabold text-xs flex items-center justify-center shadow-sm">
                  ${escapeHtmlAttr(item.ticker)}
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-lg font-extrabold font-mono text-white">${item.ticker}</span>
                    <span class="text-xs font-mono font-bold ${livePct >= 0 ? 'text-[#00D67E]' : 'text-rose-400'}">${formatPersenDinamis(livePct)}</span>
                    <span class="px-2 py-0.5 rounded-full bg-elevated border border-stroke text-[10px] font-mono text-[#00D67E]">${wrLabel}</span>
                  </div>
                  <p class="text-[11px] text-slate-400 truncate mt-0.5">
                    ${escapeHtmlAttr(item.status_bandar || "Akumulasi Bandar")} • Dom ${item.dominasi_top3}%
                  </p>
                </div>
              </div>
              <span class="px-3 py-1 rounded-lg ${badgeClass} text-[11px] font-mono font-extrabold shrink-0">${badgeLabel}</span>
            </div>

            ${chartHtml}

            <div class="grid grid-cols-3 gap-2 text-xs font-mono items-end">
              <div>
                <span class="text-[11px] text-slate-400 block">Entry</span>
                <strong class="text-white text-sm font-extrabold block mt-0.5">${formatAngkaLokal(item.max_beli_pagi)}</strong>
                ${openPx > 0 ? `<span class="text-[9px] text-[#00D67E] block">Open ${formatAngkaLokal(openPx)}</span>` : ""}
              </div>
              <div>
                <span class="text-[11px] text-slate-400 block mb-1">Target TP</span>
                <span class="inline-block w-full text-center bg-[#0D2B20] border border-[#184E3A] text-[#00E58B] font-bold py-1 px-2 rounded-lg text-xs">${formatAngkaLokal(item.target_tp)}</span>
              </div>
              <div>
                <span class="text-[11px] text-slate-400 block mb-1">Cut Loss SL</span>
                <span class="inline-block w-full text-center bg-[#2B1218] border border-[#4C1D28] text-rose-400 font-bold py-1 px-2 rounded-lg text-xs">${formatAngkaLokal(item.cut_loss)}</span>
              </div>
            </div>

            <div class="flex items-center justify-between pt-2 border-t border-stroke text-[11px] font-mono text-slate-400">
              <span>Call: ${tanggalCall} • ${jamUpdateWIB}</span>
              <button type="button" onclick="salinPlanEmiten('${item.ticker}')" class="text-[#00D67E] font-bold hover:underline">Salin Plan</button>
            </div>
          </div>`;
      }).join("")}
    </div>`;
}

function renderKartu(silentUpdate = false) {
  const container = document.getElementById("container-sinyal");
  if (!container) return;

  const isHalted = Boolean(appState.shock_halt || newsState.shock_halt);
  const animClass = !silentUpdate && !renderedOnceFlags.bpjs ? " animate-card" : "";

  const listByPrice = (appState.daftar_sinyal || []).filter(item => {
    const harga = Number(item.harga_close || 0);
    return maxHargaFilter === 0 || (harga > 0 && harga <= maxHargaFilter);
  });

  renderRekomendasiBPJS(listByPrice, animClass);

  if (isHalted) {
    setElText("count-reguler-bpjs", "0 emiten (HALT)");
    container.innerHTML = `
      <div class="bg-surface border border-rose-500/40 rounded-2xl p-8 text-center space-y-3">
        <span class="inline-block px-3 py-1 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 text-xs font-mono font-bold">
          ENTRY PAGI DINONAKTIFKAN SEMENTARA
        </span>
        <h3 class="text-base font-bold text-white">${newsState.headline_utama || appState.shock_headline || "Terdeteksi Guncangan Ekonomi / Pasar"}</h3>
        <p class="text-xs text-slate-300 max-w-lg mx-auto leading-relaxed">
          ${newsState.ringkasan_makro || appState.shock_reason || "Sistem proteksi makro menahan sinyal beli."}
        </p>
        <div class="pt-2">
          <button type="button" onclick="gantiMenu('berita')" class="bg-elevated hover:bg-stroke border border-stroke text-white text-xs font-semibold px-4 py-2 rounded-full transition">
            Lihat Berita & Makro →
          </button>
        </div>
      </div>`;
    return;
  }

  const filterStatus = document.getElementById("filter-status")?.value || "ALL";
  const list = listByPrice.filter(item =>
    filterStatus === "ALL" || item.sinyal === filterStatus
  );

  setElText("count-reguler-bpjs", `${list.length} emiten`);

  if (list.length === 0) {
    container.innerHTML = `
      <div class="bg-surface border border-stroke rounded-2xl p-10 text-center space-y-2">
        <p class="text-sm font-bold text-slate-200">
          ${maxHargaFilter > 0 ? `Tidak Ada Sinyal dengan Harga ≤ ${formatIdr(maxHargaFilter)}` : "Menunggu Pembaruan Otomatis 08:00 WIB"}
        </p>
        <p class="text-xs text-slate-400">
          ${maxHargaFilter > 0 ? "Naikkan batas filter harga atau pilih Semua." : "Sinyal diperbarui otomatis sebelum pembukaan pasar."}
        </p>
      </div>`;
    return;
  }

  renderedOnceFlags.bpjs = true;
  const jamUpdateWIB = formatWaktuWIB(appState.updated_at);

  container.innerHTML = list.map((rawItem, idx) => {
    const item = getMergedLiveSignal(rawItem, "BPJS");
    const isValid = item.sinyal === "VALID BPJS";
    const isWatch = item.sinyal === "WATCHLIST";
    const isAvoid = item.sinyal === "AVOID";
    const isHitTp = item.status_live_tpsl === "HIT TP";
    const isHitSl = item.status_live_tpsl === "HIT SL";

    const badgeStyle = isHitTp
      ? "bg-[#00D67E] text-[#05140E] border-[#00D67E]"
      : isHitSl
      ? "bg-rose-500 text-white border-rose-500"
      : isValid
      ? "bg-[#00D67E] text-[#05140E] border-[#00D67E]"
      : isWatch
      ? "bg-amber-400/15 text-amber-300 border-amber-400/40"
      : "bg-rose-500/15 text-rose-400 border-rose-500/40";

    const badgeLabel = isHitTp
      ? "HIT TP ✓"
      : isHitSl
      ? "HIT SL ✕"
      : (isValid ? "BUY" : item.sinyal);

    const tanggalCall = item.tanggal_call || appState.tanggal_bursa || "-";
    const ev = evaluasiKelayakanBPJS(item);
    const wrText = ev.wrStat.hasHistory ? `WR ${ev.wrStat.winrate}% (${ev.wrStat.tp}/${ev.wrStat.total})` : `Skor ${ev.skor}/100`;
    const isOpenDetail = expandedCards.has(item.ticker);
    const series = item.riwayat_harga || null;
    const intradaySeries = item.intraday_series || null;

    const openPx = Number(item.harga_open || 0);
    const livePx = Number(item.harga_live || item.harga_close || 0);
    const displayPct = Number(item.persen_live ?? item.persen_naik ?? 0);
    const chartTone = isHitSl || isAvoid || displayPct < 0 ? "rose" : isWatch ? "amber" : "mint";

    let gapBadgeClass = "bg-elevated text-slate-300 border-stroke";
    let gapBadgeText = "MENUNGGU 09:00";
    let gapDescText = "Otomatis terisi saat pembukaan bursa 09:00 WIB.";

    if (openPx > 0 || livePx !== Number(item.harga_close || 0)) {
      const gapPctStr = `${item.selisih_gap_persen >= 0 ? "+" : ""}${item.selisih_gap_persen}%`;
      if (item.status_gap === "LAYAK BELI" || openPx === 0) {
        gapBadgeClass = isHitSl
          ? "bg-rose-500/15 text-rose-400 border-rose-500/40"
          : "bg-[#0D2B20] text-[#00D67E] border-[#1B4B39]";
        gapBadgeText = isHitTp ? "HIT TP ✓" : isHitSl ? "HIT SL ✕" : (openPx > 0 ? "LAYAK BELI" : "LIVE TRACKING");
        gapDescText = openPx > 0
          ? `Open 09:00: ${formatIdr(openPx)} (Gap ${gapPctStr}) • Live: ${formatIdr(livePx)} (${item.status_live_tpsl})`
          : `Harga Live: ${formatIdr(livePx)} (${formatPersenDinamis(displayPct)}) • ${item.status_live_tpsl}`;
      } else {
        gapBadgeClass = "bg-rose-500/15 text-rose-400 border-rose-500/40";
        gapBadgeText = "LEWATI GAP";
        gapDescText = `Open 09:00: ${formatIdr(openPx)} (Gap ${gapPctStr}) melewati Max Entry ${formatIdr(item.max_beli_pagi)}.`;
      }
    }

    const chartHtml = buatChartSinyalSVG(`bpjs_main_${item.ticker}_${idx}`, {
      ticker: item.ticker,
      price: livePx,
      pct: displayPct,
      tone: chartTone,
      series,
      intradaySeries,
      signalPayload: {
        ticker: item.ticker,
        strategyType: "BPJS",
        badge: isValid ? "BUY" : item.sinyal,
        subtitle: `${item.status_bandar || "Akumulasi Bandar"} • Dom Top 3: ${item.dominasi_top3}%`,
        close: item.harga_close,
        live: livePx,
        open: openPx,
        pct: displayPct,
        entry: item.max_beli_pagi,
        tp: item.target_tp,
        sl: item.cut_loss,
        reason: item.alasan || "-",
        series,
        intradaySeries
      }
    });

    const buyersHtml = (item.top_buyers || []).map(b => `
      <div class="flex justify-between items-center text-[11px] py-1.5 border-b border-stroke/60 last:border-0">
        <span class="font-mono font-bold text-[#00D67E]">${b.kode} <span class="text-slate-400 font-normal">@${b.buy_avg} (${b.avg_order_juta || 0}jt)</span></span>
        <span class="font-mono text-slate-200">+${b.net_miliar}M</span>
      </div>`).join("") || `<p class="text-[11px] text-slate-500 py-2">-</p>`;

    const sellersHtml = (item.top_sellers || []).map(s => `
      <div class="flex justify-between items-center text-[11px] py-1.5 border-b border-stroke/60 last:border-0">
        <span class="font-mono font-bold text-rose-400">${s.kode}</span>
        <span class="font-mono text-slate-300">${s.net_miliar}M</span>
      </div>`).join("") || `<p class="text-[11px] text-slate-500 py-2">-</p>`;

    return `
      <article class="signal-card bg-surface border border-stroke rounded-2xl p-4 sm:p-5 space-y-3.5${animClass}">
        <div class="flex justify-between items-start gap-2.5">
          <div class="flex items-center gap-3 min-w-0">
            <div class="h-10 w-10 shrink-0 rounded-xl bg-white text-[#080D0B] font-mono font-extrabold text-xs flex items-center justify-center shadow-sm">
              ${escapeHtmlAttr(item.ticker)}
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <h2 class="text-lg sm:text-xl font-extrabold font-mono text-white tracking-tight">${item.ticker}</h2>
                <span class="text-xs font-mono font-bold ${displayPct >= 0 ? 'text-[#00D67E]' : 'text-rose-400'}">${formatPersenDinamis(displayPct)}</span>
                <span class="px-2 py-0.5 rounded-full bg-elevated border border-stroke text-[10px] font-mono text-slate-200">${formatIdr(livePx)}</span>
                <span class="px-2 py-0.5 rounded-full bg-elevated border border-stroke text-[10px] font-mono text-slate-300">${wrText}</span>
              </div>
              <p class="text-xs text-slate-400 truncate mt-0.5">
                ${escapeHtmlAttr(item.nama_perusahaan || item.status_bandar || "Akumulasi Bandar")} • Dom Top 3: <span class="text-white font-mono">${item.dominasi_top3}%</span>
              </p>
            </div>
          </div>
          <span class="px-3.5 py-1 text-xs font-mono font-extrabold rounded-lg border shrink-0 ${badgeStyle}">${badgeLabel}</span>
        </div>

        ${chartHtml}

        <div class="grid grid-cols-3 gap-2.5 text-xs font-mono items-end">
          <div>
            <span class="text-[11px] text-slate-400 block">Entry</span>
            <strong class="text-white text-base sm:text-lg font-extrabold block mt-0.5">${formatAngkaLokal(item.max_beli_pagi)}</strong>
            <span class="text-[9px] text-slate-400 block">Close ${formatAngkaLokal(item.harga_close)}</span>
          </div>
          <div>
            <span class="text-[11px] text-slate-400 block mb-1">Target TP</span>
            <span class="inline-block w-full text-center bg-[#0D2B20] border border-[#184E3A] text-[#00E58B] font-extrabold py-1.5 px-2 rounded-lg text-sm">
              ${formatAngkaLokal(item.target_tp)}
            </span>
            <span class="text-[9px] text-slate-500 block text-center mt-0.5">Avg ${item.buy_avg_bandar}</span>
          </div>
          <div>
            <span class="text-[11px] text-slate-400 block mb-1">Cut Loss SL</span>
            <span class="inline-block w-full text-center bg-[#2B1218] border border-[#4C1D28] text-rose-400 font-extrabold py-1.5 px-2 rounded-lg text-sm">
              ${formatAngkaLokal(item.cut_loss)}
            </span>
            <span class="text-[9px] text-slate-500 block text-center mt-0.5">Val ${item.nilai_transaksi_miliar}M</span>
          </div>
        </div>

        <div class="bg-canvas border border-stroke rounded-xl px-3.5 py-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-[11px] font-semibold text-slate-200">Open 09:00 WIB:</span>
              <strong class="text-xs font-mono ${openPx > 0 ? 'text-white' : 'text-slate-400'}">${openPx > 0 ? formatIdr(openPx) : '-'}</strong>
            </div>
            <span class="text-[10px] font-mono px-2.5 py-0.5 rounded-full border font-bold shrink-0 ${gapBadgeClass}">
              ${gapBadgeText}
            </span>
          </div>
          <p class="text-[11px] font-mono ${openPx > 0 ? (item.status_gap === 'LAYAK BELI' && !isHitSl ? 'text-[#00D67E]' : 'text-rose-400') : 'text-slate-400'} mt-1">
            ${gapDescText}
          </p>
        </div>

        <div class="${isOpenDetail ? 'space-y-3 pt-1' : 'hidden'}">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-canvas p-3.5 rounded-xl border border-stroke">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-[#00D67E] block mb-1.5">Top 5 Net Buyer</span>
              ${buyersHtml}
            </div>
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-rose-400 block mb-1.5">Top 5 Net Seller</span>
              ${sellersHtml}
            </div>
          </div>

          <div class="bg-canvas border border-stroke px-3.5 py-3 rounded-xl">
            <span class="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold block mb-0.5">Analisis (${tanggalCall} • ${jamUpdateWIB})</span>
            <p class="text-xs text-slate-200 leading-relaxed">${item.alasan}</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-stroke text-xs">
          <div class="flex items-center gap-2">
            <button type="button" onclick="toggleDetailEmiten('${item.ticker}')" class="bg-elevated hover:bg-stroke border border-stroke text-white font-semibold px-3.5 py-1.5 rounded-full transition">
              ${isOpenDetail ? 'Tutup Detail ▲' : 'Detail & Broksum ▼'}
            </button>
            <button type="button" onclick="salinPlanEmiten('${item.ticker}')" class="bg-canvas hover:bg-elevated border border-stroke text-slate-300 font-semibold px-3.5 py-1.5 rounded-full transition">
              Salin
            </button>
          </div>
          <div class="flex items-center gap-2.5 font-mono text-[11px]">
            <button type="button" onclick="bukaModalChartByKey('bpjs_main_${item.ticker}_${idx}')" class="text-[#00D67E] font-bold hover:underline">Chart TP/SL ⤢</button>
            <span class="text-slate-600">|</span>
            <a href="https://www.tradingview.com/chart/?symbol=IDX:${item.ticker}" target="_blank" rel="noopener" class="text-slate-300 hover:text-[#00D67E] hover:underline">TradingView ↗</a>
          </div>
        </div>
      </article>`;
  }).join("");
}

function renderFunnel() {
  setElText("ai-funnel-reason", appState.alasan_seleksi_ai || "Belum ada ringkasan seleksi.");
  const tbody = document.getElementById("tabel-funnel");
  if (!tbody) return;

  const list = appState.funnel_tahap1 || [];
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-slate-500">Belum ada data penyaringan pasar.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(s => `
    <tr class="${s.dipilih_ai ? 'bg-[#0D2B20]/40' : ''}">
      <td class="py-2.5 px-4 font-bold text-white">${s.ticker}</td>
      <td class="py-2.5 px-4 text-slate-300">${s.harga_close || '-'}</td>
      <td class="py-2.5 px-4 ${s.persen_naik >= 0 ? 'text-[#00D67E]' : 'text-rose-400'}">${s.persen_naik >= 0 ? '+' : ''}${s.persen_naik}%</td>
      <td class="py-2.5 px-4 text-slate-300">${s.nilai_transaksi_miliar}M</td>
      <td class="py-2.5 px-4">
        ${s.dipilih_ai
          ? '<span class="px-2.5 py-0.5 rounded-full bg-[#0D2B20] text-[#00D67E] border border-[#1B4B39] text-[10px] font-bold">TERPILIH</span>'
          : '<span class="text-slate-500 text-[10px]">Cadangan</span>'}
      </td>
    </tr>`).join("");
}
