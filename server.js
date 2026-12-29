const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || "tak-care-dev-secret-change-in-production";
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const INDEX_FILE = path.join(__dirname, "index.html");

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
    users: [
      {
        id: "usr-admin-1",
        name: "TAK Care Admin",
        email: "admin@takcare.ng",
        phone: "+234 800 825 2273",
        role: "admin",
        passwordHash: hashPassword("admin123")
      },
      {
        id: "usr-cust-1",
        name: "Adebayo Johnson",
        email: "adebayo.johnson@example.ng",
        phone: "+234 803 555 0194",
        role: "customer",
        passwordHash: hashPassword("customer123")
      }
    ],
    services: [
      { id: "srv-1", category: "cleaning", name: "Regular Home Cleaning", basePrice: 25000, mode: "fixed", duration: "3-4 hrs" },
      { id: "srv-2", category: "cleaning", name: "Deep Home Cleaning", basePrice: 45000, mode: "fixed", duration: "5-7 hrs" },
      { id: "srv-3", category: "cleaning", name: "Move-In / Move-Out Cleaning", basePrice: 50000, mode: "fixed", duration: "6-8 hrs" },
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
      { id: "srv-14", category: "shortlet", name: "Short-let Turnover Cleaning & Linen Change", basePrice: 20000, mode: "fixed", duration: "2-3 hrs" },
      { id: "srv-15", category: "shortlet", name: "Multi-Unit Short-let Recurring Support", basePrice: 0, mode: "quote", duration: "Custom Schedule" }
    ],
    bookings: [
      {
        ref: "TAK-2026-1042",
        userId: "usr-cust-1",
        customer: "Adebayo Johnson",
        email: "adebayo.johnson@example.ng",
        phone: "+234 803 555 0194",
        service: "Deep Home Cleaning",
        property: "Semi-Detached Duplex (4 Beds, 4 Baths + 1-Room BQ)",
        location: "Lekki Phase 1 / Ikate, Lagos",
        date: "2026-12-30 • 08:00 AM",
        addons: "External Compound Wash, Oven Cleaning",
        amount: 85000,
        isQuote: false,
        status: "Booking confirmed",
        staff: "Team Alpha (Sup. Chinedu O.)",
        createdAt: new Date().toISOString()
      },
      {
        ref: "TAK-2026-1048",
        userId: "usr-cust-1",
        customer: "Adebayo Johnson",
        email: "adebayo.johnson@example.ng",
        phone: "+234 803 555 0194",
        service: "Post-Construction & Renovation Cleaning",
        property: "Fully Detached Duplex (5 Beds, 5 Baths + 2-Room BQ)",
        location: "Ikeja GRA / Maryland, Lagos",
        date: "2027-01-05 • 08:00 AM",
        addons: "External Compound Wash",
        amount: 0,
        isQuote: true,
        status: "Awaiting quotation",
        staff: "Unassigned",
        createdAt: new Date().toISOString()
      }
    ],
    savedProperties: [
      { id: "prop-1", userId: "usr-cust-1", label: "Primary Residence", type: "Semi-Detached Duplex + 1-Room BQ", address: "Plot 18, Admiralty Way, Lekki Phase 1, Lagos" },
      { id: "prop-2", userId: "usr-cust-1", label: "Renovation Project House", type: "Fully Detached Duplex + 2-Room BQ", address: "12 Oduduwa Crescent, Ikeja GRA, Lagos" }
    ],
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
        name: String(name).trim(),
        email: normalized,
        phone: String(phone || "").trim(),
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
      const { email, password } = await readBody(req);
      const db = readDB();
      const normalized = String(email || "").trim().toLowerCase();
      const user = db.users.find(u => u.email === normalized);
      if (!user || !verifyPassword(String(password || ""), user.passwordHash)) {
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
      const db = readDB();
      const auth = getAuthUser(req);
      if (auth && auth.role === "admin") {
        return sendJSON(res, 200, { bookings: db.bookings });
      }
      if (auth) {
        return sendJSON(res, 200, { bookings: db.bookings.filter(b => b.userId === auth.id || b.email === auth.email) });
      }
      // Demo read fallback when browsing unauthenticated
      return sendJSON(res, 200, { bookings: db.bookings });
    }

    // Bookings: Create (public or authenticated)
    if (req.method === "POST" && pathname === "/api/bookings") {
      const body = await readBody(req);
      const auth = getAuthUser(req);
      const db = readDB();
      const ref = "TAK-" + new Date().getFullYear() + "-" + Math.floor(1050 + Math.random() * 8900);
      const isQuote = Boolean(body.isQuote) || Number(body.amount || 0) === 0;
      const booking = {
        ref,
        userId: auth ? auth.id : null,
        customer: String(body.customer || "Guest Customer").trim(),
        email: String(body.email || "").trim().toLowerCase(),
        phone: String(body.phone || "").trim(),
        service: String(body.service || "Cleaning Service").trim(),
        property: String(body.property || "").trim(),
        location: String(body.location || "").trim(),
        date: String(body.date || "Next Available Slot").trim(),
        addons: String(body.addons || "None").trim(),
        amount: isQuote ? 0 : Math.round(Number(body.amount || 0)),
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
      const ref = pathname.replace("/api/bookings/", "");
      const body = await readBody(req);
      const db = readDB();
      const booking = db.bookings.find(b => b.ref === ref);
      if (!booking) return sendJSON(res, 404, { error: "Booking not found." });
      if (typeof body.staff === "string") booking.staff = body.staff;
      if (typeof body.status === "string") booking.status = body.status;
      if (typeof body.amount === "number") booking.amount = Math.round(body.amount);
      if (typeof body.isQuote === "boolean") booking.isQuote = body.isQuote;
      writeDB(db);
      return sendJSON(res, 200, { booking });
    }

    // Saved properties
    if (req.method === "GET" && pathname === "/api/properties") {
      const db = readDB();
      const auth = getAuthUser(req);
      const items = auth ? db.savedProperties.filter(p => p.userId === auth.id) : db.savedProperties;
      return sendJSON(res, 200, { properties: items });
    }
    if (req.method === "POST" && pathname === "/api/properties") {
      const body = await readBody(req);
      if (!body.label || !body.address) return sendJSON(res, 400, { error: "Label and address are required." });
      const auth = getAuthUser(req);
      const db = readDB();
      const prop = {
        id: "prop-" + crypto.randomUUID(),
        userId: auth ? auth.id : "usr-cust-1",
        label: String(body.label).trim(),
        type: String(body.type || "3-Bedroom Flat").trim(),
        address: String(body.address).trim()
      };
      db.savedProperties.push(prop);
      writeDB(db);
      return sendJSON(res, 201, { property: prop });
    }

    // Contact enquiries
    if (req.method === "POST" && pathname === "/api/contact") {
      const body = await readBody(req);
      const db = readDB();
      const enquiry = {
        id: "enq-" + crypto.randomUUID(),
        ...body,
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
      const application = {
        id: "app-" + crypto.randomUUID(),
        ...body,
        createdAt: new Date().toISOString()
      };
      db.applications.unshift(application);
      writeDB(db);
      return sendJSON(res, 201, { ok: true, application });
    }

    // Admin Reset Demo Data
    if (req.method === "POST" && pathname === "/api/admin/reset") {
      const fresh = seedDatabase();
      writeDB(fresh);
      return sendJSON(res, 200, { ok: true });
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

server.listen(PORT, () => {
  console.log(`TAK Care full-stack server running at http://localhost:${PORT}`);
  console.log("Demo Admin:    admin@takcare.ng / admin123");
  console.log("Demo Customer: adebayo.johnson@example.ng / customer123");
});
