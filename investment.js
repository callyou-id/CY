code = r'''/* =========================================================
   call you — STAR GROUP | Modul Investment +50% (investment.js)
   Seleksi Multibagger & Katalis Korporasi (Insider & Smart Money,
   Akuisisi, Rights Issue, Pertumbuhan EPS), Kartu Kandidat, & Salin Plan
   ========================================================= */

function renderInvestment(silentUpdate = false) {
  const container = document.getElementById("container-investment");
  const badgeEl = document.getElementById("badge-investment");
  const tglEl = document.getElementById("inv-tanggal-bursa");
  const regimeEl = document.getElementById("inv-regime-badge");
  const stratEl = document.getElementById("inv-ringkasan-strategi");
  const katalisBox = document.getElementById("box-katalis-korporasi");
  if (!container) return;

  const animClass = !silentUpdate && !renderedOnceFlags.inv ? " animate-card" : "";
  const listRaw = Array.isArray(investmentState.daftar_investment) ? investmentState.daftar_investment : [];
  if (badgeEl) badgeEl.textContent = String(listRaw.length);

  if (tglEl) {
    const jamInv = formatWaktuWIB(investmentState.updated_at);
    tglEl.textContent = investmentState.tanggal_bursa && investmentState.tanggal_bursa !== "-"
      ? `Acuan: ${investmentState.tanggal_bursa} • ${jamInv}`
      : "Acuan: -";
  }

  if (regimeEl) {
    const reg = investmentState.macro_regime || newsState.regime || "NORMAL";
    const rScore = investmentState.macro_risk_score || newsState.risk_score || 3;
    regimeEl.textContent = `${reg} • RISK ${rScore}/10`;
    regimeEl.className = (investmentState.shock_halt || newsState.shock_halt)
      ? "self-start sm:self-center px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-rose-500/15 text-rose-400 border border-rose-500/40 shrink-0"
      : "self-start sm:self-center px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-[#0D2B20] text-[#00D67E] border border-[#1B4B39] shrink-0";
  }

  if (stratEl) {
    stratEl.textContent = investmentState.ringkasan_strategi || "Seleksi saham berpotensi +50% hingga multibagger berbasis jejak insider/pengendali bereputasi bersih, katalis akuisisi/backdoor, rights issue injeksi aset, dan pertumbuhan EPS.";
  }

  const pilarFilterEl = document.getElementById("filter-inv-pilar");
  if (pilarFilterEl && !pilarFilterEl.querySelector('option[value="INSIDER_SMART_MONEY"]')) {
    const optInsider = document.createElement("option");
    optInsider.value = "INSIDER_SMART_MONEY";
    optInsider.textContent = "Pilar: Insider & Smart Money";
    pilarFilterEl.insertBefore(optInsider, pilarFilterEl.children[1] || null);
  }

  const pilarFilter = pilarFilterEl?.value || "ALL";
  const statusFilter = document.getElementById("filter-inv-status")?.value || "ALL";

  const mergedList = listRaw.map(rawItem => getMergedLiveSignal(rawItem, "INVESTMENT"));

  const filtered = mergedList.filter(item => {
    const harga = Number(item.harga_live || item.harga_close || 0);
    const matchHarga = maxHargaFilter === 0 || (harga > 0 && harga <= maxHargaFilter);
    const matchPilar = pilarFilter === "ALL" || String(item.pilar_utama || "").toUpperCase() === pilarFilter;
    const matchStatus = statusFilter === "ALL" || String(item.status_kelayakan || "").toUpperCase() === statusFilter;
    return matchHarga && matchPilar && matchStatus;
  });

  setElText("count-investment-list", `${filtered.length} emiten`);

  if (investmentState.shock_halt || newsState.shock_halt) {
    container.innerHTML = `
      <div class="md:col-span-2 bg-surface border border-rose-500/40 rounded-2xl p-8 text-center space-y-2">
        <span class="inline-block px-3 py-1 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[10px] font-mono font-bold">AKUMULASI DITAHAN — MACRO RISK GUARD</span>
        <p class="text-sm font-bold text-white">Rencana Akumulasi Jangka Menengah Ditunda Sementara</p>
        <p class="text-xs text-slate-400 max-w-lg mx-auto">${newsState.ringkasan_makro || "Terdeteksi volatilitas atau tekanan makro."}</p>
      </div>`;
  } else if (filtered.length === 0) {
    container.innerHTML = `
      <div class="md:col-span-2 bg-surface border border-stroke rounded-2xl p-10 text-center space-y-2">
        <p class="text-sm font-bold text-slate-200">
          ${maxHargaFilter > 0 ? `Tidak Ada Kandidat Investment dengan Harga ≤ ${formatIdr(maxHargaFilter)}` : "Belum Ada Kandidat Investment (+50% / Multibagger)"}
        </p>
        <p class="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
          Ubah filter pilar/harga atau tunggu pembaruan jadwal berikutnya.
        </p>
      </div>`;
  } else {
    renderedOnceFlags.inv = true;
    container.innerHTML = filtered.map((item, idx) => {
      const isHigh = String(item.status_kelayakan || "").toUpperCase().includes("HIGH");
      const isHitTp = item.status_live_tpsl === "HIT TP";
      const isHitSl = item.status_live_tpsl === "HIT SL";

      const badgeKelayakan = isHitTp
        ? "bg-[#00D67E] text-[#05140E] border-[#00D67E]"
        : isHitSl
        ? "bg-rose-500 text-white border-rose-500"
        : isHigh
        ? "bg-[#00D67E] text-[#05140E] border-[#00D67E]"
        : "bg-[#0D2B20] text-[#00D67E] border-[#1B4B39]";

      const badgeLabel = isHitTp
        ? "HIT TP ✓"
        : isHitSl
        ? "HIT SL ✕"
        : (isHigh ? "BUY +50%" : "ACCUMULATE");

      const ret1mStr = typeof item.ret_1m_pct === "number"
        ? `<span class="${item.ret_1m_pct >= 0 ? 'text-[#00D67E]' : 'text-rose-400'} font-bold">${item.ret_1m_pct >= 0 ? '+' : ''}${item.ret_1m_pct}%</span>`
        : `<span class="text-slate-400">-</span>`;
      const ret3mStr = typeof item.ret_3m_pct === "number"
        ? `<span class="${item.ret_3m_pct >= 0 ? 'text-[#00D67E]' : 'text-rose-400'} font-bold">${item.ret_3m_pct >= 0 ? '+' : ''}${item.ret_3m_pct}%</span>`
        : `<span class="text-slate-400">-</span>`;

      const insiderTokoh = String(item.insider_tokoh || "").trim();
      const insiderKategori = String(item.insider_kategori || "").toUpperCase();
      const insiderRoleLabel = insiderKategori === "INSIDER_KSEI_VALUE"
        ? "INSIDER KSEI (>5%)"
        : insiderKategori === "PENGENDALI_KONGLOMERASI"
        ? "PENGENDALI GRUP"
        : insiderKategori === "ANALIS_FUNDAMENTAL_PUBLIK"
        ? "KATALIS TOKOH"
        : "SMART MONEY";

      const insiderBadgeHtml = insiderTokoh
        ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-[10px] font-mono font-bold text-amber-300">
            ★ ${escapeHtmlAttr(insiderTokoh)}
           </span>`
        : "";

      const pucukWarningHtml = item.warning_pucuk
        ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/35 text-[10px] font-mono font-bold text-rose-300">
            ⚠ NAIK >35% (1B)
           </span>`
        : "";

      const insiderBoxHtml = insiderTokoh
        ? `<div class="pt-1.5 border-t border-stroke">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">Jejak Insider / Tokoh</span>
              <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/25">${insiderRoleLabel}</span>
            </div>
            <p class="text-[11px] text-slate-200 leading-relaxed mt-0.5">${escapeHtmlAttr(item.insider_catatan || `${insiderTokoh} tercatat terkait pada emiten ini dengan dukungan fundamental & likuiditas terjaga.`)}</p>
          </div>`
        : "";

      const series = item.riwayat_harga || null;
      const intradaySeries = item.intraday_series || item.series_intraday || null;
      const livePx = Number(item.harga_live || item.harga_close || 0);
      const closePrev = Number(item.harga_close || 0);

      let livePct = Number(item.persen_live ?? 0);
      if (livePx > 0 && closePrev > 0 && livePx !== closePrev && livePct === 0) {
        livePct = Number((((livePx - closePrev) / closePrev) * 100).toFixed(2));
      } else if (livePct === 0 && typeof item.persen_naik === "number" && item.persen_naik !== 0) {
        livePct = item.persen_naik;
      }

      const chartHtml = buatChartSinyalSVG(`inv_${item.ticker}_${idx}`, {
        ticker: item.ticker,
        price: livePx,
        pct: livePct,
        tone: isHitSl || livePct < -0.5 ? "rose" : "mint",
        series,
        intradaySeries,
        signalPayload: {
          ticker: item.ticker,
          strategyType: "INVESTMENT",
          badge: badgeLabel,
          subtitle: `${item.label_pilar || "Katalis Korporasi"} • ${item.horizon_estimasi || "2 - 6 Bulan"}`,
          close: item.harga_close,
          live: livePx,
          open: item.harga_open || 0,
          pct: livePct,
          entry: item.area_akumulasi_max || item.harga_close,
          tp: item.target_tp_50,
          sl: item.batas_invalidasi_sl,
          reason: item.katalis_korporasi || "-",
          series,
          intradaySeries
        }
      });

      return `
        <article class="signal-card bg-surface border border-stroke rounded-2xl p-4 sm:p-5 space-y-3.5${animClass} flex flex-col justify-between">
          <div class="space-y-3.5">
            <div class="flex items-start justify-between gap-2.5">
              <div class="flex items-center gap-3 min-w-0">
                <div class="h-10 w-10 shrink-0 rounded-xl bg-white text-[#080D0B] font-mono font-extrabold text-xs flex items-center justify-center shadow-sm">
                  ${escapeHtmlAttr(item.ticker)}
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <h3 class="text-lg font-extrabold font-mono text-white tracking-tight">${item.ticker}</h3>
                    <span class="text-xs font-mono font-bold ${livePct >= 0 ? 'text-[#00D67E]' : 'text-rose-400'}">${formatPersenDinamis(livePct)}</span>
                    <span class="px-2 py-0.5 rounded-full bg-elevated border border-stroke text-[10px] font-mono text-slate-200">${formatIdr(livePx)}</span>
                    <span class="px-2 py-0.5 rounded-full bg-elevated border border-stroke text-[10px] font-mono font-bold text-[#00D67E]">SKOR ${item.skor_multibagger || 75}/100</span>
                    ${insiderBadgeHtml}
                    ${pucukWarningHtml}
                  </div>
                  <p class="text-[11px] text-slate-400 truncate mt-0.5">${escapeHtmlAttr(item.label_pilar || "Katalis Korporasi")} • ${escapeHtmlAttr(item.horizon_estimasi || "2 - 6 Bulan")}</p>
                </div>
              </div>
              <span class="px-3 py-1 text-[10px] font-mono font-extrabold rounded-lg border shrink-0 ${badgeKelayakan}">${badgeLabel}</span>
            </div>

            ${chartHtml}

            <div class="grid grid-cols-3 gap-2 text-xs font-mono">
              <div class="bg-canvas border border-stroke rounded-xl p-2.5">
                <span class="text-[10px] text-slate-400 block">Akumulasi</span>
                <strong class="text-white text-xs block mt-0.5">${formatIdr(item.area_akumulasi_min || item.harga_close)}–${formatIdr(item.area_akumulasi_max || item.harga_close)}</strong>
                <span class="text-[9px] text-[#00D67E] block">Live ${formatIdr(livePx)}</span>
              </div>
              <div class="bg-[#0D2B20] border border-[#184E3A] rounded-xl p-2.5">
                <span class="text-[10px] text-slate-300 block">Target +50%</span>
                <strong class="text-[#00E58B] text-xs block mt-0.5">${formatIdr(item.target_tp_50)}</strong>
                <span class="text-[9px] text-[#00D67E]/80">+25%: ${formatIdr(item.target_tp_25)}</span>
              </div>
              <div class="bg-[#2B1218] border border-[#4C1D28] rounded-xl p-2.5">
                <span class="text-[10px] text-slate-300 block">Cut Loss SL</span>
                <strong class="text-rose-400 text-xs block mt-0.5">${formatIdr(item.batas_invalidasi_sl)}</strong>
                <span class="text-[9px] text-rose-300/80">1B ${ret1mStr} • 3B ${ret3mStr}</span>
              </div>
            </div>

            <div class="bg-canvas border border-stroke px-3.5 py-3 rounded-xl space-y-1.5">
              <div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-mono uppercase tracking-wider text-[#00D67E] font-bold">Katalis Korporasi & EPS</span>
                  <span class="text-[9px] font-mono text-slate-400">${escapeHtmlAttr(item.eps_status || "")}</span>
                </div>
                <p class="text-xs text-slate-200 leading-relaxed mt-0.5">${item.katalis_korporasi || "-"}</p>
              </div>
              ${insiderBoxHtml}
              <div class="pt-1.5 border-t border-stroke">
                <span class="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold block">Risiko Utama</span>
                <p class="text-[11px] text-slate-300 leading-relaxed">${item.risiko_utama || "-"}</p>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stroke text-xs">
            <button type="button" onclick="salinPlanInvestment('${item.ticker}')" class="bg-elevated hover:bg-stroke border border-stroke text-slate-200 font-semibold px-3.5 py-1.5 rounded-full transition">
              Salin Plan
            </button>
            <div class="flex items-center gap-2.5 font-mono text-[11px]">
              <a href="https://www.tradingview.com/chart/?symbol=IDX:${item.ticker}" target="_blank" rel="noopener" class="text-slate-300 hover:text-[#00D67E] hover:underline">TradingView ↗</a>
              <span class="text-slate-600">|</span>
              <a href="https://stockbit.com/symbol/${item.ticker}" target="_blank" rel="noopener" class="text-slate-300 hover:text-[#00D67E] hover:underline">Stockbit ↗</a>
            </div>
          </div>
        </article>`;
    }).join("");
  }

  if (katalisBox) {
    const newsCorp = Array.isArray(investmentState.katalis_berita_terdeteksi) ? investmentState.katalis_berita_terdeteksi : [];
    katalisBox.innerHTML = `
      <div class="flex items-center justify-between gap-2 border-b border-stroke pb-2.5">
        <div>
          <h3 class="text-xs sm:text-sm font-bold text-white">Berita Katalis Korporasi & Insider</h3>
          <p class="text-[11px] text-slate-400">Akuisisi, pengendali konglomerasi, keterbukaan KSEI, rights issue, & pertumbuhan EPS</p>
        </div>
        <span class="text-[10px] font-mono text-slate-400">${newsCorp.length} berita</span>
      </div>
      ${newsCorp.length === 0
        ? `<p class="text-xs text-slate-400 py-2">Belum ada berita katalis korporasi khusus pada siklus terakhir.</p>`
        : `<div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            ${newsCorp.map(n => `
              <div class="bg-canvas border border-stroke rounded-xl p-3 flex flex-col justify-between gap-2">
                <div>
                  <p class="text-xs font-bold text-white leading-snug">${escapeHtmlAttr(n.judul || "-")}</p>
                  <p class="text-[11px] text-slate-400 mt-1 line-clamp-2">${escapeHtmlAttr(n.desc || "")}</p>
                </div>
                <div class="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-stroke">
                  <span>${escapeHtmlAttr(n.sumber || "Berita")} • ${escapeHtmlAttr(n.waktu || "")}</span>
                  ${n.link ? `<a href="${escapeHtmlAttr(n.link)}" target="_blank" rel="noopener" class="text-[#00D67E] hover:underline">Sumber ↗</a>` : ""}
                </div>
              </div>`).join("")}
          </div>`
      }`;
  }
}

function salinPlanInvestment(ticker) {
  const raw = (investmentState.daftar_investment || []).find(x => x.ticker === ticker);
  if (!raw) return;
  const item = getMergedLiveSignal(raw, "INVESTMENT");
  const insiderLine = item.insider_tokoh
    ? `Jejak Insider / Tokoh: ${item.insider_tokoh} (${item.insider_catatan || '-'})`
    : null;
  const teks = [
    `INVESTMENT (+50% / MULTIBAGGER) — call you (STAR GROUP)`,
    `Tanggal Call: ${item.tanggal_call || investmentState.tanggal_bursa || '-'} (${item.jam_call || '-'})`,
    `Emiten: ${item.ticker} [${item.status_kelayakan || 'ACCUMULATE WATCH'} • Skor ${item.skor_multibagger || 75}/100]`,
    `Pilar Katalis: ${item.label_pilar || item.pilar_utama || '-'}`,
    ...(insiderLine ? [insiderLine] : []),
    `Harga Live / Acuan: ${formatIdr(item.harga_live || item.harga_close)} (${formatPersenDinamis(item.persen_live)}) | EPS: ${item.eps_status || '-'}`,
    `Area Akumulasi Bertahap: ${formatIdr(item.area_akumulasi_min)} – ${formatIdr(item.area_akumulasi_max)}`,
    `Target Bertahap: +25% (${formatIdr(item.target_tp_25)}) | +50% (${formatIdr(item.target_tp_50)}) | Multibagger (${formatIdr(item.target_multibagger)})`,
    `Batas Invalidasi / SL: ${formatIdr(item.batas_invalidasi_sl)} | Horizon: ${item.horizon_estimasi || '2 - 6 Bulan'}`,
    `Katalis: ${item.katalis_korporasi || '-'}`,
    `Risiko: ${item.risiko_utama || '-'}`
  ].join("\n");
  navigator.clipboard.writeText(teks);
  showToast(`Plan Investment ${ticker} disalin.`, "ok");
}
'''
with open("investment.js", "w", encoding="utf-8") as f:
    f.write(code)
print("Saved investment.js successfully")
