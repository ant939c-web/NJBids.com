/* NJBids — shared app logic: layout, state, helpers. */

/* ---------------- State (localStorage) ---------------- */
const Store = {
  get(k, d) { try { const v = localStorage.getItem("njb_" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem("njb_" + k, JSON.stringify(v)); },
  del(k) { localStorage.removeItem("njb_" + k); }
};

const Auth = {
  users() { return Store.get("users", {}); },
  current() {
    const email = Store.get("session", null) || sessionStorage.getItem("njb_session_tmp");
    return email ? this.users()[email] || null : null;
  },
  async hash(pw) {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("njbids:" + pw));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
    }
    return btoa(pw);
  },
  async register(data) {
    const users = this.users();
    const email = data.email.trim().toLowerCase();
    if (users[email]) throw new Error("An account with this email already exists.");
    users[email] = {
      email, firstName: data.firstName, lastName: data.lastName, birthday: data.birthday || "",
      location: data.location, pw: await this.hash(data.password), phone: data.phone || "",
      address: "", apt: "", city: "", state: "", zip: "", categories: [], verified: false, role: "user",
      prefs: { outbid: true, won: true, newsletter: true, sms: false }, created: Date.now()
    };
    Store.set("users", users);
    return users[email];
  },
  async login(email, pw, keep = true) {
    email = email.trim().toLowerCase();
    const u = this.users()[email];
    if (!u || u.pw !== await this.hash(pw)) throw new Error("Invalid email or password.");
    if (keep) Store.set("session", email); else { Store.del("session"); sessionStorage.setItem("njb_session_tmp", email); }
    return u;
  },
  socialLogin(provider) {
    const email = `demo.${provider.toLowerCase()}@${SITE.domain}`;
    const users = this.users();
    if (!users[email]) {
      users[email] = { email, firstName: "Demo", lastName: provider, birthday: "", location: App.location(), pw: "", phone: "",
        address: "", apt: "", city: "", state: "", zip: "", categories: [], verified: true,
        prefs: { outbid: true, won: true, newsletter: false, sms: false }, created: Date.now() };
      Store.set("users", users);
    }
    Store.set("session", email);
  },
  update(patch) {
    const u = this.current(); if (!u) return;
    const users = this.users(); users[u.email] = { ...users[u.email], ...patch }; Store.set("users", users);
  },
  role() { const u = this.current(); return u ? (u.role || "user") : null; },
  isAdmin() { return this.role() === "admin"; },
  isSeller() { return ["seller", "admin"].includes(this.role()); },
  // Creates the owner/admin account the first time the site runs.
  // CHANGE THIS PASSWORD after your first login (Account > Change Password).
  async ensureAdmin() {
    const users = this.users();
    if (Object.values(users).some(u => u.role === "admin")) return;
    const email = SITE.adminEmail;
    users[email] = { ...(users[email] || {}), email, firstName: "Admin", lastName: SITE.name, birthday: "", location: LOCATIONS[0].id,
      pw: await this.hash(SITE.adminDefaultPassword), phone: "", address: "", apt: "", city: "", state: "NJ", zip: "", categories: [],
      verified: true, role: "admin", prefs: { outbid: true, won: true, newsletter: false, sms: false }, created: Date.now() };
    Store.set("users", users);
  },
  logout() { Store.del("session"); sessionStorage.removeItem("njb_session_tmp"); },
  remove() { const u = this.current(); if (!u) return; const users = this.users(); delete users[u.email]; Store.set("users", users); this.logout(); }
};

/* ---------------- Per-user storage ---------------- */
const U = {
  key(k, email) { return "u:" + (email || (Auth.current() || {}).email || "guest") + ":" + k; },
  get(k, d, email) { return Store.get(this.key(k, email), d); },
  set(k, v, email) { Store.set(this.key(k, email), v); }
};
const round2 = n => Math.round(n * 100) / 100;
const DAY = 86400000;

/* ---------------- Notifications ---------------- */
const Notify = {
  list(email) { return U.get("notifs", [], email); },
  unread() { return this.list().filter(n => !n.read).length; },
  add(email, text, link = "account.html#active", kind = "info") {
    if (!email) return;
    const n = this.list(email);
    n.unshift({ id: Date.now() + "" + Math.floor(Math.random() * 1000), text, link, kind, time: Date.now(), read: false });
    U.set("notifs", n.slice(0, 100), email);
  },
  read(id) { const n = this.list(); n.forEach(x => { if (!id || x.id === id) x.read = true; }); U.set("notifs", n); }
};

/* ---------------- Wallet ---------------- */
const Wallet = {
  cards(email) { return U.get("cards", [], email); },
  default(email) { const c = this.cards(email); return c.find(x => x.isDefault) || c[0] || null; },
  label(c) { return c ? `${c.brand} •••• ${c.last4}` : "No card"; }
};

/* ---------------- Fees ---------------- */
const Fees = {
  all(email) { return U.get("fees", [], email); },
  due(email) { return this.all(email).filter(f => f.status === "due"); },
  dueTotal(email) { return round2(this.due(email).reduce((s, f) => s + f.amount, 0)); },
  relisting(price) { return Math.max(SITE.relistingFeeMin, round2(price * SITE.relistingFeeRate)); },
  create(email, f) {
    const all = this.all(email);
    all.unshift({ id: "F" + Date.now() + Math.floor(Math.random() * 100), issued: Date.now(), status: "due", ...f });
    U.set("fees", all, email);
    Notify.add(email, `A ${f.type.toLowerCase()} of ${fmt2(f.amount)} was added to your account.`, "account.html#fees", "fee");
  },
  pay(ids) {
    const u = Auth.current(); const card = Wallet.default();
    if (!card) throw new Error("Add a card to your wallet first.");
    const all = this.all(); const paying = all.filter(f => ids.includes(f.id) && f.status === "due");
    if (!paying.length) throw new Error("Select at least one fee.");
    paying.forEach(f => { f.status = "paid"; f.paidAt = Date.now(); });
    U.set("fees", all);
    const sub = round2(paying.reduce((s, f) => s + f.amount, 0)); const tax = 0; // fees are charged exactly as shown
    Receipts.add(u.email, { type: "fees", location: paying[0].location, fees: paying.map(f => f.id), count: paying.length,
      subtotal: sub, premium: 0, lotFees: 0, tax, total: round2(sub + tax), card: Wallet.label(card) });
    return round2(sub + tax);
  }
};

/* ---------------- Receipts ---------------- */
const Receipts = {
  all(email) { return U.get("receipts", [], email); },
  add(email, r) {
    const all = this.all(email);
    const rec = { id: String(20000000 + Math.floor(Math.random() * 79999999)), time: Date.now(), ...r };
    all.unshift(rec); U.set("receipts", all, email); return rec;
  },
  get(id) { return this.all().find(r => r.id === id); }
};

/* ---------------- Won items / pickups ---------------- */
const Orders = {
  wins(email) { return U.get("wins", {}, email); },
  save(w, email) { U.set("wins", w, email); },
  list(email) { return Object.values(this.wins(email)).sort((a, b) => b.endedAt - a.endedAt); },
  deadline(w) { return w.endedAt + SITE.pickupDays * DAY; },
  costs(price) {
    const premium = round2(price * SITE.buyerPremium), lot = SITE.lotFee;
    const tax = round2((price + premium + lot) * SITE.salesTax);
    return { premium, lot, tax, total: round2(price + premium + lot + tax) };
  },
  // Close finished auctions for the logged-in user: create wins, receipts and notifications.
  settle() {
    const u = Auth.current(); if (!u) return;
    const settled = U.get("settled", []); const mine = U.get("mybids", []);
    const wins = this.wins(); const now = Date.now(); const newWins = [];
    mine.forEach(id => {
      if (settled.includes(id)) return;
      const raw = ITEMS.find(i => i.id === id); if (!raw) return;
      const s = Bids.state(raw); if (s.endsAt > now) return;
      settled.push(id);
      if (s.leader === u.email) {
        const c = this.costs(s.bid);
        wins[id] = { id, title: s.title, icon: s.icon, photo: s.photos ? s.photos[0] : null, category: s.category, price: s.bid, ...c,
          location: s.location, endedAt: s.endsAt, status: "awaiting" };
        newWins.push(wins[id]);
        Notify.add(u.email, `You won "${s.title}" for ${fmt(s.bid)}! Schedule your pickup within ${SITE.pickupDays} days.`, "account.html#pickups", "won");
      } else {
        Notify.add(u.email, `Auction ended: you did not win "${s.title}".`, "account.html#lost", "lost");
      }
    });
    // One receipt per location for the newly won items (charged to the default card).
    const byLoc = {};
    newWins.forEach(w => (byLoc[w.location] = byLoc[w.location] || []).push(w));
    Object.entries(byLoc).forEach(([loc, ws]) => {
      const sum = k => round2(ws.reduce((s, w) => s + w[k], 0));
      const r = Receipts.add(u.email, { type: "purchase", location: loc, items: ws.map(w => w.id), count: ws.length,
        subtotal: sum("price"), premium: sum("premium"), lotFees: sum("lot"), tax: sum("tax"), total: sum("total"), card: Wallet.label(Wallet.default()) });
      ws.forEach(w => { w.receipt = r.id; w.purchasedAt = r.time; });
    });
    // Forfeit items not picked up in time.
    Object.values(wins).forEach(w => {
      if ((w.status === "awaiting" || w.status === "scheduled") && now > this.deadline(w)) {
        w.status = "forfeited";
        Notify.add(u.email, `"${w.title}" was not picked up in time and has been forfeited.`, "account.html#purchases", "forfeit");
      }
    });
    U.set("settled", settled); this.save(wins);
    // Mark missed appointments
    const ap = Appts.list(); let ch = false;
    ap.forEach(a => { if (a.status === "scheduled" && now > a.time + 2 * 3600000) { a.status = "missed"; ch = true;
      a.items.forEach(id => { if (wins[id] && wins[id].status === "scheduled") wins[id].status = "awaiting"; });
      Notify.add(u.email, `You missed your pickup appointment on ${new Date(a.time).toLocaleString()}. Please schedule a new one.`, "account.html#pickups", "missed"); } });
    if (ch) { U.set("appts", ap); this.save(wins); }
  },
  cancel(id) {
    const u = Auth.current(); const wins = this.wins(); const w = wins[id];
    if (!w || !["awaiting", "scheduled"].includes(w.status)) throw new Error("This item can't be canceled.");
    if (w.status === "scheduled") Appts.removeItem(w.appt, id);
    w.status = "canceled"; w.canceledAt = Date.now(); this.save(wins);
    Receipts.add(u.email, { type: "refund", location: w.location, items: [id], count: 1, subtotal: -w.price, premium: -w.premium, lotFees: -w.lot, tax: -w.tax, total: -w.total, card: Wallet.label(Wallet.default()) });
    Fees.create(u.email, { amount: Fees.relisting(w.price), type: "Relisting Fee", inv: id, location: w.location });
  }
};

/* ---------------- Appointments ---------------- */
const Appts = {
  list(email) { return U.get("appts", [], email); },
  create(loc, time, items) {
    const u = Auth.current(); const wins = Orders.wins();
    if (!items.length) throw new Error("Select at least one item.");
    if (!(time > Date.now())) throw new Error("Pick a future time.");
    items.forEach(id => { if (!wins[id] || wins[id].status !== "awaiting" || wins[id].location !== loc) throw new Error("Some items can't be scheduled."); });
    const a = { id: "AP" + Date.now(), loc, time, items, status: "scheduled", created: Date.now() };
    const all = this.list(); all.unshift(a); U.set("appts", all);
    items.forEach(id => { wins[id].status = "scheduled"; wins[id].appt = a.id; }); Orders.save(wins);
    Notify.add(u.email, `Pickup scheduled for ${new Date(time).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} at ${locById(loc).label}.`, "account.html#appointments", "appt");
    return a;
  },
  cancel(id, email) {
    const all = this.list(email); const a = all.find(x => x.id === id); if (!a || a.status !== "scheduled") return;
    a.status = "canceled"; U.set("appts", all, email);
    const wins = Orders.wins(email); a.items.forEach(i => { if (wins[i] && wins[i].status === "scheduled") { wins[i].status = "awaiting"; delete wins[i].appt; } });
    Orders.save(wins, email);
  },
  removeItem(apptId, itemId) {
    const all = this.list(); const a = all.find(x => x.id === apptId); if (!a) return;
    a.items = a.items.filter(i => i !== itemId); if (!a.items.length) a.status = "canceled"; U.set("appts", all);
  },
  // Admin: mark as completed (items picked up)
  complete(id, email) {
    const all = this.list(email); const a = all.find(x => x.id === id); if (!a) return;
    a.status = "complete"; a.completedAt = Date.now(); U.set("appts", all, email);
    const wins = Orders.wins(email); a.items.forEach(i => { if (wins[i]) { wins[i].status = "picked"; wins[i].pickedAt = Date.now(); } });
    Orders.save(wins, email);
    Notify.add(email, `Thanks for picking up ${a.items.length} item(s)! Returns are accepted within ${SITE.returnDays} days.`, "account.html#purchases", "picked");
  },
  missed(id, email) {
    const all = this.list(email); const a = all.find(x => x.id === id); if (!a) return;
    a.status = "missed"; U.set("appts", all, email);
    const wins = Orders.wins(email); a.items.forEach(i => { if (wins[i] && wins[i].status === "scheduled") { wins[i].status = "awaiting"; delete wins[i].appt; } });
    Orders.save(wins, email);
    Notify.add(email, "You missed your pickup appointment. Please schedule a new one before the deadline.", "account.html#pickups", "missed");
  }
};

/* ---------------- Returns ---------------- */
const Returns = {
  list(email) { return U.get("returns", [], email); },
  eligible() {
    const open = new Set(this.list().filter(r => r.status !== "denied").map(r => r.itemId));
    return Orders.list().filter(w => w.status === "picked" && Date.now() - w.pickedAt <= SITE.returnDays * DAY && !open.has(w.id));
  },
  request(itemId, reason, note) {
    const u = Auth.current();
    if (!this.eligible().some(w => w.id === itemId)) throw new Error("This item isn't eligible for return.");
    const all = this.list(); all.unshift({ id: "R" + Date.now(), itemId, reason, note, status: "pending", created: Date.now() }); U.set("returns", all);
    Notify.add(u.email, "Your return request was received. We'll review it shortly.", "account.html#returns", "return");
  },
  decide(email, id, approve, note = "") {
    const all = this.list(email); const r = all.find(x => x.id === id); if (!r || r.status !== "pending") return;
    r.status = approve ? "approved" : "denied"; r.note = note; r.decided = Date.now(); U.set("returns", all, email);
    const wins = Orders.wins(email); const w = wins[r.itemId];
    if (approve && w) {
      w.status = "returned"; Orders.save(wins, email);
      Receipts.add(email, { type: "refund", location: w.location, items: [w.id], count: 1, subtotal: -w.price, premium: -w.premium, lotFees: -w.lot, tax: -w.tax, total: -w.total, card: Wallet.label(Wallet.default(email)) });
    }
    Notify.add(email, approve ? `Your return for "${w ? w.title : r.itemId}" was approved. A refund of ${w ? fmt2(w.total) : ""} is on its way.` : `Your return request was denied. ${note}`, "account.html#returns", "return");
  }
};

/* ---------------- Communication preferences ---------------- */
const PREF_GROUPS = [
  { key: "bidding", title: "Bidding & Auctions", items: [["won", "Won", "🏆"], ["outbid", "Outbid", "🔨"], ["warning", "2 Minute Warning", "⏱️"], ["saved", "Saved Search Alert", "🔔"]] },
  { key: "orders", title: "Item & Order Updates", items: [["expiring", "Won Item Expiring Soon", "⌛"], ["found", "Lost item found", "🔎"], ["trashed", "Item has been trashed", "🗑️"], ["lostitem", "Item has been lost", "❗"]] },
  { key: "appts", title: "Appointments & Scheduling", items: [["reminder", "Appointment Reminder", "📅"], ["missed", "Appointment Missed", "⚠️"]] },
  { key: "marketing", title: "Marketing & Promotions", items: [["promos", "Promotions", "🏷️"], ["news", "Announcements", "📣"]] }
];
const Prefs = {
  get() {
    const d = {}; ["email", "text", "push"].forEach(ch => { d[ch] = {}; PREF_GROUPS.forEach(g => g.items.forEach(([k]) => d[ch][k] = ch !== "text" || ["won", "outbid", "reminder"].includes(k))); });
    const saved = U.get("commPrefs", null);
    if (saved) ["email", "text", "push"].forEach(ch => Object.assign(d[ch], saved[ch] || {}));
    return d;
  },
  set(p) { U.set("commPrefs", p); }
};

/* ---------------- Bids / watchlist ---------------- */
const Bids = {
  // per-item state shared by everyone: { [id]: { bid, bids, history:[{who,amount,time}], leader, max, endsAt } }
  all() { return Store.get("bids", {}); },
  state(item) {
    const o = this.all()[item.id];
    return o ? { ...item, bid: o.bid, bids: o.bids, leader: o.leader, max: o.max, history: o.history || [], endsAt: o.endsAt || item.endsAt } : { ...item, history: [] };
  },
  minNext(cur) { return cur < 10 ? cur + 1 : cur < 100 ? cur + 2 : cur < 500 ? cur + 5 : cur + 10; },
  minBid(s) { return s.bids === 0 ? s.bid : this.minNext(s.bid); },
  canBid() {
    const u = Auth.current();
    if (!u) return { ok: false, reason: "login" };
    if (!Wallet.default()) return { ok: false, reason: "card", msg: "Add a card to your wallet before bidding." };
    if (Fees.due().length) return { ok: false, reason: "fees", msg: `You have ${fmt2(Fees.dueTotal())} in unpaid fees. Pay them to get back to bidding.` };
    return { ok: true };
  },
  place(item, amount) {
    const u = Auth.current(); if (!u) throw new Error("login");
    const chk = this.canBid(); if (!chk.ok) throw new Error(chk.msg);
    const s = this.state(item);
    if (Date.now() > s.endsAt) throw new Error("This auction has ended.");
    if (item.sellerEmail && item.sellerEmail === u.email) throw new Error("You can't bid on your own item.");
    amount = Math.floor(+amount);
    const min = this.minBid(s);
    if (!(amount >= min)) throw new Error(`Minimum bid is ${fmt(min)}.`);
    const all = this.all();
    const rec = all[item.id] || { bid: item.bid, bids: item.bids, history: [], endsAt: item.endsAt };
    const now = Date.now();
    const mine = U.get("mybids", []); if (!mine.includes(item.id)) { mine.push(item.id); U.set("mybids", mine); }
    // Demo: simulate another bidder's maximum on catalog items (not on seller listings).
    const rival = item.sellerEmail ? 0 : Math.round(item.retail * (0.25 + ((item.id * 7919) % 40) / 100));
    if (rival > amount && rec.leader !== u.email) {
      rec.bid = Math.min(rival, this.minNext(amount));
      rec.bids += 2; rec.leader = "other";
      rec.history.unshift({ who: "Bidder " + (item.id % 97), amount: rec.bid, time: now + 1 }, { who: "you", amount, time: now });
      all[item.id] = rec; Store.set("bids", all);
      Notify.add(u.email, `You've been outbid on "${item.title}". Current price: ${fmt(rec.bid)}.`, "item.html?id=" + item.id, "outbid");
      return { outbid: true, bid: rec.bid };
    }
    if (rec.leader === u.email) { rec.max = Math.max(rec.max || 0, amount); rec.history.unshift({ who: "you", amount, time: now, note: "max raised" }); }
    else {
      rec.bid = rec.bids === 0 ? min : Math.min(amount, Math.max(min, rival ? this.minNext(rival) : min));
      rec.bids += 1; rec.leader = u.email; rec.max = amount;
      rec.history.unshift({ who: "you", amount: rec.bid, time: now });
    }
    all[item.id] = rec; Store.set("bids", all);
    return { outbid: false, bid: rec.bid };
  },
  // Admin tool: close an auction right now.
  endNow(item) {
    const all = this.all();
    const rec = all[item.id] || { bid: item.bid, bids: item.bids, history: [], endsAt: item.endsAt };
    rec.endsAt = Date.now() - 1000; all[item.id] = rec; Store.set("bids", all);
  },
  mine() { return U.get("mybids", []).map(id => ITEMS.find(i => i.id === id)).filter(Boolean).map(i => this.state(i)); }
};

const Watch = {
  list() { return U.get("watch", []); },
  has(id) { return this.list().includes(id); },
  toggle(id) {
    const l = this.list(); const i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1); else l.push(id);
    U.set("watch", l); return i < 0;
  }
};

/* ---------------- Helpers ---------------- */
const fmt = n => "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const fmt2 = n => "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const qs = (s, el = document) => el.querySelector(s);
const qsa = (s, el = document) => [...el.querySelectorAll(s)];
const param = k => new URLSearchParams(location.search).get(k);
const catById = id => CATEGORIES.find(c => c.id === id);
const locById = id => LOCATIONS.find(l => l.id === id);

function timeLeft(ts) {
  let s = Math.max(0, Math.floor((ts - Date.now()) / 1000));
  if (s === 0) return "Ended";
  const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60); s %= 60;
  if (d) return `${d}d ${h}h ${m}m`;
  if (h) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}
function tickTimers() {
  qsa("[data-ends]").forEach(el => {
    const t = +el.dataset.ends;
    el.textContent = timeLeft(t);
    el.classList.toggle("urgent", t - Date.now() < 3600000);
  });
}
setInterval(tickTimers, 1000);

function toast(msg, type = "") {
  let t = qs(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.className = "toast show " + type;
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 3200);
}

// Unique, easy-to-read verification code (no 0/O/1/I to avoid confusion).
function genCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const used = new Set(Store.get("listings", []).map(l => l.code));
  let c;
  do { c = "NJB-" + [...Array(4)].map(() => A[Math.floor(Math.random() * A.length)]).join("") + "-" + [...Array(3)].map(() => A[Math.floor(Math.random() * A.length)]).join(""); }
  while (used.has(c));
  return c;
}
// Resize an uploaded image so it fits in browser storage.
function compressImage(file, max = 900, q = 0.72) {
  return new Promise((res, rej) => {
    if (!file.type.startsWith("image/")) return rej(new Error("Only image files are allowed."));
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL("image/jpeg", q));
      };
      img.onerror = () => rej(new Error("Could not read the image."));
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
function saveStore(k, v) {
  try { Store.set(k, v); return true; }
  catch { toast("Storage is full. Delete old products or use fewer/smaller photos.", "error"); return false; }
}
function itemImg(it, cls = "") {
  return it.photos && it.photos.length ? `<img src="${it.photos[0]}" alt="" class="${cls}" style="width:100%;height:100%;object-fit:cover">` : it.icon;
}

function condClass(c) { return c === "Used" ? "used" : c === "Damaged" ? "damaged" : ""; }

function itemTags(it) {
  const t = [];
  if (it.condition === "Used") t.push("used"); if (it.condition === "Open Box") t.push("open box");
  if (it.condition === "Damaged") t.push("minor damage"); if (it.condition === "Like New") t.push("like new");
  if (!it.photos && it.id % 5 === 0) t.push("untested"); if (!it.photos && it.id % 11 === 0) t.push("missing parts");
  return t;
}
function starsHTML(r) { const n = Math.round(r); return `<span class="g-stars">${"★".repeat(n)}<span class="off">${"★".repeat(5 - n)}</span></span>`; }

// Auction card. mode: "live" (default) | "won" | "lost"
const STATUS_INFO = {
  winning: ["Yay! You're winning.", "<b>WINNING:</b> This is exciting. Keep an eye out until the end to ensure you take home this item!"],
  outbid: ["Oh no, you've been outbid.", "<b>OUTBID:</b> Another bidder has a higher maximum bid. Raise your bid to get back in the lead!"],
  won: ["Congratulations, you won!", "<b>WON:</b> Schedule your pickup within " + SITE.pickupDays + " days so you don't lose this item."],
  lost: ["Sorry, you didn't win this one.", "<b>LOST:</b> Don't worry — thousands of new auctions are listed every day."]
};
function bidderCount(it) { return it.bids ? Math.max(1, Math.min(it.bids, Math.round(it.bids * (0.5 + (it.id % 6) / 10)))) : 0; }
function watcherCount(it) { return (it.id * 31) % 37 + it.bids * 2 + (Watch.has(it.id) ? 1 : 0); }
let SHOW_INFO = null; // card id whose status message opens after the next render
function itemCard(raw, mode = "live", extra = {}) {
  const it = Bids.state(raw);
  const cat = catById(it.category) || {};
  const loc = locById(it.location) || {};
  const on = Watch.has(it.id);
  const u = Auth.current();
  const ended = it.endsAt <= Date.now();
  const st = mode === "won" ? "won" : mode === "lost" ? "lost"
    : !u || ended ? "" : it.leader === u.email ? "winning" : (it.leader === "other" && U.get("mybids", []).includes(it.id) ? "outbid" : "");
  const actions = `<div class="ac-actions"><button type="button" class="${on ? "on" : ""}" data-watch="${it.id}" aria-label="Watchlist">${on ? "♥" : "♡"}</button><button type="button" data-share="${it.id}" aria-label="Share">⤴</button></div>`;
  const status = st ? `<div class="ac-status ${st}"><button type="button" data-info title="What does this mean?">${st.toUpperCase()}</button>${actions}</div>` : "";
  const info = st ? `<div class="ac-info"><h4>${STATUS_INFO[st][0]}</h4><p>${STATUS_INFO[st][1]}</p><button type="button" data-info>Dismiss</button></div>` : "";
  const days = Math.max(0, Math.floor((Date.now() - it.endsAt) / DAY));
  const prem = Math.round(SITE.buyerPremium * 100) + "%";
  const boxes = `<div class="ac-boxes">
      <div><small>${ended ? "ENDED" : "TIME LEFT"}</small><b ${ended ? "" : `class="timer" data-ends="${it.endsAt}"`}>${ended ? (days ? days + " days" : "Today") : timeLeft(it.endsAt)}</b></div>
      <div><small>${ended ? "FINAL PRICE" : "CURRENT PRICE"}</small><b>${fmt(it.bid)}</b></div>
    </div>`;
  let body;
  if (st === "winning" || st === "outbid") {
    const min = Bids.minBid(it);
    body = `${boxes}
    <div class="ac-meta"><div><b>BIDDERS</b>${bidderCount(it)}</div><div><b>BIDS</b>${it.bids}</div><div><b>WATCHERS</b>${watcherCount(it)}</div></div>
    <div class="ac-meta two"><div><b>EST. RETAIL</b>${fmt2(it.retail)}</div><div><b>BUYER'S PREM.</b>${prem}</div></div>
    <form class="ac-raise" data-raise="${it.id}">
      <label><small>Minimum bid</small><span><i>$</i><input type="number" inputmode="numeric" min="${min}" step="1" placeholder="${min}" aria-label="Your maximum bid"></span></label>
      <button>${st === "winning" ? "RAISE BID" : "BID AGAIN"}</button>
    </form>`;
  } else {
    const foot = mode === "won" ? `<a class="ac-foot-full ${extra.footClass || ""}" href="${extra.footLink || "account.html#pickups"}">${extra.foot || "PICK UP"}</a>`
      : mode === "lost" || ended ? `<a class="ac-foot-full explore" href="search.html?cat=${it.category}">EXPLORE</a>`
      : `<div class="ac-foot"><span>min bid ${fmt(Bids.minBid(it))}</span><button type="button" data-bid="${it.id}">PLACE BID</button></div>`;
    body = `${boxes}
    <div class="ac-meta"><div><b>EST. RETAIL</b>${fmt2(it.retail)}</div><div><b>BIDS</b>${it.bids}</div><div><b>BUYER'S PREM.</b>${prem}</div></div>
    <div class="ac-loc">${I.pin}${loc.city || ""}</div>
    <div class="ac-cond">${starsHTML(it.rating)}<div class="ac-tags">${itemTags(it).map(t => `<span>${t}</span>`).join("")}</div></div>
    ${foot}`;
  }
  const open = SHOW_INFO === it.id ? " info-open" : "";
  return `<article class="ac-card ${st ? "st-" + st : ""}${open}" data-card="${it.id}">
    <a class="ac-title" href="item.html?id=${it.id}" title="${esc(it.title)}">${esc(it.title)}</a>
    ${status}
    <div class="ac-img" style="--bg:${cat.bg || "#eee"}">
      ${st ? "" : actions}
      <a href="item.html?id=${it.id}" class="ac-pic">${itemImg(it)}</a>
      ${info}
    </div>
    ${body}
  </article>`;
}

/* ---------------- Modal + bid dialog ---------------- */
function modal(html, cls = "") {
  const m = document.createElement("div"); m.className = "modal-bg";
  m.innerHTML = `<div class="modal ${cls}"><button class="close" aria-label="Close">×</button>${html}</div>`;
  m.addEventListener("click", e => { if (e.target === m || e.target.classList.contains("close")) m.remove(); });
  document.body.appendChild(m); return m;
}
function refreshPage() { document.dispatchEvent(new CustomEvent("njb:refresh")); }
function openBidModal(id) {
  const raw = ITEMS.find(i => i.id === id); if (!raw) return;
  if (!Auth.current()) { location.href = "login.html?next=" + encodeURIComponent("item.html?id=" + id); return; }
  const chk = Bids.canBid();
  if (!chk.ok) {
    const m = modal(`<h2 style="margin-top:0">Can't bid yet</h2><p>${chk.msg}</p><a class="btn btn-primary" href="account.html#${chk.reason === "card" ? "wallet" : "fees"}">${chk.reason === "card" ? "Add a card" : "Pay fees"}</a>`);
    return m;
  }
  const s = Bids.state(raw); const min = Bids.minBid(s);
  const m = modal(`<h3 style="margin:0 30px 10px 0">${esc(s.title)}</h3>
    <div class="bid-stats"><div>Current Price<b>${fmt(s.bid)}</b></div><div>Bids<b>${s.bids}</b></div><div>Time Left<b class="timer" data-ends="${s.endsAt}">${timeLeft(s.endsAt)}</b></div></div>
    <form id="mBid"><label style="font-size:12px;font-weight:600">Your maximum bid (min ${fmt(min)})</label>
      <div class="bid-form" style="margin-top:6px"><input type="number" id="mAmt" min="${min}" step="1" value="${min}"><button class="btn btn-primary">Place Bid</button></div>
      <div style="font-size:12px;color:var(--muted);margin-top:8px">Bids are binding. A ${Math.round(SITE.buyerPremium * 100)}% buyer's premium, ${fmt2(SITE.lotFee)} lot fee and tax are added if you win. Charged to ${Wallet.label(Wallet.default())}.</div>
    </form>`, "modal-sm");
  qs("#mBid", m).onsubmit = e => {
    e.preventDefault();
    try {
      const r = Bids.place(raw, +qs("#mAmt", m).value);
      m.remove();
      toast(r.outbid ? `Another bidder has a higher max. Current price: ${fmt(r.bid)}` : "Bid placed — you're winning!", r.outbid ? "error" : "");
      SHOW_INFO = id; refreshPage(); SHOW_INFO = null;
    } catch (er) { toast(er.message, "error"); }
  };
}

const EMPTY_ART = (happy = true) => `<svg viewBox="0 0 160 150" width="150" aria-hidden="true">
  <path d="M28 58 80 44l52 14-52 14z" fill="#d9cdb8"/><path d="M28 58v58l52 18V72z" fill="#e9dfcc"/><path d="M132 58v58l-52 18V72z" fill="#dccfb6"/>
  <path d="M28 58 12 40l52-14 16 18z" fill="#efe6d6"/><path d="M132 58l16-18-52-14-16 18z" fill="#e4d8c3"/>
  <circle cx="62" cy="96" r="4" fill="#333"/><circle cx="98" cy="96" r="4" fill="#333"/>
  <path d="${happy ? "M66 110q14 10 28 0" : "M66 116q14-10 28 0"}" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/>
  <circle cx="122" cy="20" r="4" fill="var(--accent)"/><path d="M122 26q-10 14 4 22" stroke="#bbb" stroke-dasharray="3 4" fill="none"/>
</svg>`;
function emptyState(text, happy = true, btn = true) {
  return `<div class="empty-state">${EMPTY_ART(happy)}<p>${text}</p>${btn ? '<a class="btn btn-primary" href="search.html" style="text-transform:none">Browse Products</a>' : ""}</div>`;
}

document.addEventListener("click", e => {
  const w = e.target.closest("[data-watch]");
  if (w) {
    e.preventDefault(); e.stopPropagation();
    if (!Auth.current()) { toast("Log in to add items to your watchlist"); return; }
    const on = Watch.toggle(+w.dataset.watch);
    w.classList.toggle("on", on); w.textContent = on ? "♥" : "♡";
    toast(on ? "Added to watchlist" : "Removed from watchlist");
    if (location.hash === "#watchlist") refreshPage();
  }
  const inf = e.target.closest("[data-info]");
  if (inf) { e.preventDefault(); inf.closest(".ac-card").classList.toggle("info-open"); return; }
  const b = e.target.closest("[data-bid]");
  if (b) { e.preventDefault(); openBidModal(+b.dataset.bid); }
  const sh = e.target.closest("[data-share]");
  if (sh) {
    e.preventDefault();
    const url = new URL("item.html?id=" + sh.dataset.share, location.href).href;
    if (navigator.share) navigator.share({ url }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast("Link copied"));
  }
});

document.addEventListener("submit", e => {
  const f = e.target.closest("[data-raise]"); if (!f) return;
  e.preventDefault();
  const id = +f.dataset.raise, raw = ITEMS.find(i => i.id === id), inp = qs("input", f);
  if (!raw) return;
  const chk = Bids.canBid(); if (!chk.ok) { openBidModal(id); return; }
  const amt = inp.value === "" ? +inp.placeholder : +inp.value;
  try {
    const r = Bids.place(raw, amt);
    toast(r.outbid ? `Another bidder has a higher max. Current price: ${fmt(r.bid)}` : "Bid placed — you're winning!", r.outbid ? "error" : "");
    SHOW_INFO = id; refreshPage(); SHOW_INFO = null;
  } catch (er) { toast(er.message, "error"); }
});

/* ---------------- Icons ---------------- */
const I = {
  gavel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M14 4l6 6M12 6l6 6M9 9l6 6M4 20l7-7M13 3l8 8-3 3-8-8z"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 4h2l2 11h11l2-8H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  ret: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/></svg>',
  dollar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v18M16 7H10a2.5 2.5 0 0 0 0 5h4a2.5 2.5 0 0 1 0 5H7"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 1.7V15M12 19h.01"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  spot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 10h4l10-4v12L7 14H3z"/><path d="M7 14l1 5"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 20s-7.5-4.6-9-9.3C1.9 7.2 4.2 4 7.5 4c2 0 3.5 1.1 4.5 2.6C13 5.1 14.5 4 16.5 4 19.8 4 22.1 7.2 21 10.7 19.5 15.4 12 20 12 20z"/></svg>',
  filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  browse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M14 17.5h7M17.5 14v7"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M4 12h16M4 18h16"/></svg>'
};
const SOCIAL_SVG = {
  facebook: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-1.6 19.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.3v7A10 10 0 0 0 12 2z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24"><path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 8.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4zM17.3 5.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM21.9 7.4c-.1-1.6-.4-3-1.6-4.2-1.2-1.2-2.6-1.5-4.2-1.6C14.5 1.5 9.5 1.5 7.9 1.6c-1.6.1-3 .4-4.2 1.6C2.5 4.4 2.2 5.8 2.1 7.4 2 9 2 14.9 2.1 16.6c.1 1.6.4 3 1.6 4.2 1.2 1.2 2.6 1.5 4.2 1.6 1.6.1 6.6.1 8.2 0 1.6-.1 3-.4 4.2-1.6 1.2-1.2 1.5-2.6 1.6-4.2.1-1.7.1-7.6 0-9.2zM19.8 18.5a3.4 3.4 0 0 1-1.9 1.9c-1.3.5-4.4.4-5.9.4s-4.6.1-5.9-.4a3.4 3.4 0 0 1-1.9-1.9c-.5-1.3-.4-4.4-.4-5.9s-.1-4.6.4-5.9a3.4 3.4 0 0 1 1.9-1.9C7.4 4.3 10.5 4.4 12 4.4s4.6-.1 5.9.4a3.4 3.4 0 0 1 1.9 1.9c.5 1.3.4 4.4.4 5.9s.1 4.6-.4 5.9z"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24"><path d="M20 2H4a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM8 19H5V9h3zM6.5 7.7a1.8 1.8 0 1 1 0-3.5 1.8 1.8 0 0 1 0 3.5zM19 19h-3v-4.9c0-1.2 0-2.7-1.6-2.7s-1.9 1.3-1.9 2.6v5h-3V9h2.9v1.4c.4-.8 1.4-1.6 2.9-1.6 3.1 0 3.7 2 3.7 4.7z"/></svg>',
  youtube: '<svg viewBox="0 0 24 24"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12 31 31 0 0 0 1 16.8a3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.8 15V9l5.8 3z"/></svg>'
};

/* ---------------- Account navigation ---------------- */
const ACCOUNT_NAV = [
  { icon: "gavel", label: "My Auctions", key: "active", subs: [["active", "Active"], ["outbid", "Outbid"], ["watchlist", "Watchlist"], ["winning", "Winning"], ["won", "Won"], ["lost", "Lost"]] },
  { icon: "cart", label: "Pick Ups", key: "pickups" },
  { icon: "cal", label: "Appointments", key: "appointments" },
  { icon: "receipt", label: "Receipts", key: "receipts" },
  { icon: "bag", label: "Purchases", key: "purchases" },
  { icon: "ret", label: "Returns", key: "returns" },
  { icon: "dollar", label: "Fees", key: "fees" },
  { icon: "user", label: "My Account", key: "profile", subs: [["profile", "Profile Details"], ["rewards", "Rewards"], ["password", "Change Password"], ["wallet", "Wallet"], ["communication", "Communication Preferences"]] },
  { icon: "bookmark", label: "Saved Searches", key: "searches" },
  { icon: "help", label: "Contact Us", href: "info.html#contact" }
];
function roleLinks() {
  const r = Auth.role();
  return (r === "admin" ? `<li><a href="admin.html" style="color:var(--brand);font-weight:700">${I.shield}Admin Panel</a></li>` : "") +
    (r === "seller" || r === "admin" ? `<li><a href="seller.html" style="font-weight:600">${I.store}Seller Center</a></li>`
      : `<li><a href="sell.html">${I.store}Become a Seller</a></li>`);
}
function accountNavHTML(activeKey) {
  return `<ul class="acct-nav">${roleLinks()}${ACCOUNT_NAV.map(n => {
    const href = n.href || `account.html#${n.key}`;
    const cnt = n.key === "fees" ? Fees.due().length : n.key === "pickups" ? Orders.list().filter(w => w.status === "awaiting").length : 0;
    const badge = cnt ? `<span class="nbadge">${cnt}</span>` : "";
    let h = `<li><a href="${href}" class="${!n.subs && n.key === activeKey ? "active" : ""}">${I[n.icon]}${n.label}${badge}</a></li>`;
    if (n.subs) h += n.subs.map(([k, l]) => `<li class="sub"><a href="account.html#${k}" class="${k === activeKey ? "active" : ""}">${l}${k === "rewards" ? ' <span class="badge-soon">Coming soon</span>' : ""}</a></li>`).join("");
    return h;
  }).join("")}</ul>
  <button class="btn btn-outline btn-block" data-logout style="margin-top:14px;text-transform:none">Logout</button>`;
}

/* ---------------- Theme ---------------- */
const Theme = {
  pref() { return Store.get("theme", "light"); },
  apply(p = this.pref()) {
    const dark = p === "dark" || (p === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.dataset.palette = this.palette();
  },
  palette() { const p = Store.get("palette", null); return PALETTES.some(x => x.id === p) ? p : SITE.palette; },
  setPalette(id) { if (id === SITE.palette) Store.del("palette"); else Store.set("palette", id); this.apply(); },
  set(p) { Store.set("theme", p); this.apply(p); qsa(".theme-toggle button").forEach(b => b.classList.toggle("active", b.dataset.theme === p)); }
};
Theme.apply();

/* ---------------- Logo (inline so it adapts to dark mode) ---------------- */
const LOGO_SVG = `<svg class="logo-svg" viewBox="0 0 222 56" fill="none" role="img" aria-label="${SITE.name}">
  <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--logo-1)"/><stop offset="1" style="stop-color:var(--logo-2)"/></linearGradient></defs>
  <path d="M6 10a6 6 0 0 1 6-6h22l16 16v22a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6z" fill="url(#lg)"/>
  <circle cx="38" cy="14" r="3.4" style="fill:var(--logo-dot)"/>
  <g transform="rotate(-40 24 28)" fill="#fff"><rect x="14" y="18" width="18" height="8" rx="2"/><rect x="21.5" y="26" width="3" height="16" rx="1.5"/></g>
  <rect x="12" y="40" width="18" height="3.2" rx="1.6" fill="#fff"/>
  <text x="60" y="38" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="800" fill="currentColor" letter-spacing="-0.5">NJ</text>
  <text x="103" y="38" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="400" style="fill:var(--logo-bids)" letter-spacing="-0.5">bids</text>
  <text x="61" y="51" font-family="Segoe UI, Arial, sans-serif" font-size="8.5" fill="#888" letter-spacing="2.2">LOCAL ONLINE AUCTIONS</text>
</svg>`;

/* ---------------- Layout ---------------- */
const App = {
  location() { return Store.get("location", null) || (Auth.current() && Auth.current().location) || LOCATIONS[0].id; },
  setLocation(id) { Store.set("location", id); const u = Auth.current(); if (u) Auth.update({ location: id }); },

  header(opts = {}) {
    const u = Auth.current();
    const loc = locById(this.location());
    const unread = u ? Notify.unread() : 0, fees = u ? Fees.due().length : 0;
    const pick = u ? Orders.list().filter(w => w.status === "awaiting").length : 0;
    if (opts.minimal) {
      return `<header class="site-header"><div class="header-inner"><a class="logo" href="index.html">${LOGO_SVG}</a></div></header>`;
    }
    return `<header class="site-header"><div class="header-inner">
      <a class="logo" href="index.html">${LOGO_SVG}</a>
      <form class="search-bar" action="search.html" role="search">
        <input name="q" type="search" placeholder="Explore all items..." value="${esc(param("q") || "")}" aria-label="Search items">
        <button type="submit">Explore</button>
      </form>
      <div class="header-actions">
        ${u ? `<a class="hdr-link hide-sm" href="search.html?sort=ending">${I.spot}Spotlight</a>` : ""}
        <button class="hdr-link show-sm" id="searchBtn" aria-label="Search"><span class="ico">${I.search}</span></button>
        <div class="loc-wrap hide-sm">
          <button class="hdr-link" id="locBtn" aria-haspopup="true"><span>${I.pin}<span class="caret">▼</span></span><span>${loc.label}</span></button>
          <div class="loc-menu hidden" id="locMenu">${LOCATIONS.map(l => `<button data-loc="${l.id}" class="${l.id === loc.id ? "active" : ""}">${l.label}</button>`).join("")}</div>
        </div>
        ${u ? `<a class="hdr-link" href="account.html#pickups" aria-label="Pick Ups"><span class="ico">${I.cart}${pick ? `<i class="hbadge">${pick}</i>` : ""}</span><span class="hide-sm">Pick Ups</span></a>
              <div class="notif-wrap"><button class="hdr-link" id="notifBtn" aria-label="Notifications"><span class="ico">${I.bell}${unread ? `<i class="hbadge">${unread > 99 ? "+99" : unread}</i>` : ""}</span><span class="hide-sm">Notifications</span></button>
              <div class="notif-panel hidden" id="notifPanel"></div></div>`
            : `<a class="btn btn-outline btn-sm hide-sm" href="login.html" style="font-size:13px">Log In / Sign Up</a>`}
        <button class="hdr-link" id="menuBtn" aria-label="Open menu"><span class="ico">${I.menu}${fees ? `<i class="hbadge">${fees}</i>` : ""}</span><span class="hide-sm">Menu</span></button>
      </div>
    </div></header>`;
  },

  drawer() {
    const u = Auth.current();
    const p = Theme.pref();
    const body = u ? accountNavHTML(location.hash.slice(1))
      : `<ul class="acct-nav">
          <li><a href="search.html">${I.gavel}Browse Auctions</a></li>
          <li><a href="info.html#how">${I.help}How It Works</a></li>
          <li><a href="sell.html">${I.store}Become a Seller</a></li>
          <li><a href="info.html#contact">${I.help}Contact Us</a></li>
        </ul>
        <a class="btn btn-outline btn-block" href="login.html" style="margin-top:12px">Log In / Sign Up</a>`;
    return `<div class="overlay hidden" id="overlay"></div>
    <aside class="drawer" id="drawer" aria-label="Menu">
      <div class="drawer-top">
        <div class="theme-toggle" role="group" aria-label="Theme">
          <button data-theme="system" class="${p === "system" ? "active" : ""}" title="Match my device" aria-label="Match my device">${I.auto}</button>
          <button data-theme="light" class="${p === "light" ? "active" : ""}" title="Light" aria-label="Light">${I.sun}</button>
          <button data-theme="dark" class="${p === "dark" ? "active" : ""}" title="Dark" aria-label="Dark">${I.moon}</button>
        </div>
        <button class="drawer-close" id="drawerClose" aria-label="Close menu">×</button>
      </div>
      <div class="drawer-body">
        <a class="btn btn-primary btn-block drawer-explore" href="search.html">Explore</a>
        <details class="drawer-loc">
          <summary>${I.pin}<span><b>Shopping Location</b><small>${locById(this.location()).label}</small></span><i class="chev"></i></summary>
          <div>${LOCATIONS.map(l => `<button data-loc="${l.id}" class="${l.id === this.location() ? "active" : ""}">${l.label}</button>`).join("")}</div>
        </details>
        ${body}</div>
    </aside>`;
  },

  footer() {
    return `<footer class="site-footer">
      <div class="footer-inner">
        <div><h4>Company</h4><ul>
          <li><a href="info.html#accessibility">Accessibility</a></li>
          <li><a href="info.html#careers">Careers</a></li>
          <li><a href="info.html#locations">Location &amp; Hours</a></li></ul></div>
        <div><h4>Services</h4><ul>
          <li><a href="info.html#estate">Estate Sales</a></li>
          <li><a href="sell.html">Become a Seller</a></li></ul></div>
        <div><h4>Help Center</h4><ul>
          <li><a href="info.html#how">How It Works</a></li>
          <li><a href="info.html#faq">FAQ</a></li>
          <li><a href="#" data-help>Help Desk</a></li>
          <li><a href="info.html#contact">Contact Us</a></li></ul></div>
        <div class="socials">${Object.entries(SITE.social).map(([k, url]) => `<a href="${url}" target="_blank" rel="noopener" aria-label="${k}">${SOCIAL_SVG[k]}</a>`).join("")}</div>
      </div>
      <div class="footer-bottom"><div class="wrap">
        <div class="links"><a href="info.html#terms">Terms of Service</a><span>|</span><a href="info.html#privacy">Privacy Policy</a><span>|</span><a href="info.html#app">Mobile App Policy</a><span>|</span><a href="search.html">Browse Auctions</a></div>
        <div class="copy">© Copyright ${new Date().getFullYear()} <a href="index.html">${SITE.domain}</a></div>
      </div></div>
    </footer>
    <nav class="tabbar" aria-label="Quick links">
      <a href="search.html?sort=ending">${I.spot}<span>Spotlight</span></a>
      <a href="account.html#watchlist">${I.heart}<span>Watchlist</span></a>
      <a href="account.html#outbid">${I.gavel}<span>Outbid</span></a>
      ${qs("#filters") ? `<a href="#" data-open-filters>${I.filter}<span>Filter</span></a>` : `<a href="search.html">${I.browse}<span>Browse</span></a>`}
    </nav>
    <button class="help-btn" data-help>Help</button>
    <button class="to-top" id="toTop" aria-label="Back to top"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 15l7-7 7 7"/></svg></button>`;
  },

  helpPanel() {
    const u = Auth.current();
    const el = document.createElement("div");
    el.className = "help-panel";
    el.innerHTML = `<header><b>How can we help?</b><button aria-label="Close">×</button></header>
      <div class="body">
        <p style="margin-top:0;font-size:13px">Send us a message and our team will reply by email, usually within one business day. You can also check the <a href="info.html#faq">FAQ</a>.</p>
        <form>
          <input type="email" required placeholder="Your email" value="${u ? esc(u.email) : ""}">
          <textarea required placeholder="Describe your question"></textarea>
          <button class="btn btn-primary btn-block">Send message</button>
        </form>
      </div>`;
    el.querySelector("header button").onclick = () => el.remove();
    el.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const tickets = Store.get("tickets", []);
      tickets.push({ email: e.target[0].value, msg: e.target[1].value, time: Date.now() });
      Store.set("tickets", tickets);
      el.remove(); toast("Message sent! We'll be in touch soon.");
    };
    document.body.appendChild(el);
  },

  notifPanel() {
    const n = Notify.list().slice(0, 30);
    return `<div class="np-head"><b>Notifications</b>${n.some(x => !x.read) ? '<a href="#" id="npAll">Mark all as read</a>' : ""}</div>
      ${n.length ? n.map(x => `<a class="np-item ${x.read ? "" : "unread"}" href="${esc(x.link)}" data-nid="${x.id}"><span>${esc(x.text)}</span><small>${new Date(x.time).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</small></a>`).join("")
        : '<div style="padding:24px;text-align:center;color:var(--muted);font-size:14px">No notifications yet.</div>'}`;
  },

  init(opts = {}) {
    Auth.ensureAdmin();
    if (Auth.current()) Orders.settle();
    document.body.insertAdjacentHTML("afterbegin", this.header(opts) + (opts.minimal ? "" : this.drawer()));
    document.body.insertAdjacentHTML("beforeend", this.footer());
    const drawer = qs("#drawer"), overlay = qs("#overlay");
    const openD = () => { drawer.classList.add("open"); overlay.classList.remove("hidden"); };
    const closeD = () => { drawer.classList.remove("open"); overlay.classList.add("hidden"); };
    if (drawer) {
      qs("#menuBtn").onclick = openD; qs("#drawerClose").onclick = closeD; overlay.onclick = closeD;
      drawer.addEventListener("click", e => { if (e.target.closest("a")) closeD(); });
      qsa(".theme-toggle button").forEach(b => b.onclick = () => Theme.set(b.dataset.theme));
      document.addEventListener("keydown", e => { if (e.key === "Escape") closeD(); });
    }
    const sb = qs("#searchBtn");
    if (sb) sb.onclick = () => { const h = qs(".site-header"); h.classList.toggle("search-open"); if (h.classList.contains("search-open")) qs(".search-bar input").focus(); };
    document.addEventListener("click", e => {
      if (e.target.closest("[data-open-filters]")) { e.preventDefault(); const f = qs("#filters"); if (f) f.classList.add("open"); }
    });
    qsa(".drawer-loc [data-loc]").forEach(b => b.onclick = () => {
      this.setLocation(b.dataset.loc);
      const url = new URL(location.href);
      if (url.pathname.endsWith("search.html")) url.searchParams.set("loc", b.dataset.loc);
      location.href = url.toString();
    });
    const locBtn = qs("#locBtn");
    if (locBtn) {
      locBtn.onclick = e => { e.stopPropagation(); qs("#locMenu").classList.toggle("hidden"); };
      document.addEventListener("click", () => qs("#locMenu").classList.add("hidden"));
      qsa("[data-loc]").forEach(b => b.onclick = () => {
        this.setLocation(b.dataset.loc);
        const url = new URL(location.href);
        if (url.pathname.endsWith("search.html")) url.searchParams.set("loc", b.dataset.loc);
        location.href = url.toString();
      });
    }
    document.addEventListener("click", e => {
      if (e.target.closest("[data-help]")) { e.preventDefault(); if (!qs(".help-panel")) this.helpPanel(); }
      if (e.target.closest("[data-logout]")) { Auth.logout(); location.href = "index.html"; }
    });
    const nb = qs("#notifBtn");
    if (nb) {
      const panel = qs("#notifPanel");
      nb.onclick = e => { e.stopPropagation(); panel.innerHTML = this.notifPanel(); panel.classList.toggle("hidden"); };
      panel.onclick = e => {
        e.stopPropagation();
        if (e.target.id === "npAll") { e.preventDefault(); Notify.read(); panel.innerHTML = this.notifPanel(); qsa(".hbadge", nb).forEach(b => b.remove()); return; }
        const it = e.target.closest("[data-nid]"); if (it) Notify.read(it.dataset.nid);
      };
      document.addEventListener("click", () => panel.classList.add("hidden"));
      addEventListener("hashchange", () => panel.classList.add("hidden"));
    }
    const top = qs("#toTop");
    addEventListener("scroll", () => top.classList.toggle("show", scrollY > 400), { passive: true });
    top.onclick = () => scrollTo({ top: 0 });
  },

  requireAuth() {
    if (!Auth.current()) { location.replace("login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search + location.hash)); return false; }
    return true;
  }
};
