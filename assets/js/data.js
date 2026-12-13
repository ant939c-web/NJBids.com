/* NJBids — site configuration and catalog data.
 * Edit SITE and LOCATIONS to match your business. Items are generated
 * locally as demo inventory; replace generateItems() with an API call
 * when you connect a real backend. */

const SITE = {
  name: "NJBids",
  domain: "njbids.com",
  email: "support@njbids.com",
  phone: "(856) 555-0100",
  adminEmail: "admin@njbids.com",          // owner login
  adminDefaultPassword: "NJBids-Admin2026", // change after first login!
  buyerPremium: 0.15,     // 15% buyer premium
  salesTax: 0.06625,      // NJ sales tax
  lotFee: 1.00,           // per-item handling fee
  relistingFeeRate: 0.05, // fee charged when a buyer cancels a won item (5% of the bid)
  relistingFeeMin: 0.05,
  pickupDays: 7,          // days to pick up won items
  returnDays: 7,          // days to return an item after pickup
  social: {
    facebook: "https://facebook.com/",
    instagram: "https://instagram.com/",
    linkedin: "https://linkedin.com/",
    youtube: "https://youtube.com/"
  }
};

// Replace with your real warehouse(s). lat/lng are used for the map.
const LOCATIONS = [
  { id: "cherry-hill", city: "Cherry Hill", state: "NJ", label: "Cherry Hill, NJ", address: "100 Warehouse Way", zip: "08002", lat: 39.9348, lng: -75.0307, hours: "Mon–Sat 9am–6pm" },
  { id: "trenton",     city: "Trenton",     state: "NJ", label: "Trenton, NJ",     address: "200 Commerce Blvd", zip: "08608", lat: 40.2206, lng: -74.7597, hours: "Mon–Sat 9am–6pm" },
  { id: "edison",      city: "Edison",      state: "NJ", label: "Edison, NJ",      address: "300 Industrial Ave", zip: "08817", lat: 40.5187, lng: -74.4121, hours: "Mon–Sat 9am–6pm" },
  { id: "newark",      city: "Newark",      state: "NJ", label: "Newark, NJ",      address: "400 Port St", zip: "07114", lat: 40.7357, lng: -74.1724, hours: "Mon–Sat 9am–6pm" },
  { id: "philadelphia",city: "Philadelphia",state: "PA", label: "Philadelphia, PA", address: "500 Delaware Ave", zip: "19123", lat: 39.9526, lng: -75.1652, hours: "Mon–Sat 9am–6pm" }
];

const CATEGORIES = [
  { id: "home",        name: "Home & Household Essentials", icon: "🏠", bg: "#e7eef7" },
  { id: "furniture",   name: "Furniture & Appliances",      icon: "🛋️", bg: "#efe7dd" },
  { id: "improvement", name: "Home Improvement",            icon: "🛠️", bg: "#e5eef3" },
  { id: "food",        name: "Food, Supplements & Pantry",  icon: "🥫", bg: "#f6ead9" },
  { id: "patio",       name: "Patio & Garden",              icon: "🌿", bg: "#e3f1e1" },
  { id: "office",      name: "Office & School Supplies",    icon: "📎", bg: "#e2f2f5" },
  { id: "smarthome",   name: "Smart Home",                  icon: "💡", bg: "#f1eee3" },
  { id: "electronics", name: "Electronics",                 icon: "📺", bg: "#e4e7ee" },
  { id: "books",       name: "Books, Music & Media",        icon: "📚", bg: "#efe4e9" },
  { id: "bulk",        name: "Bulk and Mixed Items",        icon: "📦", bg: "#f3e8d4" },
  { id: "beauty",      name: "Beauty & Personal Care",      icon: "💄", bg: "#f6e5ea" },
  { id: "clothing",    name: "Clothing, Shoes & Accessories", icon: "👟", bg: "#e6e9f0" },
  { id: "baby",        name: "Baby",                        icon: "🍼", bg: "#eaf3e4" },
  { id: "pets",        name: "Pet Supplies",                icon: "🐾", bg: "#f4ece2" },
  { id: "outdoors",    name: "Outdoors & Sports",           icon: "⛺", bg: "#efeedd" },
  { id: "automotive",  name: "Automotive",                  icon: "🚗", bg: "#e3e6ea" },
  { id: "toys",        name: "Toys & Games",                icon: "🧸", bg: "#f6e9de" }
];

const PRODUCT_TEMPLATES = {
  home:        [["Stainless Steel Cookware Set 10-Piece", 189, "🍳"], ["Cordless Stick Vacuum Cleaner", 249, "🧹"], ["Air Fryer 6 Qt Digital", 129, "🍟"], ["Queen Size Bamboo Sheet Set", 89, "🛏️"], ["Programmable Coffee Maker 12-Cup", 79, "☕"], ["Robot Vacuum with Self-Empty Base", 399, "🤖"]],
  furniture:   [["Mid-Century Accent Chair", 279, "🪑"], ["Mini Fridge 3.2 Cu Ft", 219, "🧊"], ["L-Shaped Gaming Desk", 199, "🖥️"], ["Countertop Microwave 1.1 Cu Ft", 139, "♨️"], ["3-Seat Fabric Sofa", 799, "🛋️"], ["Upright Freezer 7 Cu Ft", 449, "❄️"]],
  improvement: [["20V Cordless Drill Driver Kit", 159, "🔧"], ["LED Vanity Light Fixture", 119, "💡"], ["Pressure Washer 2000 PSI", 229, "💦"], ["Smart Thermostat", 199, "🌡️"], ["Mechanic Tool Set 200-Piece", 179, "🧰"], ["Laminate Flooring (1 Box)", 69, "🪵"]],
  food:        [["Protein Powder 5 lb Chocolate", 64, "🥤"], ["Organic Coffee Beans 2 lb", 32, "☕"], ["Multivitamin Gummies 2-Pack", 28, "💊"], ["Snack Variety Box 40 Count", 36, "🍫"], ["Extra Virgin Olive Oil 3L", 45, "🫒"]],
  patio:       [["Outdoor Patio Conversation Set", 599, "🪴"], ["Propane Gas Grill 3-Burner", 349, "🔥"], ["Solar Pathway Lights 12-Pack", 49, "🔆"], ["Raised Garden Bed Kit", 89, "🌱"], ["Patio Umbrella 9 ft", 99, "⛱️"]],
  office:      [["Ergonomic Mesh Office Chair", 259, "🪑"], ["Wireless Laser Printer", 189, "🖨️"], ["Paper Shredder Cross-Cut", 99, "📄"], ["Standing Desk Converter", 179, "🗄️"], ["Label Maker with Tapes", 49, "🏷️"]],
  smarthome:   [["Video Doorbell 1080p", 159, "🔔"], ["Smart Speaker with Display", 129, "🔊"], ["Wi-Fi Security Camera 2-Pack", 119, "📷"], ["Smart Plug 4-Pack", 39, "🔌"], ["Smart Lock Keyless Entry", 229, "🔐"]],
  electronics: [["65\" 4K UHD Smart TV", 799, "📺"], ["Noise Cancelling Headphones", 349, "🎧"], ["27\" Gaming Monitor 165Hz", 299, "🖥️"], ["Bluetooth Soundbar with Subwoofer", 279, "🔊"], ["Tablet 10.9\" 64GB", 449, "📱"], ["Laptop 15.6\" 16GB RAM", 899, "💻"], ["Wireless Earbuds", 179, "🎵"], ["Game Console Controller", 69, "🎮"]],
  books:       [["Vinyl Record Player Turntable", 129, "💿"], ["Hardcover Book Bundle (10)", 120, "📚"], ["Blu-ray Movie Collection", 85, "📀"], ["Kids Picture Book Set", 59, "📖"]],
  bulk:        [["Mystery Pallet — Household Returns", 1200, "📦"], ["Mixed Lot — Electronics Accessories", 350, "🗃️"], ["Bulk Lot — Kitchen Gadgets (25)", 420, "🥄"], ["Mixed Box — Toys & Games", 300, "🎁"]],
  beauty:      [["Hair Dryer with Diffuser", 129, "💨"], ["Electric Toothbrush 2-Pack", 99, "🪥"], ["Skincare Gift Set", 75, "🧴"], ["Hair Straightener Ceramic", 89, "💇"]],
  clothing:    [["Men's Running Shoes", 120, "👟"], ["Women's Puffer Jacket", 149, "🧥"], ["Leather Crossbody Bag", 98, "👜"], ["Smartwatch Fitness Tracker", 199, "⌚"], ["Sunglasses Polarized", 65, "🕶️"]],
  baby:        [["Convertible Car Seat", 249, "🚼"], ["Baby Monitor with Camera", 159, "👶"], ["Lightweight Stroller", 199, "🛒"], ["Portable Play Yard", 99, "🧸"]],
  pets:        [["Automatic Pet Feeder", 89, "🐶"], ["Cat Tree Tower 60\"", 79, "🐱"], ["Orthopedic Dog Bed XL", 99, "🛏️"], ["Pet Hair Grooming Kit", 49, "✂️"]],
  outdoors:    [["4-Person Camping Tent", 159, "⛺"], ["Adjustable Dumbbell Set", 349, "🏋️"], ["Electric Scooter", 499, "🛴"], ["Kayak Paddle & Life Vest Set", 129, "🛶"], ["Golf Club Set", 399, "⛳"]],
  automotive:  [["Portable Jump Starter", 119, "🔋"], ["Dash Cam Front & Rear", 139, "🎥"], ["Car Vacuum Cordless", 59, "🚗"], ["Tire Inflator Portable", 69, "🛞"]],
  toys:        [["Building Bricks Set 1500 pcs", 149, "🧱"], ["Ride-On Electric Car Kids", 299, "🏎️"], ["Dollhouse Wooden 3-Story", 189, "🏡"], ["Remote Control Drone", 129, "🚁"], ["Board Game Family Pack", 45, "🎲"]]
};

const BRANDS = ["Acme", "Northline", "Vertex", "Kitchenly", "HomeEase", "BrightCo", "Everpeak", "Coastal", "Urbanly", "Summit"];
const CONDITIONS = ["New", "Like New", "Open Box", "Used", "Damaged"];

// Deterministic PRNG so the catalog is stable between page loads.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateItems(count = 1200) {
  const rand = mulberry32(20261213);
  const items = [];
  const catIds = Object.keys(PRODUCT_TEMPLATES);
  // Auctions close in waves every evening; anchor to today's date so items are always live.
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  for (let i = 0; i < count; i++) {
    const cat = catIds[Math.floor(rand() * catIds.length)];
    const tpls = PRODUCT_TEMPLATES[cat];
    const [title, retail, icon] = tpls[Math.floor(rand() * tpls.length)];
    const brand = BRANDS[Math.floor(rand() * BRANDS.length)];
    const condition = CONDITIONS[Math.min(4, Math.floor(rand() * rand() * 6))];
    const location = LOCATIONS[Math.floor(rand() * LOCATIONS.length)].id;
    const retailPrice = Math.round(retail * (0.85 + rand() * 0.4));
    const bids = Math.floor(rand() * rand() * 30);
    const current = bids === 0 ? 1 : Math.max(1, Math.round(retailPrice * (0.05 + rand() * 0.35)));
    // End between 1h and 3 days from the start of today, on minute marks.
    const endOffsetMin = 60 + Math.floor(rand() * 60 * 24 * 3);
    let endsAt = dayStart.getTime() + endOffsetMin * 60000;
    while (endsAt < Date.now() + 5 * 60000) endsAt += 24 * 3600000; // always in future
    items.push({
      id: 100000 + i,
      title: `${brand} ${title}`,
      brand,
      category: cat,
      icon,
      retail: retailPrice,
      bid: current,
      bids,
      condition,
      location,
      rating: (3 + rand() * 2).toFixed(1),
      endsAt,
      description: `${brand} ${title.toLowerCase()} in ${condition.toLowerCase()} condition. Item has been inspected by our team. ` +
        `Photos show the actual item. Retail price is the estimated price at major retailers. Accessories may vary.`
    });
  }
  return items;
}

const ITEMS = generateItems();

/* ---- Seller listings ----
 * Products uploaded by approved sellers are stored under "njb_listings".
 * Only listings the admin has APPROVED are added to the public catalog. */
// Site colors. Options: "morado", "azul", "turquesa", "dorado", "vino".
SITE.palette = "morado";
const PALETTES = [
  { id: "morado", name: "Morado y dorado", colors: ["#4c1d95", "#7c3aed", "#f5b301"] },
  { id: "azul", name: "Azul marino y naranja", colors: ["#0b2447", "#14396b", "#f07c1c"] },
  { id: "turquesa", name: "Turquesa y coral", colors: ["#083d41", "#14a3a8", "#ff7a59"] },
  { id: "dorado", name: "Negro y dorado", colors: ["#151515", "#2b2b2b", "#e7b93f"] },
  { id: "vino", name: "Café y verde agua", colors: ["#2b1716", "#6b3f3c", "#2fae9c"] }
];
SITE.sellerCommission = 0.10; // 10% commission charged to sellers on each sale

function approvedListings() {
  let list = [];
  try { list = JSON.parse(localStorage.getItem("njb_listings") || "[]"); } catch {}
  return list.filter(l => l.status === "approved").map(l => ({
    id: l.id, title: l.title, brand: l.brand || "", category: l.category,
    icon: (CATEGORIES.find(c => c.id === l.category) || {}).icon || "📦",
    photos: l.photos, retail: +l.retail, bid: +l.startBid, bids: 0, condition: l.condition,
    location: l.location, rating: "5.0", endsAt: l.endsAt, description: l.description,
    seller: l.sellerName, sellerEmail: l.seller, code: l.code
  }));
}
ITEMS.unshift(...approvedListings());
