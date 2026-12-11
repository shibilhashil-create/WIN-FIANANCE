(function () {
  "use strict";

  const SUPABASE_URL = "https://jotircwtjguqkckhuvvm.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_5K8t4fSMLOYNCie2J-9aVw_N-hLKvPG";

  function headers(extra) {
    return Object.assign(
      {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: "Bearer " + SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json"
      },
      extra || {}
    );
  }

  async function req(path, options) {
    const res = await fetch(SUPABASE_URL + "/rest/v1/" + path, options);
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Supabase ${res.status}: ${txt || res.statusText}`);
    }
    if (res.status === 204) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  function mapFromDb(rows, fn) {
    return Array.isArray(rows) ? rows.map(fn) : [];
  }

  const MAPPERS = {
    items: {
      table: "aura_win_items",
      fromDb: (r) => ({ id: r.id, name: r.name, category: r.category || "Toy", basePrice: Number(r.base_price) || 0, openingStock: Number(r.opening_stock) || 0 }),
      toDb: (x) => ({ id: x.id, name: x.name, category: x.category || "Toy", base_price: Number(x.basePrice) || 0, opening_stock: Number(x.openingStock) || 0 })
    },
    suppliers: {
      table: "aura_win_suppliers",
      fromDb: (r) => ({ id: r.id, name: r.name, contact: r.contact || "" }),
      toDb: (x) => ({ id: x.id, name: x.name, contact: x.contact || "" })
    },
    combos: {
      table: "aura_win_combos",
      fromDb: (r) => ({ id: r.id, name: r.name, price: Number(r.price) || 0, components: Array.isArray(r.components) ? r.components : [] }),
      toDb: (x) => ({ id: x.id, name: x.name, price: Number(x.price) || 0, components: Array.isArray(x.components) ? x.components : [] })
    },
    purchases: {
      table: "aura_win_purchases",
      fromDb: (r) => ({ id: r.id, date: r.entry_date, item: r.item, supplier: r.supplier, qty: Number(r.qty) || 0, unitCost: Number(r.unit_cost) || 0 }),
      toDb: (x) => ({ id: x.id, entry_date: x.date, item: x.item, supplier: x.supplier, qty: Number(x.qty) || 0, unit_cost: Number(x.unitCost) || 0 })
    },
    sales: {
      table: "aura_win_sales",
      fromDb: (r) => ({ id: r.id, date: r.entry_date, itemName: r.item_name, isCombo: Boolean(r.is_combo), qty: Number(r.qty) || 0, unitPrice: Number(r.unit_price) || 0, delivery: Number(r.delivery) || 0, notes: r.notes || "" }),
      toDb: (x) => ({ id: x.id, entry_date: x.date, item_name: x.itemName, is_combo: Boolean(x.isCombo), qty: Number(x.qty) || 0, unit_price: Number(x.unitPrice) || 0, delivery: Number(x.delivery) || 0, notes: x.notes || "" })
    },
    expenses: {
      table: "aura_win_expenses",
      fromDb: (r) => ({ id: r.id, date: r.entry_date, category: r.category, notes: r.notes || "", amount: Number(r.amount) || 0 }),
      toDb: (x) => ({ id: x.id, entry_date: x.date, category: x.category, notes: x.notes || "", amount: Number(x.amount) || 0 })
    },
    partners: {
      table: "aura_win_partners",
      fromDb: (r) => ({ id: r.id, name: r.name, sharePct: Number(r.share_pct) || 0 }),
      toDb: (x) => ({ id: x.id, name: x.name, share_pct: Number(x.sharePct) || 0 })
    },
    withdrawals: {
      table: "aura_win_withdrawals",
      fromDb: (r) => ({ id: r.id, date: r.entry_date, partnerId: r.partner_id, partnerName: r.partner_name, mode: r.mode || "UPI", amount: Number(r.amount) || 0, notes: r.notes || "" }),
      toDb: (x) => ({ id: x.id, entry_date: x.date, partner_id: x.partnerId, partner_name: x.partnerName || "", mode: x.mode || "UPI", amount: Number(x.amount) || 0, notes: x.notes || "" })
    },
    adjustments: {
      table: "aura_win_adjustments",
      fromDb: (r) => ({ id: r.id, date: r.entry_date, type: r.adj_type || "damage", item: r.item, qty: Number(r.qty) || 0, notes: r.notes || "" }),
      toDb: (x) => ({ id: x.id, entry_date: x.date, adj_type: x.type || "damage", item: x.item, qty: Number(x.qty) || 0, notes: x.notes || "" })
    },
    expenseCategories: {
      table: "aura_win_expense_categories",
      fromDb: (r) => ({ id: r.id, name: r.name, isSystem: Boolean(r.is_system) }),
      toDb: (x) => ({ id: x.id, name: x.name, is_system: Boolean(x.isSystem) })
    }
  };

  async function fetchAll() {
    const keys = Object.keys(MAPPERS);
    const [results, settingsRows] = await Promise.all([
      Promise.all(keys.map((k) => req(`${MAPPERS[k].table}?select=*&order=created_at.asc`, { headers: headers() }))),
      req("aura_win_settings?select=key,value", { headers: headers() }).catch(() => [])
    ]);
    const out = {};
    keys.forEach((k, idx) => {
      out[k] = mapFromDb(results[idx], MAPPERS[k].fromDb);
    });
    const settingsMap = {};
    (Array.isArray(settingsRows) ? settingsRows : []).forEach((s) => {
      settingsMap[s.key] = s.value;
    });
    out.openingBalance = Number(settingsMap.opening_balance) || 0;
    return out;
  }

  async function saveSetting(key, value) {
    await req("aura_win_settings?on_conflict=key", {
      method: "POST",
      headers: headers({ Prefer: "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify([{ key, value: String(value), updated_at: new Date().toISOString() }])
    });
  }

  async function upsertRows(entity, rows) {
    if (!rows || !rows.length) return;
    const m = MAPPERS[entity];
    const payload = rows.map(m.toDb);
    await req(m.table + "?on_conflict=id", {
      method: "POST",
      headers: headers({ Prefer: "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify(payload)
    });
  }

  async function deleteRow(entity, id) {
    const m = MAPPERS[entity];
    await req(`${m.table}?id=eq.${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: headers({ Prefer: "return=minimal" })
    });
  }

  async function replaceAll(fullState) {
    const keys = Object.keys(MAPPERS);
    await Promise.all(
      keys.map((k) =>
        req(`${MAPPERS[k].table}?id=neq.__none__`, {
          method: "DELETE",
          headers: headers({ Prefer: "return=minimal" })
        })
      )
    );
    await Promise.all(keys.map((k) => upsertRows(k, fullState[k] || [])));
    await saveSetting("opening_balance", Number(fullState.openingBalance) || 0);
  }

  window.AuraWinSupabase = {
    fetchAll,
    upsertRows,
    deleteRow,
    saveSetting,
    replaceAll
  };
})();
