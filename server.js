const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const pricing = require("./pricing.js");

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || "tak-care-dev-secret-change-in-production";
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const INDEX_FILE = path.join(__dirname, "index.html");
const IMAGES_DIR = path.join(__dirname, "images");
const PRICING_VERSION = 3;
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const ADMIN_PASSWORD = String(process.env.ADMIN_PASSWORD || "");
const IMAGE_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
const BOOKING_STATUSES = ["Booking received", "Awaiting quotation", "Quote sent", "Quote accepted", "Booking confirmed", "Staff assigned", "Service in progress", "Service completed", "Cancelled"];

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = String(stored || "").split(":");
  if (!salt || !key) return false;
  const hash = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  return keyBuf.length === hash.length && crypto.timingSafeEqual(hash, keyBuf);
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  if (sig !== expected) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (data.exp && Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function seedDatabase() {
  return {
    pricingVersion: PRICING_VERSION,
    users: [],
    services: [
      { id: "srv-1", category: "cleaning", name: "Regular Home Cleaning", basePrice: pricing.defaultFrom("srv-1"), mode: "rooms", duration: "3-4 hrs" },
      { id: "srv-2", category: "cleaning", name: "Deep Home Cleaning", basePrice: pricing.defaultFrom("srv-2"), mode: "rooms", duration: "5-7 hrs" },
      { id: "srv-3", category: "cleaning", name: "Move-In / Move-Out Cleaning", basePrice: pricing.defaultFrom("srv-3"), mode: "rooms", duration: "6-8 hrs" },
      { id: "srv-4", category: "cleaning", name: "Post-Construction & Renovation Cleaning", basePrice: 0, mode: "quote", duration: "Site Assessment" },
      { id: "srv-5", category: "cleaning", name: "Office & Commercial Cleaning", basePrice: 35000, mode: "fixed", duration: "3-5 hrs" },
      { id: "srv-6", category: "cleaning", name: "Upholstery, Carpet & Mattress Cleaning", basePrice: 22000, mode: "fixed", duration: "2-3 hrs" },
      { id: "srv-7", category: "home", name: "Laundry & Ironing Service", basePrice: 12000, mode: "fixed", duration: "24-48 hrs" },
      { id: "srv-8", category: "home", name: "Wardrobe, Kitchen & Pantry Organisation", basePrice: 28000, mode: "fixed", duration: "4-5 hrs" },
      { id: "srv-9", category: "home", name: "Home Refresh & Household Support", basePrice: 22000, mode: "fixed", duration: "3-4 hrs" },
      { id: "srv-10", category: "property", name: "Property Inspection (With Photo Report)", basePrice: 20000, mode: "fixed", duration: "2 hrs" },
      { id: "srv-11", category: "property", name: "Property Preparation & Tenant Handover", basePrice: 48000, mode: "fixed", duration: "5-6 hrs" },
      { id: "srv-12", category: "property", name: "Property Maintenance Coordination", basePrice: 0, mode: "quote", duration: "Custom Scope" },
      { id: "srv-13", category: "facilities", name: "Commercial & Estate Facilities Management", basePrice: 0, mode: "quote", duration: "Monthly Retainer" },
      { id: "srv-14", category: "shortlet", name: "Short-let Turnover Cleaning & Linen Change", basePrice: pricing.defaultFrom("srv-14"), mode: "rooms", duration: "2-3 hrs" },
      { id: "srv-15", category: "shortlet", name: "Multi-Unit Short-let Recurring Support", basePrice: 0, mode: "quote", duration: "Custom Schedule" }
    ],
    bookings: [],
    savedProperties: [],
    enquiries: [],
    applications: []
  };
}

function readDB() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = seedDatabase();
    writeDB(initial);
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

// Create or update the admin account from the ADMIN_EMAIL and ADMIN_PASSWORD settings
function ensureAdmin() {
  const db = readDB();
  // Remove the old built-in demo admin, whose password was public
  const before = db.users.length;
  db.users = db.users.filter(u => !(u.id === "usr-admin-1" && u.email === "admin@takcare.ng" && verifyPassword("admin123", u.passwordHash)));
  let changed = db.users.length !== before;
  if (ADMIN_EMAIL && ADMIN_PASSWORD.length >= 8) {
    let admin = db.users.find(u => u.email === ADMIN_EMAIL);
    if (!admin) {
      admin = { id: "usr-" + crypto.randomUUID(), name: "TAK Care Admin", email: ADMIN_EMAIL, phone: "", role: "admin", passwordHash: hashPassword(ADMIN_PASSWORD) };
      db.users.push(admin);
    } else {
      admin.role = "admin";
      if (!verifyPassword(ADMIN_PASSWORD, admin.passwordHash)) admin.passwordHash = hashPassword(ADMIN_PASSWORD);
    }
    changed = true;
  } else {
    console.warn("No admin account: set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) to use the admin dashboard.");
  }
  if (changed) writeDB(db);
}

// Slow down password guessing: 10 failed sign-ins per address every 15 minutes
const failedLogins = new Map();
function tooManyFailures(ip) {
  const now = Date.now();
  const list = (failedLogins.get(ip) || []).filter(t => now - t < 15 * 60 * 1000);
  failedLogins.set(ip, list);
  return list.length >= 10;
}
function recordFailure(ip) {
  const list = failedLogins.get(ip) || [];
  list.push(Date.now());
  failedLogins.set(ip, list);
}

function clean(value, max = 300) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function writeDB(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, DB_FILE);
}

function sendJSON(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 1e6) {
        req.destroy();
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function getAuthUser(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  return verifyToken(header.slice(7));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  try {
    // Health check
    if (req.method === "GET" && pathname === "/api/health") {
      return sendJSON(res, 200, { ok: true, service: "TAK Care API", timestamp: new Date().toISOString() });
    }

    // Auth: Register
    if (req.method === "POST" && pathname === "/api/auth/register") {
      const { name, email, phone, password } = await readBody(req);
      if (!name || !email || !password || String(password).length < 6) {
        return sendJSON(res, 400, { error: "Name, email, and a password of at least 6 characters are required." });
      }
      const db = readDB();
      const normalized = String(email).trim().toLowerCase();
      if (db.users.some(u => u.email === normalized)) {
        return sendJSON(res, 409, { error: "An account with this email already exists." });
      }
      const user = {
        id: "usr-" + crypto.randomUUID(),
        name: clean(name, 120),
        email: normalized.slice(0, 200),
        phone: clean(phone, 40),
        role: "customer",
        passwordHash: hashPassword(String(password))
      };
      db.users.push(user);
      writeDB(db);
      const token = signToken({ id: user.id, email: user.email, name: user.name, role: user.role, exp: Date.now() + 7 * 864e5 });
      return sendJSON(res, 201, { token, user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role } });
    }

    // Auth: Login
    if (req.method === "POST" && pathname === "/api/auth/login") {
      const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
      if (tooManyFailures(ip)) return sendJSON(res, 429, { error: "Too many sign-in attempts. Try again in 15 minutes." });
      const { email, password } = await readBody(req);
      const db = readDB();
      const normalized = String(email || "").trim().toLowerCase();
      const user = db.users.find(u => u.email === normalized);
      if (!user || !verifyPassword(String(password || ""), user.passwordHash)) {
        recordFailure(ip);
        return sendJSON(res, 401, { error: "Invalid email or password." });
      }
      const token = signToken({ id: user.id, email: user.email, name: user.name, role: user.role, exp: Date.now() + 7 * 864e5 });
      return sendJSON(res, 200, { token, user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role } });
    }

    // Auth: Current user
    if (req.method === "GET" && pathname === "/api/auth/me") {
      const auth = getAuthUser(req);
      if (!auth) return sendJSON(res, 401, { error: "Not authenticated." });
      return sendJSON(res, 200, { user: auth });
    }

    // Services: List (public)
    if (req.method === "GET" && pathname === "/api/services") {
      const db = readDB();
      return sendJSON(res, 200, { services: db.services });
    }

    // Services: Update price (admin)
    if (req.method === "PATCH" && pathname.startsWith("/api/services/")) {
      const auth = getAuthUser(req);
      if (!auth || auth.role !== "admin") return sendJSON(res, 403, { error: "Admin access required." });
      const id = pathname.replace("/api/services/", "");
      const body = await readBody(req);
      const db = readDB();
      const srv = db.services.find(s => s.id === id);
      if (!srv) return sendJSON(res, 404, { error: "Service not found." });
      if (typeof body.basePrice === "number" && body.basePrice >= 0) srv.basePrice = Math.round(body.basePrice);
      writeDB(db);
      return sendJSON(res, 200, { service: srv });
    }

    // Bookings: List
    if (req.method === "GET" && pathname === "/api/bookings") {
      const auth = getAuthUser(req);
      if (!auth) return sendJSON(res, 401, { error: "Sign in to see bookings." });
      const db = readDB();
      if (auth.role === "admin") {
        return sendJSON(res, 200, { bookings: db.bookings });
      }
      return sendJSON(res, 200, { bookings: db.bookings.filter(b => b.userId === auth.id) });
    }

    // Bookings: Create (public or authenticated)
    if (req.method === "POST" && pathname === "/api/bookings") {
      const body = await readBody(req);
      const auth = getAuthUser(req);
      const db = readDB();
      const ref = "TAK-" + new Date().getFullYear() + "-" + Math.floor(1050 + Math.random() * 8900);
      const customer = clean(body.customer || (auth && auth.name), 120);
      const phone = clean(body.phone, 40);
      if (!customer || !phone) return sendJSON(res, 400, { error: "Your name and phone number are needed to book." });
      const srv = db.services.find(x => x.id === body.serviceId);
      const addonKeys = Array.isArray(body.addons) ? body.addons.map(String) : [];
      const wantsQuote = !srv || srv.mode === "quote" || body.quoteRequest === true || body.condition === "Post-Renovation / Dusty";
      let amount = 0;
      let monthly = 0;
      let details = { property: clean(body.propertyType, 120), frequency: "Once", crew: "", supplies: false, addons: [] };
      if (srv && srv.mode === "rooms") {
        const q = pricing.quote(srv.id, { rooms: body.rooms, frequency: body.frequency, supplies: body.supplies === true, addons: addonKeys, pieces: body.pieces, tools: body.tools, extraKeepers: body.extraKeepers }, srv.basePrice);
        amount = q.perVisit;
        monthly = q.perMonth;
        details = {
          property: [clean(body.propertyType, 120), q.summary].filter(Boolean).join(": "),
          frequency: q.frequency.label, crew: q.crew, supplies: q.supplies > 0,
          addons: q.addons.map(x => x.label).concat(q.extraKeepers ? [q.extraKeepers + " extra " + (q.extraKeepers === 1 ? pricing.KEEPER.one : pricing.KEEPER.many) + " (" + q.extraKeeperFee.toLocaleString("en-NG") + ")"] : []).concat(q.supplies ? ["Cleaning supplies (" + q.supplies.toLocaleString("en-NG") + ")"] : []).concat(q.tools.length ? ["Tools to bring: " + q.tools.map(t => t.label).join(", ") + " (" + q.toolsFee.toLocaleString("en-NG") + ")"] : [])
        };
      } else if (srv) {
        const extras = pricing.pickAddons({ addons: addonKeys, pieces: body.pieces });
        amount = srv.basePrice + extras.reduce((t, x) => t + x.total, 0);
        details.addons = extras.map(x => x.label);
      }
      const isQuote = wantsQuote || amount === 0;
      const booking = {
        ref,
        userId: auth ? auth.id : null,
        customer,
        email: auth ? auth.email : clean(body.email, 200).toLowerCase(),
        phone,
        service: srv ? srv.name : "Cleaning service",
        property: details.property,
        frequency: details.frequency,
        crew: isQuote ? "" : details.crew,
        monthly: isQuote ? 0 : monthly,
        location: clean(body.location, 200),
        address: clean(body.address, 300),
        date: clean(body.date, 80) || "Next available slot",
        addons: details.addons.length ? details.addons.join(", ") : "None",
        notes: clean(body.notes, 1000),
        amount: isQuote ? 0 : amount,
        isQuote,
        status: isQuote ? "Awaiting quotation" : "Booking received",
        staff: "Unassigned",
        createdAt: new Date().toISOString()
      };
      db.bookings.unshift(booking);
      writeDB(db);
      return sendJSON(res, 201, { booking });
    }

    // Bookings: Update status / staff / quote
    if (req.method === "PATCH" && pathname.startsWith("/api/bookings/")) {
      const auth = getAuthUser(req);
      if (!auth) return sendJSON(res, 401, { error: "Sign in first." });
      const ref = decodeURIComponent(pathname.replace("/api/bookings/", ""));
      const body = await readBody(req);
      const db = readDB();
      const booking = db.bookings.find(b => b.ref === ref);
      if (!booking) return sendJSON(res, 404, { error: "Booking not found." });
      if (auth.role === "admin") {
        if (typeof body.staff === "string") booking.staff = clean(body.staff, 120) || "Unassigned";
        if (typeof body.status === "string" && BOOKING_STATUSES.includes(body.status)) booking.status = body.status;
        if (typeof body.amount === "number" && body.amount >= 0) booking.amount = Math.round(body.amount);
        if (typeof body.isQuote === "boolean") booking.isQuote = body.isQuote;
      } else {
        // Customers can only accept a quote sent for their own booking
        if (booking.userId !== auth.id) return sendJSON(res, 404, { error: "Booking not found." });
        if (body.status !== "Quote accepted" || booking.status !== "Quote sent") {
          return sendJSON(res, 403, { error: "This booking can't be changed from your account. Call us to change it." });
        }
        booking.status = "Quote accepted";
        booking.isQuote = false;
      }
      writeDB(db);
      return sendJSON(res, 200, { booking });
    }

    // Saved properties
    if (req.method === "GET" && pathname === "/api/properties") {
      const auth = getAuthUser(req);
      if (!auth) return sendJSON(res, 401, { error: "Sign in to see saved properties." });
      const db = readDB();
      const items = db.savedProperties.filter(p => p.userId === auth.id);
      return sendJSON(res, 200, { properties: items });
    }
    if (req.method === "POST" && pathname === "/api/properties") {
      const auth = getAuthUser(req);
      if (!auth) return sendJSON(res, 401, { error: "Sign in to save a property." });
      const body = await readBody(req);
      if (!clean(body.label) || !clean(body.address)) return sendJSON(res, 400, { error: "A name and an address are required." });
      const db = readDB();
      const prop = {
        id: "prop-" + crypto.randomUUID(),
        userId: auth.id,
        label: clean(body.label, 120),
        type: clean(body.type, 120) || "3-Bedroom Flat",
        address: clean(body.address, 300)
      };
      db.savedProperties.push(prop);
      writeDB(db);
      return sendJSON(res, 201, { property: prop });
    }

    // Contact enquiries
    if (req.method === "POST" && pathname === "/api/contact") {
      const body = await readBody(req);
      const db = readDB();
      if (!clean(body.name) || !clean(body.phone)) return sendJSON(res, 400, { error: "Your name and phone number are needed." });
      const enquiry = {
        id: "enq-" + crypto.randomUUID(),
        name: clean(body.name, 120), phone: clean(body.phone, 40), email: clean(body.email, 200),
        service: clean(body.service, 120), area: clean(body.area, 200), message: clean(body.message, 2000),
        createdAt: new Date().toISOString()
      };
      db.enquiries.unshift(enquiry);
      writeDB(db);
      return sendJSON(res, 201, { ok: true, enquiry });
    }

    // Careers applications
    if (req.method === "POST" && pathname === "/api/careers") {
      const body = await readBody(req);
      const db = readDB();
      if (!clean(body.name) || !clean(body.phone)) return sendJSON(res, 400, { error: "Your name and phone number are needed." });
      const application = {
        id: "app-" + crypto.randomUUID(),
        name: clean(body.name, 120), phone: clean(body.phone, 40), email: clean(body.email, 200),
        role: clean(body.role, 120), experience: clean(body.experience, 2000),
        createdAt: new Date().toISOString()
      };
      db.applications.unshift(application);
      writeDB(db);
      return sendJSON(res, 201, { ok: true, application });
    }

    // Admin: contact messages and job applications
    if (req.method === "GET" && pathname === "/api/admin/messages") {
      const auth = getAuthUser(req);
      if (!auth || auth.role !== "admin") return sendJSON(res, 403, { error: "Admin access required." });
      const db = readDB();
      return sendJSON(res, 200, { enquiries: db.enquiries || [], applications: db.applications || [] });
    }

    // Photos
    if (req.method === "GET" && /^\/images\/[a-z0-9-]+\.(jpg|jpeg|png|webp)$/.test(pathname)) {
      const file = path.join(IMAGES_DIR, path.basename(pathname));
      if (!fs.existsSync(file)) return sendJSON(res, 404, { error: "Image not found." });
      res.writeHead(200, { "Content-Type": IMAGE_TYPES[path.extname(file)], "Cache-Control": "public, max-age=86400" });
      return fs.createReadStream(file).pipe(res);
    }

    // Serve frontend SPA
    if (req.method === "GET" && (pathname === "/" || pathname === "/index.html" || !pathname.startsWith("/api/"))) {
      const html = fs.readFileSync(INDEX_FILE, "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }

    return sendJSON(res, 404, { error: "Endpoint not found." });
  } catch (err) {
    return sendJSON(res, 500, { error: err.message || "Internal server error" });
  }
});

// Move room-priced services to the room-by-room prices (once per database)
function migratePricing() {
  const db = readDB();
  if (db.pricingVersion === PRICING_VERSION) return;
  db.services.forEach(s => {
    if (pricing.isRoomPriced(s.id)) { s.basePrice = pricing.defaultFrom(s.id); s.mode = "rooms"; }
  });
  db.pricingVersion = PRICING_VERSION;
  writeDB(db);
}

ensureAdmin();
migratePricing();
server.listen(PORT, () => {
  console.log(`TAK Care server running at http://localhost:${PORT}`);
});
