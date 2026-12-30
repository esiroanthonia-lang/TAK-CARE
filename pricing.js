/* TAK Care prices, priced room by room.
   Shared by the website (shown live while booking) and the server (which works the
   price out again, so the amount saved is always the real one).
   Rates were set from the average of Lagos market prices in December 2026.
   The admin "From" price for each room-priced service scales all its rates. */
(function (root) {
  const ROOMS = [
    { key: "bedrooms", label: "Bedrooms", def: 1, max: 10 },
    { key: "bathrooms", label: "Bathrooms and toilets", def: 1, max: 10 },
    { key: "guestToilets", label: "Guest toilets", def: 0, max: 5 },
    { key: "livingRooms", label: "Living rooms", def: 1, max: 5 },
    { key: "kitchens", label: "Kitchens", def: 1, max: 3 },
    { key: "offices", label: "Offices or studies", def: 0, max: 5 },
    { key: "laundryRooms", label: "Laundry rooms or stores", def: 0, max: 5 },
    { key: "bq", label: "Boys' quarters rooms", def: 0, max: 4 }
  ];

  // Naira per room, and hours of work per room, for each room-priced service.
  const RATES = {
    "srv-1": { // Regular home cleaning
      name: "Regular cleaning", base: 2000, linen: 0, recurring: true,
      price: { bedrooms: 3500, bathrooms: 2000, guestToilets: 1500, livingRooms: 3000, kitchens: 3000, offices: 2500, laundryRooms: 1500, bq: 3000 },
      hours: { bedrooms: 0.75, bathrooms: 0.5, guestToilets: 0.25, livingRooms: 0.75, kitchens: 0.75, offices: 0.5, laundryRooms: 0.25, bq: 0.5 }
    },
    "srv-2": { // Deep home cleaning
      name: "Deep cleaning", base: 0, linen: 0, recurring: false,
      price: { bedrooms: 8500, bathrooms: 5000, guestToilets: 3500, livingRooms: 5500, kitchens: 6500, offices: 5500, laundryRooms: 3500, bq: 7000 },
      hours: { bedrooms: 1.5, bathrooms: 1, guestToilets: 0.5, livingRooms: 1.5, kitchens: 1.5, offices: 1, laundryRooms: 0.5, bq: 1 }
    },
    "srv-3": { // Move-in or move-out cleaning
      name: "Move-in or move-out cleaning", base: 6000, linen: 0, recurring: false,
      price: { bedrooms: 9500, bathrooms: 5500, guestToilets: 3500, livingRooms: 6500, kitchens: 9000, offices: 6000, laundryRooms: 3500, bq: 7500 },
      hours: { bedrooms: 1.75, bathrooms: 1.25, guestToilets: 0.5, livingRooms: 1.75, kitchens: 2, offices: 1.25, laundryRooms: 0.5, bq: 1.25 }
    },
    "srv-14": { // Short-let turnover: regular rates plus a linen change per bedroom
      name: "Short-let turnover", base: 2000, linen: 1500, recurring: true,
      price: { bedrooms: 3500, bathrooms: 2000, guestToilets: 1500, livingRooms: 3000, kitchens: 3000, offices: 2500, laundryRooms: 1500, bq: 3000 },
      hours: { bedrooms: 1, bathrooms: 0.5, guestToilets: 0.25, livingRooms: 0.75, kitchens: 0.75, offices: 0.5, laundryRooms: 0.25, bq: 0.5 }
    }
  };

  // How often. Every plan visit costs PLAN_OFF less than a one-off clean.
  const PLAN_OFF = 2000;
  const FREQUENCIES = [
    { key: "once", label: "Once", short: "One-off", perMonth: 1, off: 0 },
    { key: "monthly", label: "Once a month", short: "Monthly", perMonth: 1, off: PLAN_OFF },
    { key: "fortnightly", label: "Every 2 weeks (2 times a month)", short: "Every 2 weeks", perMonth: 2, off: PLAN_OFF },
    { key: "weekly", label: "Weekly (4 times a month)", short: "Weekly", perMonth: 4, off: PLAN_OFF },
    { key: "twice-weekly", label: "2 times a week (8 times a month)", short: "2 times a week", perMonth: 8, off: PLAN_OFF },
    { key: "thrice-weekly", label: "3 times a week (12 times a month)", short: "3 times a week", perMonth: 12, off: PLAN_OFF },
    { key: "weekdays", label: "Weekdays (5 times a week)", short: "Weekdays", perMonth: 20, off: PLAN_OFF },
    { key: "daily", label: "Every day", short: "Every day", perMonth: 30, off: PLAN_OFF }
  ];

  const ADDONS = [
    { key: "oven", label: "Inside the oven", price: 4500 },
    { key: "fridge", label: "Inside the fridge", price: 4000 },
    { key: "sofa", label: "Sofa wash", price: 9500 },
    { key: "carpet", label: "Carpet or rug wash", price: 7000 },
    { key: "compound", label: "Sweep and wash the compound", price: 8000 },
    // Counted extras: priced per window or per piece of clothing.
    { key: "windowsIn", label: "Windows, inside", price: 500, unit: "window", units: "windows", step: 1, max: 60,
      note: "One window is one frame, with all its glass panes and burglar-proof bars." },
    { key: "windowsBoth", label: "Windows, inside and outside", price: 1000, unit: "window", units: "windows", step: 1, max: 60,
      note: "Upstairs windows need a ladder for the outside. Please have one ready." },
    { key: "washIron", label: "Wash and iron", price: 500, unit: "piece", units: "pieces", step: 5, max: 100,
      note: "Clothes are counted by the piece. A bedsheet or duvet counts as 2." },
    { key: "ironOnly", label: "Ironing only", price: 250, unit: "piece", units: "pieces", step: 5, max: 100,
      note: "Clothes are counted by the piece. A bedsheet or duvet counts as 2." }
  ];

  // The extras chosen: flat ones by key in input.addons, per-piece ones by count in input.pieces.
  function pickAddons(input) {
    const picked = new Set(Array.isArray(input && input.addons) ? input.addons.map(String) : []);
    const pieces = (input && input.pieces) || {};
    return ADDONS.map(a => {
      if (a.unit) {
        const n = Math.min(a.max, Math.max(0, Math.floor(Number(pieces[a.key])) || 0));
        return n > 0 ? Object.assign({}, a, { qty: n, total: n * a.price, label: `${a.label} (${n} ${n === 1 ? a.unit : a.units})` }) : null;
      }
      return picked.has(a.key) ? Object.assign({}, a, { qty: 1, total: a.price }) : null;
    }).filter(Boolean);
  }

  // Cleaning products and equipment, if the customer doesn't have their own.
  function suppliesFee(rooms) {
    return 5500 + 500 * Math.min(10, Math.max(1, rooms.bedrooms || 0));
  }

  // Tools the customer doesn't have and wants the Keeper to bring, each a small fee a visit.
  const TOOLS = [
    { key: "mop", label: "Mop" },
    { key: "broom", label: "Broom" },
    { key: "bucket", label: "Bucket" },
    { key: "packer", label: "Packer (dustpan)" },
    { key: "brush", label: "Scrubbing brush" },
    { key: "cloths", label: "Cleaning cloths" }
  ];
  const TOOL_FEE = 1000;

  const KEEPER = { one: "Keeper", many: "Keepers" };
  const HOURS_PER_KEEPER = 6;
  const MAX_KEEPERS = 4;
  // Each Keeper added on top of the number we send costs this much a visit
  // (their transport and time). The job finishes sooner.
  const EXTRA_KEEPER_FEE = 5000;

  function cleanRooms(input) {
    const rooms = {};
    ROOMS.forEach(r => {
      const n = Math.floor(Number(input && input[r.key]));
      rooms[r.key] = Number.isFinite(n) ? Math.min(r.max, Math.max(0, n)) : r.def;
    });
    return rooms;
  }

  function roundTo(n, step) { return Math.round(n / step) * step; }

  // fromPrice: the service's admin "From" price; null keeps the default rates.
  function quote(serviceId, input, fromPrice) {
    const rate = RATES[serviceId];
    if (!rate) return null;
    const rooms = cleanRooms(input && input.rooms);
    if (rooms.bedrooms + rooms.livingRooms + rooms.offices < 1) rooms.bedrooms = 1;

    let raw = rate.base + rate.linen * rooms.bedrooms;
    let hours = 0;
    ROOMS.forEach(r => {
      raw += (rate.price[r.key] || 0) * rooms[r.key];
      hours += (rate.hours[r.key] || 0) * rooms[r.key];
    });
    const scale = fromPrice > 0 ? fromPrice / defaultFrom(serviceId) : 1;
    let visit = roundTo(raw * scale, 500);

    const freq = (rate.recurring && FREQUENCIES.find(f => f.key === (input && input.frequency))) || FREQUENCIES[0];
    if (freq.off) visit = Math.max(visit - freq.off, roundTo(visit / 2, 500));

    const supplies = input && input.supplies ? suppliesFee(rooms) : 0;
    const addons = pickAddons(input);
    const addonTotal = addons.reduce((t, a) => t + a.total, 0);

    const suggested = Math.min(MAX_KEEPERS, Math.max(1, Math.ceil(hours / HOURS_PER_KEEPER)));
    const askedExtra = Math.floor(Number(input && input.extraKeepers)) || 0;
    const extraKeepers = Math.min(MAX_KEEPERS - suggested, Math.max(0, askedExtra));
    const keepers = suggested + extraKeepers;
    const extraKeeperFee = extraKeepers * EXTRA_KEEPER_FEE;
    const wanted = new Set(Array.isArray(input && input.tools) ? input.tools.map(String) : []);
    const tools = TOOLS.filter(t => wanted.has(t.key));
    const toolsFee = tools.reduce((t, x) => t + (x.price || TOOL_FEE), 0);
    const perVisit = visit + supplies + addonTotal + extraKeeperFee + toolsFee;
    const onSite = Math.max(1, Math.round((hours / keepers) * 2) / 2);
    return {
      serviceId, service: rate.name, rooms, frequency: freq, supplies, addons, tools, toolsFee,
      suggestedKeepers: suggested, extraKeepers, extraKeeperFee,
      perVisit, perMonth: perVisit * freq.perMonth, visits: freq.perMonth,
      isPlan: freq.off > 0, savedPerMonth: freq.off * freq.perMonth,
      keepers, hours: onSite,
      crew: `${keepers} ${keepers === 1 ? KEEPER.one : KEEPER.many} · about ${onSite} ${onSite === 1 ? "hour" : "hours"}`,
      summary: describeRooms(rooms)
    };
  }

  // Price for 1 bedroom, 1 bathroom, 1 living room and 1 kitchen, once, no extras.
  function defaultFrom(serviceId) {
    const rate = RATES[serviceId];
    const rooms = { bedrooms: 1, bathrooms: 1, livingRooms: 1, kitchens: 1 };
    let raw = rate.base + rate.linen;
    Object.keys(rooms).forEach(k => { raw += rate.price[k] * rooms[k]; });
    return roundTo(raw, 500);
  }

  const NAMES = {
    bedrooms: ["bedroom", "bedrooms"], bathrooms: ["bathroom", "bathrooms"], guestToilets: ["guest toilet", "guest toilets"],
    livingRooms: ["living room", "living rooms"], kitchens: ["kitchen", "kitchens"], offices: ["office or study", "offices or studies"],
    laundryRooms: ["laundry room or store", "laundry rooms or stores"], bq: ["BQ room", "BQ rooms"]
  };
  function describeRooms(rooms) {
    return ROOMS.filter(r => rooms[r.key] > 0)
      .map(r => `${rooms[r.key]} ${NAMES[r.key][rooms[r.key] === 1 ? 0 : 1]}`)
      .join(", ");
  }

  const api = { ROOMS, RATES, FREQUENCIES, PLAN_OFF, ADDONS, pickAddons, TOOLS, TOOL_FEE, KEEPER, MAX_KEEPERS, EXTRA_KEEPER_FEE, quote, defaultFrom, suppliesFee, isRoomPriced: id => !!RATES[id] };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TAKPricing = api;
})(typeof window !== "undefined" ? window : this);
