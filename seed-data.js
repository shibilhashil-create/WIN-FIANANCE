window.AURA_WIN_SEED = {
  items: [
    { id: "itm_mp7", name: "MP7", category: "Toy Gun", basePrice: 499, openingStock: 0 },
    { id: "itm_mp5", name: "MP5", category: "Toy Gun", basePrice: 699, openingStock: 0 },
    { id: "itm_cam", name: "Camera Toy", category: "Toy", basePrice: 199, openingStock: 0 },
    { id: "itm_koya", name: "Koya Koya", category: "Toy", basePrice: 149, openingStock: 0 },
    { id: "itm_ammo", name: "Ammo", category: "Ammo", basePrice: 49, openingStock: 0 },
    { id: "itm_m416", name: "M416", category: "Toy Gun", basePrice: 950, openingStock: 0 },
    { id: "itm_slr", name: "SLR", category: "Toy Gun", basePrice: 0, openingStock: 0 }
  ],
  suppliers: [
    { id: "sup_mm", name: "MM TOYS", contact: "" },
    { id: "sup_aj", name: "AJ TOYS", contact: "" },
    { id: "sup_v2", name: "V2 TRADING", contact: "" },
    { id: "sup_a1", name: "A1 FANCY", contact: "" }
  ],
  combos: [
    {
      id: "cmb_mp7_4in1",
      name: "4-in-1 Combo (MP7 + Camera + Koya + Ammo)",
      price: 799,
      components: [
        { item: "MP7", qty: 1 },
        { item: "Camera Toy", qty: 1 },
        { item: "Koya Koya", qty: 1 },
        { item: "Ammo", qty: 1 }
      ]
    },
    {
      id: "cmb_mp5_4in1",
      name: "4-in-1 Combo (MP5 + Camera + Koya + Ammo)",
      price: 999,
      components: [
        { item: "MP5", qty: 1 },
        { item: "Camera Toy", qty: 1 },
        { item: "Koya Koya", qty: 1 },
        { item: "Ammo", qty: 1 }
      ]
    }
  ],
  purchases: [
    { id: "pur_1", date: "2026-11-18", item: "MP7", supplier: "MM TOYS", qty: 17, unitCost: 380 },
    { id: "pur_2", date: "2026-11-18", item: "MP5", supplier: "AJ TOYS", qty: 14, unitCost: 490 },
    { id: "pur_3", date: "2026-11-18", item: "Koya Koya", supplier: "MM TOYS", qty: 24, unitCost: 75 },
    { id: "pur_4", date: "2026-11-18", item: "Koya Koya", supplier: "AJ TOYS", qty: 12, unitCost: 70 },
    { id: "pur_5", date: "2026-11-18", item: "Camera Toy", supplier: "AJ TOYS", qty: 24, unitCost: 54 },
    { id: "pur_6", date: "2026-11-18", item: "Ammo", supplier: "V2 TRADING", qty: 200, unitCost: 28 },
    { id: "pur_7", date: "2026-11-20", item: "M416", supplier: "A1 FANCY", qty: 18, unitCost: 660 },
    { id: "pur_8", date: "2026-11-20", item: "MP5", supplier: "A1 FANCY", qty: 38, unitCost: 460 },
    { id: "pur_9", date: "2026-11-26", item: "SLR", supplier: "MM TOYS", qty: 1, unitCost: 550 }
  ],
  sales: [
    { id: "sal_1", date: "2026-11-18", itemName: "MP7", isCombo: false, qty: 10, unitPrice: 499, delivery: 960, notes: "" },
    { id: "sal_2", date: "2026-11-18", itemName: "MP5", isCombo: false, qty: 11, unitPrice: 699, delivery: 0, notes: "" },
    { id: "sal_3", date: "2026-11-18", itemName: "Camera Toy", isCombo: false, qty: 5, unitPrice: 199, delivery: 0, notes: "" },
    { id: "sal_4", date: "2026-11-18", itemName: "Koya Koya", isCombo: false, qty: 10, unitPrice: 149, delivery: 0, notes: "" },
    { id: "sal_5", date: "2026-11-18", itemName: "Ammo", isCombo: false, qty: 49, unitPrice: 49, delivery: 0, notes: "" },
    { id: "sal_6", date: "2026-11-18", itemName: "4-in-1 Combo (MP7 + Camera + Koya + Ammo)", isCombo: true, qty: 7, unitPrice: 799, delivery: 0, notes: "" },
    { id: "sal_7", date: "2026-11-18", itemName: "MP5", isCombo: false, qty: 2, unitPrice: 699, delivery: 0, notes: "Sheet entry 18-11-26" },
    { id: "sal_8", date: "2026-11-28", itemName: "MP5", isCombo: false, qty: 22, unitPrice: 699, delivery: 0, notes: "" },
    { id: "sal_9", date: "2026-11-28", itemName: "MP5", isCombo: false, qty: 8, unitPrice: 640, delivery: 0, notes: "Custom price" },
    { id: "sal_10", date: "2026-11-28", itemName: "M416", isCombo: false, qty: 7, unitPrice: 950, delivery: 0, notes: "" },
    { id: "sal_11", date: "2026-11-28", itemName: "4-in-1 Combo (MP5 + Camera + Koya + Ammo)", isCombo: true, qty: 4, unitPrice: 999, delivery: 0, notes: "" },
    { id: "sal_12", date: "2026-11-28", itemName: "Ammo", isCombo: false, qty: 58, unitPrice: 49, delivery: 0, notes: "" },
    { id: "sal_13", date: "2026-11-28", itemName: "Koya Koya", isCombo: false, qty: 2, unitPrice: 149, delivery: 1390, notes: "" },
    { id: "sal_14", date: "2026-12-02", itemName: "M416", isCombo: false, qty: 7, unitPrice: 0, delivery: 0, notes: "Price pending in sheet" },
    { id: "sal_15", date: "2026-12-02", itemName: "Ammo", isCombo: false, qty: 35, unitPrice: 49, delivery: 0, notes: "" },
    { id: "sal_16", date: "2026-12-02", itemName: "4-in-1 Combo (MP5 + Camera + Koya + Ammo)", isCombo: true, qty: 3, unitPrice: 999, delivery: 640, notes: "" }
  ],
  expenses: [
    { id: "exp_1", date: "2026-11-18", category: "Courier / Shipping", notes: "Post Charges", amount: 2600 },
    { id: "exp_2", date: "2026-11-18", category: "Miscellaneous", notes: "Travel", amount: 500 },
    { id: "exp_3", date: "2026-11-18", category: "Marketing & Ads", notes: "RECHARGE", amount: 299 },
    { id: "exp_4", date: "2026-11-26", category: "Miscellaneous", notes: "jabir", amount: 400 },
    { id: "exp_5", date: "2026-02-12", category: "Courier / Shipping", notes: "Sheet entry", amount: 200 }
  ],
  partners: [
    { id: "prt_1", name: "Partner 1", sharePct: 50 },
    { id: "prt_2", name: "Partner 2", sharePct: 50 }
  ],
  expenseCategories: [
    { id: "cat_courier", name: "Courier / Shipping", isSystem: true },
    { id: "cat_marketing", name: "Marketing & Ads", isSystem: false },
    { id: "cat_packaging", name: "Packaging", isSystem: false },
    { id: "cat_travel", name: "Travel", isSystem: false },
    { id: "cat_rent", name: "Rent & Utilities", isSystem: false },
    { id: "cat_misc", name: "Miscellaneous", isSystem: false }
  ],
  withdrawals: [],
  adjustments: [],
  openingBalance: 0
};
