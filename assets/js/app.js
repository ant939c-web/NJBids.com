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

/* ---------------- Bids / watchlist ---------------- */
const Bids = {
  // per-item overrides: { [id]: { bid, bids, history:[{who,amount,time}], leader, max } }
  all() { return Store.get("bids", {}); },
  state(item) {
    const o = this.all()[item.id];
    return o ? { ...item, bid: o.bid, bids: o.bids, leader: o.leader, max: o.max, history: o.history, endsAt: o.endsAt || item.endsAt } : { ...item, history: [] };
  },
  minNext(cur) { return cur < 10 ? cur + 1 : cur < 100 ? cur + 2 : cur < 500 ? cur + 5 : cur + 10; },
  place(item, amount) {
    const u = Auth.current(); if (!u) throw new Error("login");
    const s = this.state(item);
    if (Date.now() > s.endsAt) throw new Error("This auction has ended.");
    const min = s.bids === 0 ? s.bid : this.minNext(s.bid);
    if (!(amount >= min)) throw new Error(`Minimum bid is ${fmt(min)}.`);
    const all = this.all();
    const rec = all[item.id] || { bid: item.bid, bids: item.bids, history: [], endsAt: item.endsAt };
    const now = Date.now();
    // Simulate a competing proxy bidder on some items.
    const rival = Math.round(item.retail * (0.25 + ((item.id * 7919) % 40) / 100));
    if (rival > amount && rec.leader !== u.email) {
      rec.bid = Math.min(rival, this.minNext(amount));
      rec.bids += 2; rec.leader = "other";
      rec.history.unshift({ who: "you", amount, time: now }, { who: "Bidder " + (item.id % 97), amount: rec.bid, time: now + 1 });
      all[item.id] = rec; Store.set("bids", all);
      return { outbid: true, bid: rec.bid };
    }
    rec.bid = rec.bids === 0 ? amount : Math.max(min, Math.min(amount, rival > s.bid ? this.minNext(rival) : min));
    rec.bids += 1; rec.leader = u.email; rec.max = amount;
    rec.history.unshift({ who: "you", amount: rec.bid, time: now });
    all[item.id] = rec; Store.set("bids", all);
    const mine = Store.get("mybids", []); if (!mine.includes(item.id)) { mine.push(item.id); Store.set("mybids", mine); }
    return { outbid: false, bid: rec.bid };
  },
  mine() { return Store.get("mybids", []).map(id => ITEMS.find(i => i.id === id)).filter(Boolean).map(i => this.state(i)); }
};

const Watch = {
  list() { return Store.get("watch", []); },
  has(id) { return this.list().includes(id); },
  toggle(id) {
    const l = this.list(); const i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1); else l.push(id);
    Store.set("watch", l); return i < 0;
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

function itemCard(raw) {
  const it = Bids.state(raw);
  const cat = catById(it.category);
  const loc = locById(it.location);
  const on = Watch.has(it.id);
  return `<article class="item-card">
    <a class="img" href="item.html?id=${it.id}" style="background:${cat.bg}">${itemImg(it)}
      <button class="watch-btn ${on ? "on" : ""}" data-watch="${it.id}" aria-label="Add to watchlist">${on ? "♥" : "♡"}</button>
    </a>
    <div class="body">
      <a class="title" href="item.html?id=${it.id}">${esc(it.title)}</a>
      <div class="price-row">
        <div>Retail Price<b>${fmt(it.retail)}</b></div>
        <div class="bid">Current Bid<b>${fmt(it.bid)}</b></div>
      </div>
      <div class="meta-row"><span>${it.bids} bid${it.bids === 1 ? "" : "s"}</span><span class="timer" data-ends="${it.endsAt}">${timeLeft(it.endsAt)}</span></div>
      <div class="meta-row"><span class="cond ${condClass(it.condition)}">${it.condition}</span><span>${loc.label}</span></div>
      <div class="stars" title="${it.rating} condition rating">${"★".repeat(Math.round(it.rating))}${"☆".repeat(5 - Math.round(it.rating))}</div>
      <a class="btn btn-primary btn-block btn-sm" href="item.html?id=${it.id}">Place Bid</a>
    </div>
  </article>`;
}

document.addEventListener("click", e => {
  const w = e.target.closest("[data-watch]");
  if (w) {
    e.preventDefault(); e.stopPropagation();
    if (!Auth.current()) { toast("Log in to add items to your watchlist"); return; }
    const on = Watch.toggle(+w.dataset.watch);
    w.classList.toggle("on", on); w.textContent = on ? "♥" : "♡";
    toast(on ? "Added to watchlist" : "Removed from watchlist");
  }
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
  return (r === "admin" ? `<li><a href="admin.html" style="color:var(--red-dark);font-weight:700">${I.shield}Admin Panel</a></li>` : "") +
    (r === "seller" || r === "admin" ? `<li><a href="seller.html" style="font-weight:600">${I.store}Seller Center</a></li>`
      : `<li><a href="sell.html">${I.store}Become a Seller</a></li>`);
}
function accountNavHTML(activeKey) {
  return `<ul class="acct-nav">${roleLinks()}${ACCOUNT_NAV.map(n => {
    const href = n.href || `account.html#${n.key}`;
    let h = `<li><a href="${href}" class="${!n.subs && n.key === activeKey ? "active" : ""}">${I[n.icon]}${n.label}</a></li>`;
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
  },
  set(p) { Store.set("theme", p); this.apply(p); qsa(".theme-toggle button").forEach(b => b.classList.toggle("active", b.dataset.theme === p)); }
};
Theme.apply();

/* ---------------- Logo (inline so it adapts to dark mode) ---------------- */
const LOGO_SVG = `<svg class="logo-svg" viewBox="0 0 222 56" fill="none" role="img" aria-label="${SITE.name}">
  <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0263f"/><stop offset="1" stop-color="#8b0a10"/></linearGradient></defs>
  <path d="M6 10a6 6 0 0 1 6-6h22l16 16v22a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6z" fill="url(#lg)"/>
  <circle cx="38" cy="14" r="3" fill="#fff"/>
  <g transform="rotate(-40 24 28)" fill="#fff"><rect x="14" y="18" width="18" height="8" rx="2"/><rect x="21.5" y="26" width="3" height="16" rx="1.5"/></g>
  <rect x="12" y="40" width="18" height="3.2" rx="1.6" fill="#fff"/>
  <text x="60" y="38" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="800" fill="currentColor" letter-spacing="-0.5">NJ</text>
  <text x="103" y="38" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="400" fill="#c8102e" letter-spacing="-0.5">bids</text>
  <text x="61" y="51" font-family="Segoe UI, Arial, sans-serif" font-size="8.5" fill="#888" letter-spacing="2.2">LOCAL ONLINE AUCTIONS</text>
</svg>`;

/* ---------------- Layout ---------------- */
const App = {
  location() { return Store.get("location", null) || (Auth.current() && Auth.current().location) || LOCATIONS[0].id; },
  setLocation(id) { Store.set("location", id); const u = Auth.current(); if (u) Auth.update({ location: id }); },

  header(opts = {}) {
    const u = Auth.current();
    const loc = locById(this.location());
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
        <div class="loc-wrap">
          <button class="hdr-link" id="locBtn" aria-haspopup="true"><span>${I.pin}<span class="caret">▼</span></span><span>${loc.label}</span></button>
          <div class="loc-menu hidden" id="locMenu">${LOCATIONS.map(l => `<button data-loc="${l.id}" class="${l.id === loc.id ? "active" : ""}">${l.label}</button>`).join("")}</div>
        </div>
        ${u ? `<a class="hdr-link hide-sm" href="account.html#pickups">${I.cart}Pick Ups</a>`
            : `<a class="btn btn-outline btn-sm hide-sm" href="login.html" style="font-size:13px">Log In / Sign Up</a>`}
        <button class="hdr-link" id="menuBtn" aria-label="Open menu">${I.menu}<span>${u ? esc(u.firstName) : "Menu"}</span></button>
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
          <button data-theme="light" class="${p === "light" ? "active" : ""}" title="Light">☀</button>
          <button data-theme="system" class="${p === "system" ? "active" : ""}" title="System">⚙</button>
          <button data-theme="dark" class="${p === "dark" ? "active" : ""}" title="Dark">☾</button>
        </div>
        <button class="drawer-close" id="drawerClose" aria-label="Close menu">×</button>
      </div>
      <div class="drawer-body">${body}</div>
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
    <button class="help-btn" data-help>Help</button>
    <button class="to-top" id="toTop" aria-label="Back to top">▲</button>`;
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

  init(opts = {}) {
    Auth.ensureAdmin();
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
    const top = qs("#toTop");
    addEventListener("scroll", () => top.classList.toggle("show", scrollY > 400), { passive: true });
    top.onclick = () => scrollTo({ top: 0 });
  },

  requireAuth() {
    if (!Auth.current()) { location.replace("login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search + location.hash)); return false; }
    return true;
  }
};
