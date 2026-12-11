(function () {
  "use strict";

  const STORAGE_KEY = "aura_win_finance_ledger_v1";
  const COURIER_CATEGORY = "Courier / Shipping";

  const TAB_META = {
    analytics: {
      title: "Analytics",
      subtitle: "Sales, purchases, expenses, partner withdrawals & balance stock"
    },
    sales: {
      title: "Sales & Combos",
      subtitle: "Record item sales, combo sales, and damaged/sample stock separately"
    },
    purchases: {
      title: "Purchases",
      subtitle: "Record stock purchases by item and supplier"
    },
    expenses: {
      title: "Expenses",
      subtitle: "Record shipping, ads, travel, and other expenses"
    },
    withdrawals: {
      title: "Partner Withdrawals",
      subtitle: "Track cash taken by partners"
    },
    master: {
      title: "Items & Suppliers",
      subtitle: "Manage selling prices, suppliers, and combo packages"
    }
  };

  let state = loadState();
  let saleMode = "single";
  let adjMode = "damage";
  let hideValues = true;

  function cloneSeed() {
    return JSON.parse(JSON.stringify(window.AURA_WIN_SEED));
  }

  function loadState() {
    try {
      const seed = cloneSeed();
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return seed;
      const parsed = JSON.parse(raw);

      const purchases = Array.isArray(parsed.purchases) ? parsed.purchases : [];
      let suppliers = Array.isArray(parsed.suppliers) ? parsed.suppliers : seed.suppliers;
      const supNames = new Set(suppliers.map((s) => s.name));
      purchases.forEach((p) => {
        if (p.supplier && !supNames.has(p.supplier)) {
          supNames.add(p.supplier);
          suppliers.push({ id: uid("sup"), name: p.supplier, contact: "" });
        }
      });

      return {
        items: Array.isArray(parsed.items) ? parsed.items : seed.items,
        suppliers,
        combos: Array.isArray(parsed.combos) ? parsed.combos : seed.combos,
        purchases,
        sales: Array.isArray(parsed.sales) ? parsed.sales : [],
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
        partners: Array.isArray(parsed.partners) && parsed.partners.length ? parsed.partners : seed.partners,
        expenseCategories: Array.isArray(parsed.expenseCategories) && parsed.expenseCategories.length ? parsed.expenseCategories : seed.expenseCategories,
        withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : [],
        adjustments: Array.isArray(parsed.adjustments) ? parsed.adjustments : [],
        openingBalance: Number(parsed.openingBalance) || 0
      };
    } catch (err) {
      return cloneSeed();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function setSyncStatus(mode, text) {
    const badge = document.getElementById("syncBadge");
    const label = document.getElementById("syncStatusText");
    if (!badge || !label) return;
    badge.classList.remove("is-syncing", "is-offline");
    if (mode === "syncing") badge.classList.add("is-syncing");
    if (mode === "offline") badge.classList.add("is-offline");
    label.textContent = text;
  }

  async function syncUpsert(entity, rows) {
    if (!window.AuraWinSupabase) return;
    const arr = Array.isArray(rows) ? rows : [rows];
    if (!arr.length) return;
    setSyncStatus("syncing", "Syncing...");
    try {
      await window.AuraWinSupabase.upsertRows(entity, arr);
      setSyncStatus("connected", "Supabase Connected");
    } catch (err) {
      console.error("Supabase upsert error:", err);
      setSyncStatus("offline", "Offline (Saved Locally)");
    }
  }

  async function syncDelete(entity, id) {
    if (!window.AuraWinSupabase) return;
    setSyncStatus("syncing", "Syncing...");
    try {
      await window.AuraWinSupabase.deleteRow(entity, id);
      setSyncStatus("connected", "Supabase Connected");
    } catch (err) {
      console.error("Supabase delete error:", err);
      setSyncStatus("offline", "Offline (Saved Locally)");
    }
  }

  async function connectAndSyncSupabase() {
    if (!window.AuraWinSupabase) return;
    setSyncStatus("syncing", "Syncing Supabase...");
    try {
      const remote = await window.AuraWinSupabase.fetchAll();
      if (remote.items && remote.items.length) {
        state = {
          items: remote.items,
          suppliers: remote.suppliers || [],
          combos: remote.combos || [],
          purchases: remote.purchases || [],
          sales: remote.sales || [],
          expenses: remote.expenses || [],
          partners: remote.partners && remote.partners.length ? remote.partners : cloneSeed().partners,
          expenseCategories: remote.expenseCategories && remote.expenseCategories.length ? remote.expenseCategories : cloneSeed().expenseCategories,
          withdrawals: remote.withdrawals || [],
          adjustments: remote.adjustments || [],
          openingBalance: Number(remote.openingBalance) || 0
        };
        saveState();
        renderAll();
      }
      setSyncStatus("connected", "Supabase Connected");
    } catch (err) {
      console.error("Supabase initial sync error:", err);
      setSyncStatus("offline", "Offline (Saved Locally)");
    }
  }

  function uid(prefix) {
    return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
  }

  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function fmtMoney(n) {
    const val = Number(n) || 0;
    const sign = val < 0 ? "-" : "";
    return sign + "₹" + Math.abs(val).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtInt(n) {
    return (Number(n) || 0).toLocaleString("en-IN");
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    const box = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function computeSaleSubtotal(s) {
    return (Number(s.qty) || 0) * (Number(s.unitPrice) || 0);
  }

  function computeSaleTotal(s) {
    return computeSaleSubtotal(s) + (Number(s.delivery) || 0);
  }

  function computePurchaseTotal(p) {
    return (Number(p.qty) || 0) * (Number(p.unitCost) || 0);
  }

  function computeInventory() {
    const comboMap = new Map();
    state.combos.forEach((c) => comboMap.set(c.name, c));

    const itemOrder = [];
    const seen = new Set();
    const ensureItem = (name) => {
      if (!name || seen.has(name)) return;
      seen.add(name);
      itemOrder.push(name);
    };

    state.items.forEach((i) => ensureItem(i.name));
    state.purchases.forEach((p) => ensureItem(p.item));

    const map = new Map();
    const openingMap = new Map();
    state.items.forEach((i) => openingMap.set(i.name, Number(i.openingStock) || 0));

    itemOrder.forEach((name) => {
      map.set(name, {
        item: name,
        openingStock: openingMap.get(name) || 0,
        purchasedQty: 0,
        purchaseSpend: 0,
        directSalesQty: 0,
        comboSalesQty: 0,
        damageQty: 0,
        sampleQty: 0,
        lossQty: 0,
        balanceStock: 0,
        avgCost: 0,
        stockValue: 0
      });
    });

    state.purchases.forEach((p) => {
      ensureItem(p.item);
      const row = map.get(p.item);
      row.purchasedQty += Number(p.qty) || 0;
      row.purchaseSpend += computePurchaseTotal(p);
    });

    state.sales.forEach((s) => {
      const combo = comboMap.get(s.itemName);
      if (s.isCombo || combo) {
        if (combo && Array.isArray(combo.components)) {
          combo.components.forEach((comp) => {
            ensureItem(comp.item);
            const row = map.get(comp.item);
            if (row) row.comboSalesQty += (Number(s.qty) || 0) * (Number(comp.qty) || 1);
          });
        }
      } else {
        ensureItem(s.itemName);
        const row = map.get(s.itemName);
        if (row) row.directSalesQty += Number(s.qty) || 0;
      }
    });

    (state.adjustments || []).forEach((a) => {
      ensureItem(a.item);
      const row = map.get(a.item);
      if (!row) return;
      const q = Number(a.qty) || 0;
      if (a.type === "sample") row.sampleQty += q;
      else row.damageQty += q;
      row.lossQty += q;
    });

    let totalOpening = 0;
    let totalPurchased = 0;
    let totalDirect = 0;
    let totalCombo = 0;
    let totalLoss = 0;
    let totalBalance = 0;
    let totalValuation = 0;

    const rows = itemOrder.map((name) => {
      const r = map.get(name);
      r.balanceStock = r.openingStock + r.purchasedQty - r.directSalesQty - r.comboSalesQty - r.lossQty;
      r.avgCost = r.purchasedQty > 0 ? r.purchaseSpend / r.purchasedQty : 0;
      r.stockValue = r.balanceStock > 0 ? r.balanceStock * r.avgCost : 0;

      totalOpening += r.openingStock;
      totalPurchased += r.purchasedQty;
      totalDirect += r.directSalesQty;
      totalCombo += r.comboSalesQty;
      totalLoss += r.lossQty;
      totalBalance += r.balanceStock;
      totalValuation += r.stockValue;
      return r;
    });

    return {
      rows,
      byName: map,
      totals: { totalOpening, totalPurchased, totalDirect, totalCombo, totalLoss, totalBalance, totalValuation }
    };
  }

  function computeLeveledSalesBreakdown(sales) {
    const direct = { orders: 0, qty: 0, subtotal: 0, delivery: 0, total: 0 };
    const combo = { orders: 0, qty: 0, unpackedUnits: 0, subtotal: 0, delivery: 0, total: 0 };
    const comboMap = new Map();
    state.combos.forEach((c) => comboMap.set(c.name, c));

    sales.forEach((s) => {
      const sub = computeSaleSubtotal(s);
      const del = Number(s.delivery) || 0;
      const tot = sub + del;
      const q = Number(s.qty) || 0;
      const isCombo = Boolean(s.isCombo || comboMap.has(s.itemName));

      if (isCombo) {
        const cObj = comboMap.get(s.itemName);
        const pcs = cObj ? cObj.components.reduce((a, c) => a + (Number(c.qty) || 1), 0) : 1;
        combo.orders += 1;
        combo.qty += q;
        combo.unpackedUnits += q * pcs;
        combo.subtotal += sub;
        combo.delivery += del;
        combo.total += tot;
      } else {
        direct.orders += 1;
        direct.qty += q;
        direct.subtotal += sub;
        direct.delivery += del;
        direct.total += tot;
      }
    });

    return {
      direct,
      combo,
      combined: {
        orders: direct.orders + combo.orders,
        subtotal: direct.subtotal + combo.subtotal,
        delivery: direct.delivery + combo.delivery,
        total: direct.total + combo.total
      }
    };
  }

  function renderKpiCards(containerId, cards) {
    document.getElementById(containerId).innerHTML = cards
      .map(
        (c) => `
      <div class="kpi-card ${c.accent ? "kpi-card--accent" : ""}">
        <span class="kpi-label">${escapeHtml(c.label)}</span>
        <strong class="kpi-value ${c.color ? "kpi-value--" + c.color : ""}">${escapeHtml(c.value)}</strong>
        <span class="kpi-sub">${escapeHtml(c.sub || "")}</span>
      </div>`
      )
      .join("");
  }

  /* ANALYTICS */
  function renderAnalytics() {
    const inv = computeInventory();
    const leveled = computeLeveledSalesBreakdown(state.sales);

    const totalSales = leveled.combined.total;
    const totalPurchases = state.purchases.reduce((acc, p) => acc + computePurchaseTotal(p), 0);
    const totalExpenses = state.expenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
    const totalWithdrawals = state.withdrawals.reduce((acc, w) => acc + (Number(w.amount) || 0), 0);

    const openingBal = Number(state.openingBalance) || 0;
    const netCash = openingBal + totalSales - totalPurchases - totalExpenses;
    const netProfit = netCash + inv.totals.totalValuation;

    document.getElementById("financialSummaryBlock").classList.toggle("is-hidden", hideValues);
    document.querySelectorAll(".col-fin-value").forEach((el) => el.classList.toggle("is-hidden", hideValues));
    const toggleBtn = document.getElementById("toggleValuesBtn");
    toggleBtn.textContent = hideValues ? "Show Values" : "Hide Values";
    const mobileToggleBtn = document.getElementById("mobileToggleValuesBtn");
    if (mobileToggleBtn) mobileToggleBtn.classList.toggle("is-active", !hideValues);

    renderKpiCards("analyticsKpis", [
      { label: "Total Sales", value: fmtMoney(totalSales), sub: `Direct ${fmtMoney(leveled.direct.total)} + Combo ${fmtMoney(leveled.combo.total)}`, color: "green" },
      { label: "Total Purchases", value: fmtMoney(totalPurchases), sub: `${state.purchases.length} orders`, color: "blue" },
      { label: "Total Expenses", value: fmtMoney(totalExpenses), sub: `${state.expenses.length} entries`, color: "rose" },
      { label: "Net Cash Balance", value: fmtMoney(netCash), sub: openingBal ? `Open ${fmtMoney(openingBal)} + Sales - Buy - Exp` : "Sales - Purchases - Expenses", color: netCash >= 0 ? "green" : "rose" },
      { label: "Partner Withdrawals", value: fmtMoney(totalWithdrawals), sub: `Cash left: ${fmtMoney(netCash - totalWithdrawals)}`, color: "purple" },
      { label: "Net Profit", value: fmtMoney(netProfit), sub: `Cash + Stock (${fmtMoney(inv.totals.totalValuation)})`, color: "green", accent: true }
    ]);

    renderLeveledSalesTable(leveled);
    renderStockMonitor(inv);
    renderTrendChart();
    renderExpenseChart(totalExpenses);
    renderTopItemsChart();
  }

  function renderLeveledSalesTable(leveled) {
    document.getElementById("leveledSalesTotalBadge").textContent = `${fmtMoney(leveled.combined.total)} Total`;
    const d = leveled.direct;
    const c = leveled.combo;
    const tot = leveled.combined;

    document.getElementById("leveledSalesBody").innerHTML = `
      <tr>
        <td><span class="pill pill-green">Individual Sales</span></td>
        <td class="num">${fmtInt(d.orders)}</td>
        <td class="num">${fmtInt(d.qty)} units</td>
        <td class="num">${fmtMoney(d.subtotal)}</td>
        <td class="num">${fmtMoney(d.delivery)}</td>
        <td class="num"><strong>${fmtMoney(d.total)}</strong></td>
      </tr>
      <tr>
        <td><span class="pill pill-purple">Combo Sales</span></td>
        <td class="num">${fmtInt(c.orders)}</td>
        <td class="num">${fmtInt(c.qty)} (${fmtInt(c.unpackedUnits)} pcs)</td>
        <td class="num">${fmtMoney(c.subtotal)}</td>
        <td class="num">${fmtMoney(c.delivery)}</td>
        <td class="num"><strong>${fmtMoney(c.total)}</strong></td>
      </tr>`;

    document.getElementById("leveledSalesFoot").innerHTML = `
      <tr>
        <td>TOTAL</td>
        <td class="num">${fmtInt(tot.orders)}</td>
        <td class="num">${fmtInt(d.qty)}u + ${fmtInt(c.qty)}c</td>
        <td class="num">${fmtMoney(tot.subtotal)}</td>
        <td class="num">${fmtMoney(tot.delivery)}</td>
        <td class="num">${fmtMoney(tot.total)}</td>
      </tr>`;
  }

  function renderStockMonitor(inv) {
    document.getElementById("stockTotalBadge").textContent = `${fmtInt(inv.totals.totalBalance)} In Stock`;
    const valCls = hideValues ? "num col-fin-value is-hidden" : "num col-fin-value";

    document.getElementById("stockTableBody").innerHTML = inv.rows
      .map((r) => {
        const stockClass = r.balanceStock <= 0 ? "pill-rose" : r.balanceStock <= 5 ? "pill-amber" : "pill-green";
        return `
          <tr>
            <td><strong>${escapeHtml(r.item)}</strong></td>
            <td class="num"><input type="number" class="opening-stock-input" min="0" step="1" value="${r.openingStock}" data-opening-item="${escapeHtml(r.item)}" aria-label="Opening balance for ${escapeHtml(r.item)}" /></td>
            <td class="num">${fmtInt(r.purchasedQty)}</td>
            <td class="num">${fmtInt(r.directSalesQty)}</td>
            <td class="num">${fmtInt(r.comboSalesQty)}</td>
            <td class="num">${fmtInt(r.lossQty)}</td>
            <td class="num"><span class="pill ${stockClass}">${fmtInt(r.balanceStock)}</span></td>
            <td class="${valCls}"><strong>${fmtMoney(r.stockValue)}</strong></td>
          </tr>`;
      })
      .join("");

    document.getElementById("stockTableFoot").innerHTML = `
      <tr>
        <td>TOTAL</td>
        <td class="num">${fmtInt(inv.totals.totalOpening)}</td>
        <td class="num">${fmtInt(inv.totals.totalPurchased)}</td>
        <td class="num">${fmtInt(inv.totals.totalDirect)}</td>
        <td class="num">${fmtInt(inv.totals.totalCombo)}</td>
        <td class="num">${fmtInt(inv.totals.totalLoss)}</td>
        <td class="num">${fmtInt(inv.totals.totalBalance)}</td>
        <td class="${valCls}">${fmtMoney(inv.totals.totalValuation)}</td>
      </tr>`;
  }

  function renderTrendChart() {
    const container = document.getElementById("trendChart");
    const byDate = new Map();
    const add = (date, key, val) => {
      if (!date) return;
      if (!byDate.has(date)) byDate.set(date, { date, sales: 0, purchases: 0, expenses: 0 });
      byDate.get(date)[key] += val;
    };

    state.sales.forEach((s) => add(s.date, "sales", computeSaleTotal(s)));
    state.purchases.forEach((p) => add(p.date, "purchases", computePurchaseTotal(p)));
    state.expenses.forEach((e) => add(e.date, "expenses", Number(e.amount) || 0));

    const series = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    if (!series.length) {
      container.innerHTML = `<p class="muted">No records yet.</p>`;
      return;
    }

    const W = 720;
    const H = 210;
    const padL = 56;
    const padR = 16;
    const padT = 14;
    const padB = 30;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const maxVal = Math.max(100, ...series.flatMap((d) => [d.sales, d.purchases, d.expenses]));
    const groupW = innerW / series.length;
    const barW = Math.min(18, Math.max(6, (groupW - 14) / 3));
    const yPos = (v) => padT + innerH - (v / maxVal) * innerH;

    const gridLines = [0, 0.5, 1]
      .map((r) => {
        const y = padT + innerH * (1 - r);
        const label = hideValues ? "•••" : "₹" + Math.round(maxVal * r).toLocaleString("en-IN");
        return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--chart-grid)" stroke-dasharray="3 3" />
                <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="var(--chart-text)">${label}</text>`;
      })
      .join("");

    const bars = series
      .map((d, idx) => {
        const cx = padL + idx * groupW + groupW / 2;
        const startX = cx - barW * 1.5 - 2;
        const sTip = hideValues ? `${d.date} Sales` : `${d.date} Sales: ${fmtMoney(d.sales)}`;
        const pTip = hideValues ? `${d.date} Purchases` : `${d.date} Purchases: ${fmtMoney(d.purchases)}`;
        const eTip = hideValues ? `${d.date} Expenses` : `${d.date} Expenses: ${fmtMoney(d.expenses)}`;
        return `
          <g>
            <rect x="${startX}" y="${yPos(d.sales)}" width="${barW}" height="${Math.max(1, innerH - (yPos(d.sales) - padT))}" rx="3" fill="var(--brand)"><title>${sTip}</title></rect>
            <rect x="${startX + barW + 2}" y="${yPos(d.purchases)}" width="${barW}" height="${Math.max(1, innerH - (yPos(d.purchases) - padT))}" rx="3" fill="var(--blue)"><title>${pTip}</title></rect>
            <rect x="${startX + (barW + 2) * 2}" y="${yPos(d.expenses)}" width="${barW}" height="${Math.max(1, innerH - (yPos(d.expenses) - padT))}" rx="3" fill="var(--rose)"><title>${eTip}</title></rect>
            <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="10.5" fill="var(--chart-text)">${d.date.slice(5)}</text>
          </g>`;
      })
      .join("");

    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Daily Trend">${gridLines}${bars}</svg>`;
  }

  function renderExpenseChart(totalExpenses) {
    const container = document.getElementById("expenseChart");
    if (!state.expenses.length || totalExpenses <= 0) {
      container.innerHTML = `<p class="muted">No expenses yet.</p>`;
      return;
    }

    const palette = ["#047857", "#0284c7", "#d97706", "#7c3aed", "#dc2626", "#64748b"];
    const byCat = new Map();
    state.expenses.forEach((e) => {
      const cat = e.category || "Miscellaneous";
      byCat.set(cat, (byCat.get(cat) || 0) + (Number(e.amount) || 0));
    });

    const entries = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]);
    const r = 54;
    const cx = 74;
    const cy = 74;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const arcs = entries
      .map(([cat, amt], idx) => {
        const dash = (amt / totalExpenses) * circ;
        const pct = ((amt / totalExpenses) * 100).toFixed(0);
        const tip = hideValues ? `${escapeHtml(cat)} (${pct}%)` : `${escapeHtml(cat)}: ${fmtMoney(amt)}`;
        const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${palette[idx % palette.length]}" stroke-width="20" stroke-dasharray="${dash} ${circ - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"><title>${tip}</title></circle>`;
        offset += dash;
        return seg;
      })
      .join("");

    const listHtml = entries
      .map(([cat, amt], idx) => {
        const pct = ((amt / totalExpenses) * 100).toFixed(0);
        const valText = hideValues ? `<strong>${pct}%</strong>` : `<strong>${fmtMoney(amt)}</strong> <span class="muted">(${pct}%)</span>`;
        return `
          <div class="donut-row">
            <span class="donut-row-label"><i class="swatch" style="background:${palette[idx % palette.length]}"></i>${escapeHtml(cat)}</span>
            <span>${valText}</span>
          </div>`;
      })
      .join("");

    const centerTop = hideValues ? "SHARE" : "TOTAL";
    const centerVal = hideValues ? "100%" : fmtMoney(totalExpenses);

    container.innerHTML = `
      <div class="donut-layout">
        <svg viewBox="0 0 148 148" width="148" height="148">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--track-bg)" stroke-width="20" />
          ${arcs}
          <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="10.5" fill="var(--chart-text)" font-weight="600">${centerTop}</text>
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="12.5" fill="var(--text)" font-weight="800">${centerVal}</text>
        </svg>
        <div class="donut-list">${listHtml}</div>
      </div>`;
  }

  function renderTopItemsChart() {
    const container = document.getElementById("topItemsChart");
    if (!state.sales.length) {
      container.innerHTML = `<p class="muted">No sales yet.</p>`;
      return;
    }

    const byItem = new Map();
    state.sales.forEach((s) => {
      const curr = byItem.get(s.itemName) || { name: s.itemName, revenue: 0, qty: 0, isCombo: s.isCombo };
      curr.revenue += computeSaleTotal(s);
      curr.qty += Number(s.qty) || 0;
      byItem.set(s.itemName, curr);
    });

    const top = Array.from(byItem.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
    const maxRev = Math.max(1, ...top.map((t) => t.revenue));

    container.innerHTML = `<div class="hbar-list">${top
      .map((t) => {
        const pct = Math.max(4, (t.revenue / maxRev) * 100);
        const color = t.isCombo ? "#7c3aed" : "#047857";
        const rightLabel = hideValues ? `${fmtInt(t.qty)} sold` : fmtMoney(t.revenue);
        return `
          <div class="hbar-item">
            <div class="hbar-meta">
              <span>${escapeHtml(t.name)} <span class="muted">${hideValues ? "" : `(${fmtInt(t.qty)})`}</span></span>
              <span>${rightLabel}</span>
            </div>
            <div class="hbar-track"><div class="hbar-fill" style="width:${pct}%;background:${color}"></div></div>
          </div>`;
      })
      .join("")}</div>`;
  }

  /* SALES & COMBOS */
  function setSaleMode(mode, preservePrice = false) {
    saleMode = mode;
    document.getElementById("modeSingleBtn").classList.toggle("is-active", mode === "single");
    document.getElementById("modeComboBtn").classList.toggle("is-active", mode === "combo");
    document.getElementById("saleItemLabel").textContent = mode === "combo" ? "Select Combo" : "Select Item";
    populateSaleSelect(preservePrice);
  }

  function populateSaleSelect(preservePrice = false) {
    const select = document.getElementById("saleItem");
    const current = select.value;
    const inv = computeInventory();

    if (saleMode === "combo") {
      select.innerHTML = state.combos
        .map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)} — ${fmtMoney(c.price)}</option>`)
        .join("");
    } else {
      select.innerHTML = state.items
        .map((i) => {
          const stk = inv.byName.get(i.name)?.balanceStock ?? 0;
          return `<option value="${escapeHtml(i.name)}">${escapeHtml(i.name)} (Stock: ${stk}) — ${fmtMoney(i.basePrice)}</option>`;
        })
        .join("");
    }

    if (current && Array.from(select.options).some((o) => o.value === current)) select.value = current;
    syncSalePriceFromSelection(preservePrice);
  }

  function syncSalePriceFromSelection(preservePrice = false) {
    const name = document.getElementById("saleItem").value;
    const preview = document.getElementById("saleComboPreview");
    const priceInput = document.getElementById("saleUnitPrice");
    if (!name) return;

    if (saleMode === "combo") {
      const combo = state.combos.find((c) => c.name === name);
      if (combo) {
        if (!preservePrice && !document.getElementById("saleEditId").value) priceInput.value = combo.price;
        preview.textContent = "Includes: " + combo.components.map((c) => `${c.qty} × ${c.item}`).join(" + ");
      }
    } else {
      const item = state.items.find((i) => i.name === name);
      if (item && !preservePrice && !document.getElementById("saleEditId").value) priceInput.value = item.basePrice;
      const stk = computeInventory().byName.get(name)?.balanceStock ?? 0;
      preview.textContent = `Available Stock: ${fmtInt(stk)} units`;
    }
    updateSaleLiveTotal();
  }

  function updateSaleLiveTotal() {
    const qty = Number(document.getElementById("saleQty").value) || 0;
    const price = Number(document.getElementById("saleUnitPrice").value) || 0;
    const delivery = Number(document.getElementById("saleDelivery").value) || 0;
    const subtotal = qty * price;
    document.getElementById("saleLiveSubtotal").textContent = fmtMoney(subtotal);
    document.getElementById("saleLiveDelivery").textContent = fmtMoney(delivery);
    document.getElementById("saleLiveTotal").textContent = fmtMoney(subtotal + delivery);

    const isEditing = Boolean(document.getElementById("saleEditId").value);
    const wrap = document.getElementById("saleMatchDeliveryWrap");
    if (wrap) wrap.classList.toggle("is-hidden", isEditing || delivery <= 0);
  }

  function renderSales() {
    const typeFilter = document.getElementById("salesTypeFilter").value;
    const query = document.getElementById("salesSearch").value.trim().toLowerCase();

    const filtered = state.sales
      .filter((s) => {
        if (typeFilter === "combo" && !s.isCombo) return false;
        if (typeFilter === "single" && s.isCombo) return false;
        if (query && !`${s.itemName} ${s.notes || ""} ${s.date}`.toLowerCase().includes(query)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    document.getElementById("salesCountText").textContent = `${filtered.length} entries`;
    const tbody = document.getElementById("salesTableBody");
    const tfoot = document.getElementById("salesTableFoot");

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="muted">No sales found.</td></tr>`;
      tfoot.innerHTML = "";
      return;
    }

    let sumQty = 0;
    let sumDel = 0;
    let sumTot = 0;

    tbody.innerHTML = filtered
      .map((s) => {
        const del = Number(s.delivery) || 0;
        const total = computeSaleTotal(s);
        sumQty += Number(s.qty) || 0;
        sumDel += del;
        sumTot += total;

        const badge = s.isCombo ? `<span class="pill pill-purple">Combo</span>` : `<span class="pill pill-green">Item</span>`;
        return `
          <tr>
            <td>${escapeHtml(s.date)}</td>
            <td><strong>${escapeHtml(s.itemName)}</strong></td>
            <td>${badge}</td>
            <td class="num">${fmtInt(s.qty)}</td>
            <td class="num">${fmtMoney(s.unitPrice)}</td>
            <td class="num">${fmtMoney(del)}</td>
            <td class="num"><strong>${fmtMoney(total)}</strong></td>
            <td>${escapeHtml(s.notes || "—")}</td>
            <td class="actions-col">
              <div class="action-btns">
                <button class="icon-btn" data-edit-sale="${s.id}" type="button">Edit</button>
                <button class="icon-btn icon-btn--danger" data-del-sale="${s.id}" type="button">Del</button>
              </div>
            </td>
          </tr>`;
      })
      .join("");

    tfoot.innerHTML = `
      <tr>
        <td colspan="3">TOTAL</td>
        <td class="num">${fmtInt(sumQty)}</td>
        <td class="num">—</td>
        <td class="num">${fmtMoney(sumDel)}</td>
        <td class="num">${fmtMoney(sumTot)}</td>
        <td colspan="2"></td>
      </tr>`;
  }

  /* DAMAGE & SAMPLE PICKED */
  function setAdjMode(mode) {
    adjMode = mode;
    document.getElementById("adjModeDamageBtn").classList.toggle("is-active", mode === "damage");
    document.getElementById("adjModeSampleBtn").classList.toggle("is-active", mode === "sample");
    const btn = document.getElementById("adjSubmitBtn");
    const isEdit = Boolean(document.getElementById("adjEditId").value);
    btn.textContent = isEdit
      ? mode === "sample" ? "Update Sample" : "Update Damage"
      : mode === "sample" ? "Save Sample Picked" : "Save Damage";
    btn.className = mode === "sample" ? "btn btn-primary" : "btn btn-danger";
  }

  function populateAdjustmentSelect() {
    const select = document.getElementById("adjItem");
    const prev = select.value;
    const inv = computeInventory();
    const names = new Set(state.items.map((i) => i.name));
    state.purchases.forEach((p) => p.item && names.add(p.item));
    select.innerHTML = Array.from(names)
      .map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)} (Stock: ${inv.byName.get(n)?.balanceStock ?? 0})</option>`)
      .join("");
    if (prev && names.has(prev)) select.value = prev;
    updateAdjPreview();
  }

  function updateAdjPreview() {
    const name = document.getElementById("adjItem").value;
    const stk = computeInventory().byName.get(name)?.balanceStock ?? 0;
    document.getElementById("adjStockPreview").textContent = `Balance Stock: ${fmtInt(stk)} units`;
  }

  function renderAdjustments() {
    const typeFilter = document.getElementById("adjTypeFilter").value;
    const filtered = (state.adjustments || [])
      .filter((a) => typeFilter === "all" || a.type === typeFilter)
      .sort((a, b) => b.date.localeCompare(a.date));

    document.getElementById("adjCountText").textContent = `${filtered.length} entries`;
    const tbody = document.getElementById("adjTableBody");
    const tfoot = document.getElementById("adjTableFoot");

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="muted">No damaged or sample entries yet.</td></tr>`;
      tfoot.innerHTML = "";
      return;
    }

    let sumQty = 0;
    tbody.innerHTML = filtered
      .map((a) => {
        const q = Number(a.qty) || 0;
        sumQty += q;
        const badge = a.type === "sample"
          ? `<span class="pill pill-amber">Sample Picked</span>`
          : `<span class="pill pill-rose">Damage</span>`;
        return `
          <tr>
            <td>${escapeHtml(a.date)}</td>
            <td><strong>${escapeHtml(a.item)}</strong></td>
            <td>${badge}</td>
            <td class="num">${fmtInt(q)}</td>
            <td>${escapeHtml(a.notes || "—")}</td>
            <td class="actions-col">
              <div class="action-btns">
                <button class="icon-btn" data-edit-adj="${a.id}" type="button">Edit</button>
                <button class="icon-btn icon-btn--danger" data-del-adj="${a.id}" type="button">Del</button>
              </div>
            </td>
          </tr>`;
      })
      .join("");

    tfoot.innerHTML = `
      <tr>
        <td colspan="3">TOTAL</td>
        <td class="num">${fmtInt(sumQty)}</td>
        <td colspan="2"></td>
      </tr>`;
  }

  /* PURCHASES */
  function populatePurchaseDropdowns() {
    const itemSelect = document.getElementById("purchaseItem");
    const prevItem = itemSelect.value;
    const itemNames = new Set(state.items.map((i) => i.name));
    state.purchases.forEach((p) => p.item && itemNames.add(p.item));
    itemSelect.innerHTML = Array.from(itemNames)
      .map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`)
      .join("");
    if (prevItem && itemNames.has(prevItem)) itemSelect.value = prevItem;

    const supSelect = document.getElementById("purchaseSupplier");
    const prevSup = supSelect.value;
    const supNames = new Set(state.suppliers.map((s) => s.name));
    state.purchases.forEach((p) => p.supplier && supNames.add(p.supplier));
    supSelect.innerHTML = Array.from(supNames)
      .map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`)
      .join("");
    if (prevSup && supNames.has(prevSup)) supSelect.value = prevSup;

    const filterSelect = document.getElementById("purchaseSupplierFilter");
    const prevFilter = filterSelect.value;
    filterSelect.innerHTML = `<option value="all">All Suppliers</option>` +
      Array.from(supNames).map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
    if (prevFilter && (prevFilter === "all" || supNames.has(prevFilter))) filterSelect.value = prevFilter;
  }

  function updatePurchaseLiveTotal() {
    const qty = Number(document.getElementById("purchaseQty").value) || 0;
    const cost = Number(document.getElementById("purchaseCost").value) || 0;
    document.getElementById("purchaseLiveTotal").textContent = fmtMoney(qty * cost);
  }

  function renderPurchases() {
    const supFilter = document.getElementById("purchaseSupplierFilter").value;
    const query = document.getElementById("purchaseSearch").value.trim().toLowerCase();
    const totalAll = state.purchases.reduce((a, p) => a + computePurchaseTotal(p), 0);
    document.getElementById("purchaseTotalBadge").textContent = `Total: ${fmtMoney(totalAll)}`;

    const filtered = state.purchases
      .filter((p) => {
        if (supFilter !== "all" && p.supplier !== supFilter) return false;
        if (query && !`${p.item} ${p.supplier} ${p.date}`.toLowerCase().includes(query)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    document.getElementById("purchaseCountText").textContent = `${filtered.length} entries`;
    document.getElementById("purchaseTableBody").innerHTML = filtered.length
      ? filtered
          .map(
            (p) => `
          <tr>
            <td>${escapeHtml(p.date)}</td>
            <td><strong>${escapeHtml(p.item)}</strong></td>
            <td><span class="pill pill-blue">${escapeHtml(p.supplier)}</span></td>
            <td class="num">${fmtInt(p.qty)}</td>
            <td class="num">${fmtMoney(p.unitCost)}</td>
            <td class="num"><strong>${fmtMoney(computePurchaseTotal(p))}</strong></td>
            <td class="actions-col">
              <div class="action-btns">
                <button class="icon-btn" data-edit-purchase="${p.id}" type="button">Edit</button>
                <button class="icon-btn icon-btn--danger" data-del-purchase="${p.id}" type="button">Del</button>
              </div>
            </td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="7" class="muted">No purchases found.</td></tr>`;

    const bySup = new Map();
    state.purchases.forEach((p) => {
      const sup = p.supplier || "Unknown";
      const curr = bySup.get(sup) || { supplier: sup, orders: 0, qty: 0, total: 0 };
      curr.orders += 1;
      curr.qty += Number(p.qty) || 0;
      curr.total += computePurchaseTotal(p);
      bySup.set(sup, curr);
    });

    document.getElementById("purchaseSupplierSummaryBody").innerHTML = Array.from(bySup.values())
      .sort((a, b) => b.total - a.total)
      .map(
        (s) => `
        <tr>
          <td><span class="pill pill-blue">${escapeHtml(s.supplier)}</span></td>
          <td class="num">${fmtInt(s.orders)}</td>
          <td class="num">${fmtInt(s.qty)}</td>
          <td class="num"><strong>${fmtMoney(s.total)}</strong></td>
        </tr>`
      )
      .join("");
  }

  /* EXPENSES */
  function populateExpenseCategories() {
    const catList = state.expenseCategories && state.expenseCategories.length
      ? state.expenseCategories
      : cloneSeed().expenseCategories;
    const names = new Set(catList.map((c) => c.name));
    names.add(COURIER_CATEGORY);
    state.expenses.forEach((e) => e.category && names.add(e.category));

    const entrySelect = document.getElementById("expenseCategory");
    const prevEntry = entrySelect.value;
    entrySelect.innerHTML = Array.from(names)
      .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
      .join("");
    if (prevEntry && names.has(prevEntry)) entrySelect.value = prevEntry;

    const filterSelect = document.getElementById("expenseCategoryFilter");
    const prevFilter = filterSelect.value;
    filterSelect.innerHTML = `<option value="all">All Categories</option>` +
      Array.from(names).map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    if (prevFilter && (prevFilter === "all" || names.has(prevFilter))) filterSelect.value = prevFilter;
  }

  function renderExpenses() {
    populateExpenseCategories();
    const catFilter = document.getElementById("expenseCategoryFilter").value;
    const query = document.getElementById("expenseSearch").value.trim().toLowerCase();
    const totalAll = state.expenses.reduce((a, e) => a + (Number(e.amount) || 0), 0);
    document.getElementById("expenseTotalBadge").textContent = `Total: ${fmtMoney(totalAll)}`;

    // Courier / Shipping vs Sales Delivery Charge Match
    const salesDelivery = state.sales.reduce((a, s) => a + (Number(s.delivery) || 0), 0);
    const courierExp = state.expenses
      .filter((e) => e.category === COURIER_CATEGORY)
      .reduce((a, e) => a + (Number(e.amount) || 0), 0);
    const diff = salesDelivery - courierExp;

    document.getElementById("matchSalesDelivery").textContent = fmtMoney(salesDelivery);
    document.getElementById("matchCourierExp").textContent = fmtMoney(courierExp);
    document.getElementById("matchDiff").textContent = fmtMoney(diff);

    const badge = document.getElementById("shippingMatchBadge");
    const syncBtn = document.getElementById("syncDeliveryBtn");
    if (Math.abs(diff) < 0.01) {
      badge.className = "pill pill-green";
      badge.textContent = "Matched ✓";
      syncBtn.classList.add("is-hidden");
    } else if (diff > 0) {
      badge.className = "pill pill-amber";
      badge.textContent = `Unmatched ${fmtMoney(diff)}`;
      syncBtn.classList.remove("is-hidden");
    } else {
      badge.className = "pill pill-rose";
      badge.textContent = `Extra Paid ${fmtMoney(Math.abs(diff))}`;
      syncBtn.classList.add("is-hidden");
    }

    const filtered = state.expenses
      .filter((e) => {
        if (catFilter !== "all" && e.category !== catFilter) return false;
        if (query && !`${e.category} ${e.notes} ${e.date}`.toLowerCase().includes(query)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    document.getElementById("expenseCountText").textContent = `${filtered.length} entries`;
    document.getElementById("expenseTableBody").innerHTML = filtered.length
      ? filtered
          .map(
            (e) => `
          <tr>
            <td>${escapeHtml(e.date)}</td>
            <td><span class="pill pill-amber">${escapeHtml(e.category)}</span></td>
            <td>${escapeHtml(e.notes || "—")}</td>
            <td class="num"><strong>${fmtMoney(e.amount)}</strong></td>
            <td class="actions-col">
              <div class="action-btns">
                <button class="icon-btn" data-edit-expense="${e.id}" type="button">Edit</button>
                <button class="icon-btn icon-btn--danger" data-del-expense="${e.id}" type="button">Del</button>
              </div>
            </td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="5" class="muted">No expenses found.</td></tr>`;
  }

  /* PARTNER WITHDRAWALS */
  function renderWithdrawals() {
    const totalSales = state.sales.reduce((a, s) => a + computeSaleTotal(s), 0);
    const totalPurchases = state.purchases.reduce((a, p) => a + computePurchaseTotal(p), 0);
    const totalExpenses = state.expenses.reduce((a, e) => a + (Number(e.amount) || 0), 0);
    const totalWithdrawn = state.withdrawals.reduce((a, w) => a + (Number(w.amount) || 0), 0);
    const openingBal = Number(state.openingBalance) || 0;
    const cashInBusiness = openingBal + totalSales - totalPurchases - totalExpenses - totalWithdrawn;

    document.getElementById("withdrawalTotalBadge").textContent = `Total: ${fmtMoney(totalWithdrawn)}`;
    document.getElementById("cashInBusinessText").textContent = `Cash in Business: ${fmtMoney(cashInBusiness)}`;

    const partnerSelect = document.getElementById("withdrawalPartner");
    const prevPartner = partnerSelect.value;
    partnerSelect.innerHTML = state.partners
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
      .join("");
    if (prevPartner && state.partners.some((p) => p.id === prevPartner)) partnerSelect.value = prevPartner;

    const filterSel = document.getElementById("withdrawalPartnerFilter");
    const prevFilter = filterSel.value;
    filterSel.innerHTML = `<option value="all">All Partners</option>` +
      state.partners.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("");
    if (prevFilter) filterSel.value = prevFilter;

    document.getElementById("partnersBalanceList").innerHTML = state.partners
      .map((p) => {
        const withdrawn = state.withdrawals
          .filter((w) => w.partnerId === p.id)
          .reduce((a, w) => a + (Number(w.amount) || 0), 0);
        return `
          <div class="partner-card">
            <div class="partner-card-top">
              <input type="text" class="partner-name-input" value="${escapeHtml(p.name)}" data-partner-name="${p.id}" aria-label="Partner name" />
              <div class="btn-row">
                <strong class="kpi-value--purple">${fmtMoney(withdrawn)}</strong>
                ${state.partners.length > 1 ? `<button type="button" class="icon-btn icon-btn--danger" data-del-partner="${p.id}">✕</button>` : ""}
              </div>
            </div>
          </div>`;
      })
      .join("");

    const partnerFilterVal = filterSel.value;
    const rows = state.withdrawals
      .filter((w) => partnerFilterVal === "all" || w.partnerId === partnerFilterVal)
      .sort((a, b) => b.date.localeCompare(a.date));

    document.getElementById("withdrawalCountText").textContent = `${rows.length} entries`;
    document.getElementById("withdrawalTableBody").innerHTML = rows.length
      ? rows
          .map((w) => {
            const pObj = state.partners.find((p) => p.id === w.partnerId);
            const name = pObj ? pObj.name : w.partnerName || "Partner";
            return `
              <tr>
                <td>${escapeHtml(w.date)}</td>
                <td><strong>${escapeHtml(name)}</strong></td>
                <td><span class="pill pill-purple">${escapeHtml(w.mode || "UPI")}</span></td>
                <td>${escapeHtml(w.notes || "—")}</td>
                <td class="num"><strong>${fmtMoney(w.amount)}</strong></td>
                <td class="actions-col">
                  <div class="action-btns">
                    <button class="icon-btn" data-edit-withdrawal="${w.id}" type="button">Edit</button>
                    <button class="icon-btn icon-btn--danger" data-del-withdrawal="${w.id}" type="button">Del</button>
                  </div>
                </td>
              </tr>`;
          })
          .join("")
      : `<tr><td colspan="6" class="muted">No partner withdrawals recorded yet.</td></tr>`;
  }

  /* OPENING STOCK & OPENING BALANCE + ITEMS/SUPPLIERS/COMBOS */
  function renderOpeningSection() {
    const openingBal = Number(state.openingBalance) || 0;
    document.getElementById("openingBalanceBadge").textContent = fmtMoney(openingBal);
    document.getElementById("openingBalanceInput").value = openingBal;

    const select = document.getElementById("openingStockItem");
    const prev = select.value;
    const names = new Set(state.items.map((i) => i.name));
    state.purchases.forEach((p) => p.item && names.add(p.item));
    select.innerHTML = Array.from(names)
      .map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`)
      .join("");
    if (prev && names.has(prev)) select.value = prev;

    const selectedItem = state.items.find((i) => i.name === select.value);
    document.getElementById("openingStockQty").value = selectedItem ? Number(selectedItem.openingStock) || 0 : 0;

    const totalOpening = state.items.reduce((a, i) => a + (Number(i.openingStock) || 0), 0);
    document.getElementById("openingStockTotalBadge").textContent = `${fmtInt(totalOpening)} Units`;

    document.getElementById("openingStockListBody").innerHTML = state.items
      .map(
        (i) => `
      <tr>
        <td><strong>${escapeHtml(i.name)}</strong></td>
        <td class="num"><strong>${fmtInt(i.openingStock || 0)}</strong></td>
        <td class="actions-col">
          <div class="action-btns">
            <button class="icon-btn" data-edit-opening="${escapeHtml(i.name)}" type="button">Edit</button>
            <button class="icon-btn icon-btn--danger" data-clear-opening="${escapeHtml(i.name)}" type="button">Clear</button>
          </div>
        </td>
      </tr>`
      )
      .join("");
  }

  function renderMaster() {
    renderOpeningSection();
    document.getElementById("itemMasterBody").innerHTML = state.items
      .map(
        (i) => `
      <tr>
        <td><strong>${escapeHtml(i.name)}</strong></td>
        <td class="num">${fmtInt(i.openingStock || 0)}</td>
        <td class="num"><strong>${fmtMoney(i.basePrice)}</strong></td>
        <td class="actions-col">
          <div class="action-btns">
            <button class="icon-btn" data-edit-item="${i.id}" type="button">Edit</button>
            <button class="icon-btn icon-btn--danger" data-del-item="${i.id}" type="button">Del</button>
          </div>
        </td>
      </tr>`
      )
      .join("");

    document.getElementById("supplierMasterBody").innerHTML = state.suppliers
      .map(
        (s) => `
      <tr>
        <td><span class="pill pill-blue">${escapeHtml(s.name)}</span></td>
        <td class="actions-col">
          <div class="action-btns">
            <button class="icon-btn" data-edit-supplier="${s.id}" type="button">Edit</button>
            <button class="icon-btn icon-btn--danger" data-del-supplier="${s.id}" type="button">Del</button>
          </div>
        </td>
      </tr>`
      )
      .join("");

    const cats = state.expenseCategories && state.expenseCategories.length
      ? state.expenseCategories
      : cloneSeed().expenseCategories;
    document.getElementById("expCatMasterBody").innerHTML = cats
      .map((c) => {
        const isLocked = c.isSystem || c.name === COURIER_CATEGORY;
        const ruleBadge = isLocked
          ? `<span class="pill pill-green">Matches Sales Delivery</span>`
          : `<span class="pill pill-slate">Custom</span>`;
        const actions = isLocked
          ? `<span class="muted">Locked</span>`
          : `<div class="action-btns">
               <button class="icon-btn" data-edit-expcat="${c.id}" type="button">Edit</button>
               <button class="icon-btn icon-btn--danger" data-del-expcat="${c.id}" type="button">Del</button>
             </div>`;
        return `
          <tr>
            <td><span class="pill pill-amber">${escapeHtml(c.name)}</span></td>
            <td>${ruleBadge}</td>
            <td class="actions-col">${actions}</td>
          </tr>`;
      })
      .join("");

    document.getElementById("comboMasterBody").innerHTML = state.combos
      .map((c) => {
        const compStr = c.components.map((x) => `${x.qty} ${x.item}`).join(" + ");
        return `
          <tr>
            <td><strong>${escapeHtml(c.name)}</strong></td>
            <td>${escapeHtml(compStr)}</td>
            <td class="num"><strong>${fmtMoney(c.price)}</strong></td>
            <td class="actions-col">
              <div class="action-btns">
                <button class="icon-btn" data-edit-combo="${c.id}" type="button">Edit</button>
                <button class="icon-btn icon-btn--danger" data-del-combo="${c.id}" type="button">Del</button>
              </div>
            </td>
          </tr>`;
      })
      .join("");
  }

  function addComboComponentRow(itemName = "", qty = 1) {
    const container = document.getElementById("comboComponentsContainer");
    const row = document.createElement("div");
    row.className = "combo-comp-row";
    const opts = state.items
      .map((i) => `<option value="${escapeHtml(i.name)}" ${i.name === itemName ? "selected" : ""}>${escapeHtml(i.name)}</option>`)
      .join("");
    row.innerHTML = `
      <select class="combo-comp-item">${opts}</select>
      <input type="number" class="combo-comp-qty" min="1" step="1" value="${qty}" />
      <button type="button" class="icon-btn icon-btn--danger" title="Remove">✕</button>`;
    row.querySelector("button").addEventListener("click", () => row.remove());
    container.appendChild(row);
  }

  function resetComboBuilder() {
    document.getElementById("comboEditId").value = "";
    document.getElementById("masterComboName").value = "";
    document.getElementById("masterComboPrice").value = "";
    document.getElementById("comboMasterSubmitBtn").textContent = "Save Combo";
    document.getElementById("comboCancelEdit").classList.add("is-hidden");
    const container = document.getElementById("comboComponentsContainer");
    container.innerHTML = "";
    addComboComponentRow(state.items[0]?.name || "", 1);
  }

  function renderAll() {
    populateSaleSelect(Boolean(document.getElementById("saleEditId").value));
    populateAdjustmentSelect();
    populatePurchaseDropdowns();
    renderAnalytics();
    renderSales();
    renderAdjustments();
    renderPurchases();
    renderExpenses();
    renderWithdrawals();
    renderMaster();
  }

  function setMobileSidebarOpen(open) {
    document.getElementById("sidebar").classList.toggle("is-open", open);
    const backdrop = document.getElementById("sidebarBackdrop");
    if (backdrop) backdrop.classList.toggle("is-hidden", !open);
  }

  function switchTab(tab) {
    if (!tab || !TAB_META[tab]) return;
    document.querySelectorAll(".nav-item, .bottom-nav-item").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.tab === tab);
    });
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("is-active", p.id === `tab-${tab}`));
    setMobileSidebarOpen(false);
    document.getElementById("toggleValuesBtn").classList.toggle("is-hidden", tab !== "analytics");
    const mobileToggleBtn = document.getElementById("mobileToggleValuesBtn");
    if (mobileToggleBtn) mobileToggleBtn.classList.toggle("is-hidden", tab !== "analytics");
    const quickSheet = document.getElementById("mobileQuickSheet");
    const fabBtn = document.getElementById("mobileFabBtn");
    if (quickSheet) quickSheet.classList.add("is-hidden");
    if (fabBtn) fabBtn.classList.remove("is-open");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  /* EVENTS */
  function bindEvents() {
    document.querySelectorAll(".nav-item, .bottom-nav-item[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    document.getElementById("mobileMenuBtn").addEventListener("click", () => {
      const isOpen = document.getElementById("sidebar").classList.contains("is-open");
      setMobileSidebarOpen(!isOpen);
    });

    const mobileAccountPill = document.getElementById("mobileAccountPill");
    if (mobileAccountPill) {
      mobileAccountPill.addEventListener("click", () => setMobileSidebarOpen(true));
    }

    const mobileSyncBtn = document.getElementById("mobileSyncBtn");
    if (mobileSyncBtn) {
      mobileSyncBtn.addEventListener("click", async () => {
        mobileSyncBtn.classList.add("is-spinning");
        await connectAndSyncSupabase();
        mobileSyncBtn.classList.remove("is-spinning");
        showToast("Synced with Supabase");
      });
    }

    const mobileToggleBtn = document.getElementById("mobileToggleValuesBtn");
    if (mobileToggleBtn) {
      mobileToggleBtn.addEventListener("click", () => {
        hideValues = !hideValues;
        renderAnalytics();
      });
    }

    const mobileFabBtn = document.getElementById("mobileFabBtn");
    const mobileQuickSheet = document.getElementById("mobileQuickSheet");
    if (mobileFabBtn && mobileQuickSheet) {
      mobileFabBtn.addEventListener("click", () => {
        const willOpen = mobileQuickSheet.classList.contains("is-hidden");
        mobileQuickSheet.classList.toggle("is-hidden", !willOpen);
        mobileFabBtn.classList.toggle("is-open", willOpen);
      });
      mobileQuickSheet.addEventListener("click", (e) => {
        if (e.target === mobileQuickSheet) {
          mobileQuickSheet.classList.add("is-hidden");
          mobileFabBtn.classList.remove("is-open");
        }
      });
    }

    document.querySelectorAll("[data-quick-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.quickTab));
    });

    const mobileQuickDamageBtn = document.getElementById("mobileQuickDamageBtn");
    if (mobileQuickDamageBtn) {
      mobileQuickDamageBtn.addEventListener("click", () => {
        switchTab("sales");
        const adj = document.getElementById("adjustmentForm");
        if (adj) adj.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    const backdrop = document.getElementById("sidebarBackdrop");
    if (backdrop) {
      backdrop.addEventListener("click", () => setMobileSidebarOpen(false));
    }

    document.getElementById("toggleValuesBtn").addEventListener("click", () => {
      hideValues = !hideValues;
      renderAnalytics();
    });

    document.getElementById("jumpOpeningBtn").addEventListener("click", () => {
      switchTab("master");
      document.getElementById("openingBalanceInput").focus();
    });

    document.getElementById("openingBalanceForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = Number(document.getElementById("openingBalanceInput").value) || 0;
      state.openingBalance = val;
      saveState();
      renderAll();
      if (window.AuraWinSupabase && window.AuraWinSupabase.saveSetting) {
        setSyncStatus("syncing", "Syncing...");
        try {
          await window.AuraWinSupabase.saveSetting("opening_balance", val);
          setSyncStatus("connected", "Supabase Connected");
        } catch (err) {
          console.error("Supabase opening_balance error:", err);
          setSyncStatus("offline", "Offline (Saved Locally)");
        }
      }
      showToast(`Opening Balance set to ${fmtMoney(val)}`);
    });

    document.getElementById("openingStockItem").addEventListener("change", () => {
      const name = document.getElementById("openingStockItem").value;
      const itemObj = state.items.find((i) => i.name === name);
      document.getElementById("openingStockQty").value = itemObj ? Number(itemObj.openingStock) || 0 : 0;
    });

    document.getElementById("openingStockForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("openingStockItem").value;
      const qty = Math.max(0, parseInt(document.getElementById("openingStockQty").value, 10) || 0);
      let itemObj = state.items.find((i) => i.name === name);
      if (itemObj) {
        itemObj.openingStock = qty;
      } else {
        itemObj = { id: uid("itm"), name, category: "Toy", basePrice: 0, openingStock: qty };
        state.items.push(itemObj);
      }
      saveState();
      syncUpsert("items", itemObj);
      renderAll();
      showToast(`${name} opening stock set to ${qty}`);
    });

    document.getElementById("openingStockListBody").addEventListener("click", (e) => {
      const editName = e.target.dataset.editOpening;
      const clearName = e.target.dataset.clearOpening;
      if (editName) {
        document.getElementById("openingStockItem").value = editName;
        const itemObj = state.items.find((i) => i.name === editName);
        document.getElementById("openingStockQty").value = itemObj ? Number(itemObj.openingStock) || 0 : 0;
        document.getElementById("openingStockQty").focus();
      } else if (clearName) {
        const itemObj = state.items.find((i) => i.name === clearName);
        if (!itemObj) return;
        itemObj.openingStock = 0;
        saveState();
        syncUpsert("items", itemObj);
        renderAll();
        showToast(`${clearName} opening stock cleared`);
      }
    });

    document.getElementById("stockTableBody").addEventListener("change", (e) => {
      const itemName = e.target.dataset.openingItem;
      if (!itemName) return;
      const val = Math.max(0, parseInt(e.target.value, 10) || 0);
      let itemObj = state.items.find((i) => i.name === itemName);
      if (itemObj) {
        itemObj.openingStock = val;
      } else {
        itemObj = { id: uid("itm"), name: itemName, category: "Toy", basePrice: 0, openingStock: val };
        state.items.push(itemObj);
      }
      saveState();
      syncUpsert("items", itemObj);
      renderAll();
      showToast(`${itemName} opening balance set to ${val}`);
    });

    // Sales
    document.querySelectorAll("[data-sale-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (document.getElementById("saleEditId").value) cancelSaleEdit();
        setSaleMode(btn.dataset.saleMode, false);
      });
    });

    document.getElementById("saleItem").addEventListener("change", () => syncSalePriceFromSelection(false));
    ["saleQty", "saleUnitPrice", "saleDelivery"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateSaleLiveTotal);
    });

    function cancelSaleEdit() {
      document.getElementById("saleEditId").value = "";
      document.getElementById("saleQty").value = 1;
      document.getElementById("saleDelivery").value = 0;
      document.getElementById("saleNotes").value = "";
      document.getElementById("saleSubmitBtn").textContent = "Save Sale";
      document.getElementById("saleCancelEdit").classList.add("is-hidden");
      syncSalePriceFromSelection(false);
    }

    document.getElementById("saleForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = document.getElementById("saleEditId").value;
      const entry = {
        id: editId || uid("sal"),
        date: document.getElementById("saleDate").value,
        itemName: document.getElementById("saleItem").value,
        isCombo: saleMode === "combo",
        qty: Number(document.getElementById("saleQty").value) || 1,
        unitPrice: Number(document.getElementById("saleUnitPrice").value) || 0,
        delivery: Number(document.getElementById("saleDelivery").value) || 0,
        notes: document.getElementById("saleNotes").value.trim()
      };
      if (editId) {
        const idx = state.sales.findIndex((s) => s.id === editId);
        if (idx >= 0) state.sales[idx] = entry;
      } else {
        state.sales.push(entry);
      }
      saveState();
      syncUpsert("sales", entry);

      const matchCheck = document.getElementById("saleMatchDelivery");
      if (!editId && entry.delivery > 0 && matchCheck && matchCheck.checked) {
        const expEntry = {
          id: uid("exp"),
          date: entry.date,
          category: COURIER_CATEGORY,
          notes: `Sales Delivery: ${entry.itemName}`,
          amount: entry.delivery
        };
        state.expenses.push(expEntry);
        saveState();
        syncUpsert("expenses", expEntry);
      }

      cancelSaleEdit();
      renderAll();
      showToast(editId ? "Sale updated" : "Sale saved");
    });

    document.getElementById("saleCancelEdit").addEventListener("click", cancelSaleEdit);
    document.getElementById("salesTypeFilter").addEventListener("change", renderSales);
    document.getElementById("salesSearch").addEventListener("input", renderSales);

    document.getElementById("salesTableBody").addEventListener("click", (e) => {
      const editId = e.target.dataset.editSale;
      const delId = e.target.dataset.delSale;
      if (editId) {
        const s = state.sales.find((x) => x.id === editId);
        if (!s) return;
        document.getElementById("saleEditId").value = s.id;
        setSaleMode(s.isCombo ? "combo" : "single", true);
        document.getElementById("saleDate").value = s.date;
        document.getElementById("saleItem").value = s.itemName;
        document.getElementById("saleQty").value = s.qty;
        document.getElementById("saleUnitPrice").value = s.unitPrice;
        document.getElementById("saleDelivery").value = s.delivery;
        document.getElementById("saleNotes").value = s.notes || "";
        document.getElementById("saleSubmitBtn").textContent = "Update Sale";
        document.getElementById("saleCancelEdit").classList.remove("is-hidden");
        syncSalePriceFromSelection(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (delId) {
        if (!confirm("Delete this sale?")) return;
        state.sales = state.sales.filter((x) => x.id !== delId);
        saveState();
        syncDelete("sales", delId);
        renderAll();
        showToast("Sale deleted");
      }
    });

    // Damage & Sample
    document.querySelectorAll("[data-adj-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setAdjMode(btn.dataset.adjMode));
    });
    document.getElementById("adjItem").addEventListener("change", updateAdjPreview);
    document.getElementById("adjTypeFilter").addEventListener("change", renderAdjustments);

    function cancelAdjEdit() {
      document.getElementById("adjEditId").value = "";
      document.getElementById("adjQty").value = 1;
      document.getElementById("adjNotes").value = "";
      document.getElementById("adjCancelEdit").classList.add("is-hidden");
      setAdjMode(adjMode);
      updateAdjPreview();
    }

    document.getElementById("adjCancelEdit").addEventListener("click", cancelAdjEdit);

    document.getElementById("adjustmentForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!Array.isArray(state.adjustments)) state.adjustments = [];
      const editId = document.getElementById("adjEditId").value;
      const entry = {
        id: editId || uid("adj"),
        date: document.getElementById("adjDate").value,
        type: adjMode,
        item: document.getElementById("adjItem").value,
        qty: Number(document.getElementById("adjQty").value) || 1,
        notes: document.getElementById("adjNotes").value.trim()
      };
      if (editId) {
        const idx = state.adjustments.findIndex((a) => a.id === editId);
        if (idx >= 0) state.adjustments[idx] = entry;
      } else {
        state.adjustments.push(entry);
      }
      saveState();
      syncUpsert("adjustments", entry);
      cancelAdjEdit();
      renderAll();
      showToast(editId ? "Entry updated" : adjMode === "sample" ? "Sample saved" : "Damage saved");
    });

    document.getElementById("adjTableBody").addEventListener("click", (e) => {
      const editId = e.target.dataset.editAdj;
      const delId = e.target.dataset.delAdj;
      if (editId) {
        const a = (state.adjustments || []).find((x) => x.id === editId);
        if (!a) return;
        document.getElementById("adjEditId").value = a.id;
        setAdjMode(a.type === "sample" ? "sample" : "damage");
        document.getElementById("adjDate").value = a.date;
        document.getElementById("adjItem").value = a.item;
        document.getElementById("adjQty").value = a.qty;
        document.getElementById("adjNotes").value = a.notes || "";
        document.getElementById("adjCancelEdit").classList.remove("is-hidden");
        updateAdjPreview();
        document.getElementById("adjustmentForm").scrollIntoView({ behavior: "smooth", block: "center" });
      } else if (delId) {
        if (!confirm("Delete this entry?")) return;
        state.adjustments = (state.adjustments || []).filter((x) => x.id !== delId);
        saveState();
        syncDelete("adjustments", delId);
        renderAll();
        showToast("Entry deleted");
      }
    });

    // Purchases
    ["purchaseQty", "purchaseCost"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updatePurchaseLiveTotal);
    });

    document.getElementById("quickAddSupplierBtn").addEventListener("click", () => {
      const name = prompt("Enter new supplier name:");
      if (!name || !name.trim()) return;
      const clean = name.trim().toUpperCase();
      if (!state.suppliers.some((s) => s.name.toLowerCase() === clean.toLowerCase())) {
        const supObj = { id: uid("sup"), name: clean, contact: "" };
        state.suppliers.push(supObj);
        saveState();
        syncUpsert("suppliers", supObj);
      }
      populatePurchaseDropdowns();
      document.getElementById("purchaseSupplier").value = clean;
      renderMaster();
      showToast(`Supplier "${clean}" added`);
    });

    function cancelPurchaseEdit() {
      document.getElementById("purchaseEditId").value = "";
      document.getElementById("purchaseQty").value = 1;
      document.getElementById("purchaseCost").value = "";
      document.getElementById("purchaseSubmitBtn").textContent = "Save Purchase";
      document.getElementById("purchaseCancelEdit").classList.add("is-hidden");
      updatePurchaseLiveTotal();
    }

    document.getElementById("purchaseForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = document.getElementById("purchaseEditId").value;
      const entry = {
        id: editId || uid("pur"),
        date: document.getElementById("purchaseDate").value,
        item: document.getElementById("purchaseItem").value,
        supplier: document.getElementById("purchaseSupplier").value,
        qty: Number(document.getElementById("purchaseQty").value) || 1,
        unitCost: Number(document.getElementById("purchaseCost").value) || 0
      };
      if (editId) {
        const idx = state.purchases.findIndex((p) => p.id === editId);
        if (idx >= 0) state.purchases[idx] = entry;
      } else {
        state.purchases.push(entry);
      }
      saveState();
      syncUpsert("purchases", entry);
      cancelPurchaseEdit();
      renderAll();
      showToast(editId ? "Purchase updated" : "Purchase saved");
    });

    document.getElementById("purchaseCancelEdit").addEventListener("click", cancelPurchaseEdit);
    document.getElementById("purchaseSupplierFilter").addEventListener("change", renderPurchases);
    document.getElementById("purchaseSearch").addEventListener("input", renderPurchases);

    document.getElementById("purchaseTableBody").addEventListener("click", (e) => {
      const editId = e.target.dataset.editPurchase;
      const delId = e.target.dataset.delPurchase;
      if (editId) {
        const p = state.purchases.find((x) => x.id === editId);
        if (!p) return;
        document.getElementById("purchaseEditId").value = p.id;
        document.getElementById("purchaseDate").value = p.date;
        document.getElementById("purchaseItem").value = p.item;
        document.getElementById("purchaseSupplier").value = p.supplier;
        document.getElementById("purchaseQty").value = p.qty;
        document.getElementById("purchaseCost").value = p.unitCost;
        document.getElementById("purchaseSubmitBtn").textContent = "Update Purchase";
        document.getElementById("purchaseCancelEdit").classList.remove("is-hidden");
        updatePurchaseLiveTotal();
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (delId) {
        if (!confirm("Delete this purchase?")) return;
        state.purchases = state.purchases.filter((x) => x.id !== delId);
        saveState();
        syncDelete("purchases", delId);
        renderAll();
        showToast("Purchase deleted");
      }
    });

    // Expenses & Expense Categories
    document.getElementById("quickAddExpCatBtn").addEventListener("click", () => {
      const name = prompt("Enter new expense category:");
      if (!name || !name.trim()) return;
      const clean = name.trim();
      if (!Array.isArray(state.expenseCategories)) state.expenseCategories = cloneSeed().expenseCategories;
      if (!state.expenseCategories.some((c) => c.name.toLowerCase() === clean.toLowerCase())) {
        const catObj = { id: uid("cat"), name: clean, isSystem: false };
        state.expenseCategories.push(catObj);
        saveState();
        syncUpsert("expenseCategories", catObj);
      }
      populateExpenseCategories();
      document.getElementById("expenseCategory").value = clean;
      renderMaster();
      showToast(`Category "${clean}" added`);
    });

    document.getElementById("syncDeliveryBtn").addEventListener("click", () => {
      const salesDelivery = state.sales.reduce((a, s) => a + (Number(s.delivery) || 0), 0);
      const courierExp = state.expenses
        .filter((e) => e.category === COURIER_CATEGORY)
        .reduce((a, e) => a + (Number(e.amount) || 0), 0);
      const diff = Number((salesDelivery - courierExp).toFixed(2));
      if (diff <= 0) return;

      const expEntry = {
        id: uid("exp"),
        date: todayIso(),
        category: COURIER_CATEGORY,
        notes: "Matched with Sales Delivery Charge",
        amount: diff
      };
      state.expenses.push(expEntry);
      saveState();
      syncUpsert("expenses", expEntry);
      renderAll();
      showToast(`Matched ${fmtMoney(diff)} to ${COURIER_CATEGORY}`);
    });

    function cancelExpenseEdit() {
      document.getElementById("expenseEditId").value = "";
      document.getElementById("expenseNotes").value = "";
      document.getElementById("expenseAmount").value = "";
      document.getElementById("expenseSubmitBtn").textContent = "Save Expense";
      document.getElementById("expenseCancelEdit").classList.add("is-hidden");
    }

    document.getElementById("expenseForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = document.getElementById("expenseEditId").value;
      const entry = {
        id: editId || uid("exp"),
        date: document.getElementById("expenseDate").value,
        category: document.getElementById("expenseCategory").value,
        notes: document.getElementById("expenseNotes").value.trim(),
        amount: Number(document.getElementById("expenseAmount").value) || 0
      };
      if (editId) {
        const idx = state.expenses.findIndex((x) => x.id === editId);
        if (idx >= 0) state.expenses[idx] = entry;
      } else {
        state.expenses.push(entry);
      }
      saveState();
      syncUpsert("expenses", entry);
      cancelExpenseEdit();
      renderAll();
      showToast(editId ? "Expense updated" : "Expense saved");
    });

    document.getElementById("expenseCancelEdit").addEventListener("click", cancelExpenseEdit);
    document.getElementById("expenseCategoryFilter").addEventListener("change", renderExpenses);
    document.getElementById("expenseSearch").addEventListener("input", renderExpenses);

    document.getElementById("expenseTableBody").addEventListener("click", (e) => {
      const editId = e.target.dataset.editExpense;
      const delId = e.target.dataset.delExpense;
      if (editId) {
        const x = state.expenses.find((item) => item.id === editId);
        if (!x) return;
        document.getElementById("expenseEditId").value = x.id;
        document.getElementById("expenseDate").value = x.date;
        document.getElementById("expenseCategory").value = x.category;
        document.getElementById("expenseNotes").value = x.notes || "";
        document.getElementById("expenseAmount").value = x.amount;
        document.getElementById("expenseSubmitBtn").textContent = "Update Expense";
        document.getElementById("expenseCancelEdit").classList.remove("is-hidden");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (delId) {
        if (!confirm("Delete this expense?")) return;
        state.expenses = state.expenses.filter((x) => x.id !== delId);
        saveState();
        syncDelete("expenses", delId);
        renderAll();
        showToast("Expense deleted");
      }
    });

    // Partner Withdrawals
    function cancelWithdrawalEdit() {
      document.getElementById("withdrawalEditId").value = "";
      document.getElementById("withdrawalAmount").value = "";
      document.getElementById("withdrawalNotes").value = "";
      document.getElementById("withdrawalSubmitBtn").textContent = "Save Withdrawal";
      document.getElementById("withdrawalCancelEdit").classList.add("is-hidden");
    }

    document.getElementById("withdrawalForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = document.getElementById("withdrawalEditId").value;
      const partnerId = document.getElementById("withdrawalPartner").value;
      const partner = state.partners.find((p) => p.id === partnerId);
      const entry = {
        id: editId || uid("wdr"),
        date: document.getElementById("withdrawalDate").value,
        partnerId,
        partnerName: partner ? partner.name : "Partner",
        mode: document.getElementById("withdrawalMode").value,
        amount: Number(document.getElementById("withdrawalAmount").value) || 0,
        notes: document.getElementById("withdrawalNotes").value.trim()
      };
      if (editId) {
        const idx = state.withdrawals.findIndex((x) => x.id === editId);
        if (idx >= 0) state.withdrawals[idx] = entry;
      } else {
        state.withdrawals.push(entry);
      }
      saveState();
      syncUpsert("withdrawals", entry);
      cancelWithdrawalEdit();
      renderAll();
      showToast(editId ? "Withdrawal updated" : "Withdrawal saved");
    });

    document.getElementById("withdrawalCancelEdit").addEventListener("click", cancelWithdrawalEdit);
    document.getElementById("withdrawalPartnerFilter").addEventListener("change", renderWithdrawals);

    document.getElementById("addPartnerBtn").addEventListener("click", () => {
      const name = prompt("Enter partner name:");
      if (!name || !name.trim()) return;
      const p = { id: uid("prt"), name: name.trim(), sharePct: 0 };
      state.partners.push(p);
      saveState();
      syncUpsert("partners", p);
      renderAll();
      document.getElementById("withdrawalPartner").value = p.id;
      showToast(`Partner "${p.name}" added`);
    });

    document.getElementById("partnersBalanceList").addEventListener("change", (e) => {
      const nameId = e.target.dataset.partnerName;
      if (nameId) {
        const p = state.partners.find((x) => x.id === nameId);
        if (p) {
          p.name = e.target.value.trim() || "Partner";
          const updatedWithdrawals = [];
          state.withdrawals.forEach((w) => {
            if (w.partnerId === p.id) {
              w.partnerName = p.name;
              updatedWithdrawals.push(w);
            }
          });
          saveState();
          syncUpsert("partners", p);
          if (updatedWithdrawals.length) syncUpsert("withdrawals", updatedWithdrawals);
          renderAll();
        }
      }
    });

    document.getElementById("partnersBalanceList").addEventListener("click", (e) => {
      const delId = e.target.dataset.delPartner;
      if (delId && state.partners.length > 1) {
        if (!confirm("Remove this partner?")) return;
        state.partners = state.partners.filter((p) => p.id !== delId);
        saveState();
        syncDelete("partners", delId);
        renderAll();
        showToast("Partner removed");
      }
    });

    document.getElementById("withdrawalTableBody").addEventListener("click", (e) => {
      const editId = e.target.dataset.editWithdrawal;
      const delId = e.target.dataset.delWithdrawal;
      if (editId) {
        const w = state.withdrawals.find((x) => x.id === editId);
        if (!w) return;
        document.getElementById("withdrawalEditId").value = w.id;
        document.getElementById("withdrawalDate").value = w.date;
        document.getElementById("withdrawalPartner").value = w.partnerId;
        document.getElementById("withdrawalMode").value = w.mode || "UPI";
        document.getElementById("withdrawalAmount").value = w.amount;
        document.getElementById("withdrawalNotes").value = w.notes || "";
        document.getElementById("withdrawalSubmitBtn").textContent = "Update Withdrawal";
        document.getElementById("withdrawalCancelEdit").classList.remove("is-hidden");
      } else if (delId) {
        if (!confirm("Delete this withdrawal?")) return;
        state.withdrawals = state.withdrawals.filter((x) => x.id !== delId);
        saveState();
        syncDelete("withdrawals", delId);
        renderAll();
        showToast("Withdrawal deleted");
      }
    });

    // Master: Items, Suppliers, Combos
    document.getElementById("itemMasterForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = document.getElementById("itemEditId").value;
      const itemObj = {
        id: editId || uid("itm"),
        name: document.getElementById("masterItemName").value.trim(),
        category: "Toy",
        basePrice: Number(document.getElementById("masterItemPrice").value) || 0,
        openingStock: Math.max(0, parseInt(document.getElementById("masterItemOpening").value, 10) || 0)
      };
      if (editId) {
        const idx = state.items.findIndex((i) => i.id === editId);
        if (idx >= 0) state.items[idx] = itemObj;
      } else {
        state.items.push(itemObj);
      }
      saveState();
      syncUpsert("items", itemObj);
      document.getElementById("itemEditId").value = "";
      document.getElementById("itemMasterForm").reset();
      document.getElementById("masterItemOpening").value = 0;
      document.getElementById("itemMasterSubmitBtn").textContent = "Save Item";
      renderAll();
      showToast(editId ? "Item updated" : "Item added");
    });

    document.getElementById("itemMasterBody").addEventListener("click", (e) => {
      const editId = e.target.dataset.editItem;
      const delId = e.target.dataset.delItem;
      if (editId) {
        const i = state.items.find((x) => x.id === editId);
        if (!i) return;
        document.getElementById("itemEditId").value = i.id;
        document.getElementById("masterItemName").value = i.name;
        document.getElementById("masterItemPrice").value = i.basePrice;
        document.getElementById("masterItemOpening").value = i.openingStock || 0;
        document.getElementById("itemMasterSubmitBtn").textContent = "Update Item";
      } else if (delId) {
        if (!confirm("Delete this item?")) return;
        state.items = state.items.filter((x) => x.id !== delId);
        saveState();
        syncDelete("items", delId);
        renderAll();
        showToast("Item deleted");
      }
    });

    document.getElementById("supplierMasterForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = document.getElementById("supplierEditId").value;
      const name = document.getElementById("masterSupplierName").value.trim();
      const supObj = { id: editId || uid("sup"), name, contact: "" };
      const updatedPurchases = [];
      if (editId) {
        const idx = state.suppliers.findIndex((s) => s.id === editId);
        if (idx >= 0) {
          const oldName = state.suppliers[idx].name;
          state.suppliers[idx] = supObj;
          if (oldName !== name) {
            state.purchases.forEach((p) => {
              if (p.supplier === oldName) {
                p.supplier = name;
                updatedPurchases.push(p);
              }
            });
          }
        }
      } else {
        state.suppliers.push(supObj);
      }
      saveState();
      syncUpsert("suppliers", supObj);
      if (updatedPurchases.length) syncUpsert("purchases", updatedPurchases);
      document.getElementById("supplierEditId").value = "";
      document.getElementById("supplierMasterForm").reset();
      document.getElementById("supplierMasterSubmitBtn").textContent = "Save Supplier";
      renderAll();
      showToast(editId ? "Supplier updated" : "Supplier added");
    });

    document.getElementById("supplierMasterBody").addEventListener("click", (e) => {
      const editId = e.target.dataset.editSupplier;
      const delId = e.target.dataset.delSupplier;
      if (editId) {
        const s = state.suppliers.find((x) => x.id === editId);
        if (!s) return;
        document.getElementById("supplierEditId").value = s.id;
        document.getElementById("masterSupplierName").value = s.name;
        document.getElementById("supplierMasterSubmitBtn").textContent = "Update Supplier";
      } else if (delId) {
        if (!confirm("Remove this supplier?")) return;
        state.suppliers = state.suppliers.filter((x) => x.id !== delId);
        saveState();
        syncDelete("suppliers", delId);
        renderAll();
        showToast("Supplier removed");
      }
    });

    document.getElementById("expCatMasterForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!Array.isArray(state.expenseCategories)) state.expenseCategories = cloneSeed().expenseCategories;
      const editId = document.getElementById("expCatEditId").value;
      const name = document.getElementById("masterExpCatName").value.trim();
      if (!name) return;

      if (editId) {
        const idx = state.expenseCategories.findIndex((c) => c.id === editId);
        if (idx >= 0 && !state.expenseCategories[idx].isSystem) {
          const oldName = state.expenseCategories[idx].name;
          const catObj = { id: editId, name, isSystem: false };
          state.expenseCategories[idx] = catObj;
          const updatedExpenses = [];
          if (oldName !== name) {
            state.expenses.forEach((ex) => {
              if (ex.category === oldName) {
                ex.category = name;
                updatedExpenses.push(ex);
              }
            });
          }
          saveState();
          syncUpsert("expenseCategories", catObj);
          if (updatedExpenses.length) syncUpsert("expenses", updatedExpenses);
        }
      } else if (!state.expenseCategories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        const catObj = { id: uid("cat"), name, isSystem: false };
        state.expenseCategories.push(catObj);
        saveState();
        syncUpsert("expenseCategories", catObj);
      }

      document.getElementById("expCatEditId").value = "";
      document.getElementById("expCatMasterForm").reset();
      document.getElementById("expCatMasterSubmitBtn").textContent = "Save Category";
      document.getElementById("expCatCancelEdit").classList.add("is-hidden");
      renderAll();
      showToast(editId ? "Category updated" : "Category added");
    });

    document.getElementById("expCatCancelEdit").addEventListener("click", () => {
      document.getElementById("expCatEditId").value = "";
      document.getElementById("expCatMasterForm").reset();
      document.getElementById("expCatMasterSubmitBtn").textContent = "Save Category";
      document.getElementById("expCatCancelEdit").classList.add("is-hidden");
    });

    document.getElementById("expCatMasterBody").addEventListener("click", (e) => {
      const editId = e.target.dataset.editExpcat;
      const delId = e.target.dataset.delExpcat;
      if (editId) {
        const c = (state.expenseCategories || []).find((x) => x.id === editId);
        if (!c || c.isSystem) return;
        document.getElementById("expCatEditId").value = c.id;
        document.getElementById("masterExpCatName").value = c.name;
        document.getElementById("expCatMasterSubmitBtn").textContent = "Update Category";
        document.getElementById("expCatCancelEdit").classList.remove("is-hidden");
        document.getElementById("masterExpCatName").focus();
      } else if (delId) {
        const c = (state.expenseCategories || []).find((x) => x.id === delId);
        if (!c || c.isSystem) return;
        if (!confirm("Remove this expense category?")) return;
        state.expenseCategories = state.expenseCategories.filter((x) => x.id !== delId);
        saveState();
        syncDelete("expenseCategories", delId);
        renderAll();
        showToast("Category removed");
      }
    });

    document.getElementById("addComboComponentBtn").addEventListener("click", () => addComboComponentRow());
    document.getElementById("comboCancelEdit").addEventListener("click", resetComboBuilder);

    document.getElementById("comboMasterForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = document.getElementById("comboEditId").value;
      const compRows = Array.from(document.querySelectorAll("#comboComponentsContainer .combo-comp-row"));
      const components = compRows
        .map((r) => ({
          item: r.querySelector(".combo-comp-item").value,
          qty: Number(r.querySelector(".combo-comp-qty").value) || 1
        }))
        .filter((c) => c.item);

      const comboObj = {
        id: editId || uid("cmb"),
        name: document.getElementById("masterComboName").value.trim(),
        price: Number(document.getElementById("masterComboPrice").value) || 0,
        components
      };

      if (editId) {
        const idx = state.combos.findIndex((c) => c.id === editId);
        if (idx >= 0) state.combos[idx] = comboObj;
      } else {
        state.combos.push(comboObj);
      }
      saveState();
      syncUpsert("combos", comboObj);
      resetComboBuilder();
      renderAll();
      showToast(editId ? "Combo updated" : "Combo saved");
    });

    document.getElementById("comboMasterBody").addEventListener("click", (e) => {
      const editId = e.target.dataset.editCombo;
      const delId = e.target.dataset.delCombo;
      if (editId) {
        const c = state.combos.find((x) => x.id === editId);
        if (!c) return;
        document.getElementById("comboEditId").value = c.id;
        document.getElementById("masterComboName").value = c.name;
        document.getElementById("masterComboPrice").value = c.price;
        document.getElementById("comboMasterSubmitBtn").textContent = "Update Combo";
        document.getElementById("comboCancelEdit").classList.remove("is-hidden");
        const container = document.getElementById("comboComponentsContainer");
        container.innerHTML = "";
        c.components.forEach((comp) => addComboComponentRow(comp.item, comp.qty));
      } else if (delId) {
        if (!confirm("Delete this combo?")) return;
        state.combos = state.combos.filter((x) => x.id !== delId);
        saveState();
        syncDelete("combos", delId);
        renderAll();
        showToast("Combo deleted");
      }
    });

    // Export & Reset Modal
    const modal = document.getElementById("dataModal");
    document.getElementById("openDataModalBtn").addEventListener("click", () => modal.classList.remove("is-hidden"));
    document.getElementById("closeDataModalBtn").addEventListener("click", () => modal.classList.add("is-hidden"));
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.add("is-hidden");
    });

    function downloadFile(filename, content, mime) {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    }

    function toCsv(headers, rows) {
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      return [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
    }

    document.getElementById("exportSalesCsvBtn").addEventListener("click", () => {
      const csv = toCsv(
        ["DATE", "ITEM", "TYPE", "QTY", "PRICE", "DELIVERY", "TOTAL", "NOTE"],
        state.sales.map((s) => [s.date, s.itemName, s.isCombo ? "Combo" : "Item", s.qty, s.unitPrice, s.delivery, computeSaleTotal(s), s.notes])
      );
      downloadFile("aura-win-sales.csv", csv, "text/csv;charset=utf-8");
    });

    document.getElementById("exportPurchasesCsvBtn").addEventListener("click", () => {
      const csv = toCsv(
        ["DATE", "ITEM", "SUPPLIER", "QTY", "UNIT COST", "TOTAL"],
        state.purchases.map((p) => [p.date, p.item, p.supplier, p.qty, p.unitCost, computePurchaseTotal(p)])
      );
      downloadFile("aura-win-purchases.csv", csv, "text/csv;charset=utf-8");
    });

    document.getElementById("exportExpensesCsvBtn").addEventListener("click", () => {
      const csv = toCsv(
        ["DATE", "CATEGORY", "NOTES", "AMOUNT"],
        state.expenses.map((e) => [e.date, e.category, e.notes, e.amount])
      );
      downloadFile("aura-win-expenses.csv", csv, "text/csv;charset=utf-8");
    });

    document.getElementById("exportWithdrawalsCsvBtn").addEventListener("click", () => {
      const csv = toCsv(
        ["DATE", "PARTNER", "MODE", "NOTES", "AMOUNT"],
        state.withdrawals.map((w) => [w.date, w.partnerName, w.mode, w.notes, w.amount])
      );
      downloadFile("aura-win-partner-withdrawals.csv", csv, "text/csv;charset=utf-8");
    });

    document.getElementById("exportAdjustmentsCsvBtn").addEventListener("click", () => {
      const csv = toCsv(
        ["DATE", "PRODUCT", "TYPE", "QTY", "REASON"],
        (state.adjustments || []).map((a) => [a.date, a.item, a.type === "sample" ? "Sample Picked" : "Damage", a.qty, a.notes])
      );
      downloadFile("aura-win-damage-sample.csv", csv, "text/csv;charset=utf-8");
    });

    document.getElementById("exportJsonBtn").addEventListener("click", () => {
      downloadFile("aura-win-backup.json", JSON.stringify(state, null, 2), "application/json");
    });

    document.getElementById("resetSeedBtn").addEventListener("click", async () => {
      if (!confirm("Reset all records back to the original Google Sheet data?")) return;
      state = cloneSeed();
      saveState();
      renderAll();
      modal.classList.add("is-hidden");
      if (window.AuraWinSupabase) {
        setSyncStatus("syncing", "Resetting Supabase...");
        try {
          await window.AuraWinSupabase.replaceAll(state);
          setSyncStatus("connected", "Supabase Connected");
        } catch (err) {
          console.error("Supabase reset error:", err);
          setSyncStatus("offline", "Offline (Saved Locally)");
        }
      }
      showToast("Reset to Google Sheet data");
    });
  }

  function applyTheme(theme) {
    const valid = ["emerald", "midnight", "indigo"].includes(theme) ? theme : "emerald";
    if (valid === "emerald") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", valid);
    }
    const sel = document.getElementById("themeSelect");
    if (sel) sel.value = valid;
    localStorage.setItem("aura_win_theme_v1", valid);
  }

  function updateMobileGreeting() {
    const titleEl = document.getElementById("mobileGreetTitle");
    const dateEl = document.getElementById("mobileGreetDate");
    const now = new Date();
    const hour = now.getHours();
    const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    if (titleEl) titleEl.textContent = `${greet}, Shibil`;
    if (dateEl) {
      dateEl.textContent = now.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric"
      });
    }
  }

  function init() {
    applyTheme(localStorage.getItem("aura_win_theme_v1") || "emerald");
    updateMobileGreeting();
    document.getElementById("themeSelect").addEventListener("change", (e) => {
      applyTheme(e.target.value);
    });

    const today = todayIso();
    ["saleDate", "adjDate", "purchaseDate", "expenseDate", "withdrawalDate"].forEach((id) => {
      document.getElementById(id).value = today;
    });

    resetComboBuilder();
    bindEvents();
    setSaleMode("single", false);
    setAdjMode("damage");
    renderAll();
    connectAndSyncSupabase();
  }

  init();
})();
