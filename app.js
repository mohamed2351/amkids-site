const CART_KEY = "am-cart-v1";
const SESSION_KEY = "am-chat-session";

const state = {
  products: [],
  settings: null,
  cart: loadCart(),
  filter: "all",
  query: "",
  sort: "default",
  chat: [],
  chatOpen: false,
  chatBusy: false
};

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

function loadCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
}

function money(value) {
  const unit = state.settings?.currencyLabel || "ج.م";
  return `${Number(value).toLocaleString("en-US")} ${unit}`;
}

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return res.json();
}

/* ---------------------------------------------------------------- catalog */

function categories() {
  const present = new Set(state.products.map((p) => p.category).filter(Boolean));
  const wanted = Array.isArray(state.settings?.categories) && state.settings.categories.length
    ? state.settings.categories.filter((c) => present.has(c))
    : [...present];
  return ["all", ...wanted];
}

function renderChips() {
  const box = $("#chips");
  box.innerHTML = "";
  categories().forEach((cat) => {
    const btn = el("button", "chip", cat === "all" ? "الكل" : cat);
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(state.filter === cat));
    btn.addEventListener("click", () => {
      state.filter = cat;
      renderChips();
      renderGrid();
    });
    box.appendChild(btn);
  });
}

const hangerSVG = `<svg viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M60 74 L30 94 L90 94 Z"/><path d="M60 74 L60 56"/><path d="M60 56 a11 11 0 1 1 11 -11"/></g></svg>`;

function visibleProducts() {
  const q = state.query.trim().toLowerCase();
  let list = state.products.filter((p) => state.filter === "all" || p.category === state.filter);
  if (q) {
    list = list.filter((p) => `${p.name} ${p.desc || ""} ${p.category || ""}`.toLowerCase().includes(q));
  }
  if (state.sort === "price-asc") list = [...list].sort((a, b) => a.price - b.price);
  if (state.sort === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
  return list;
}

function renderGrid() {
  const grid = $("#grid");
  grid.innerHTML = "";
  const list = visibleProducts();
  const count = $("#resultCount");
  if (count) count.textContent = `${list.length} قطعة`;

  if (!list.length) {
    grid.appendChild(el("p", "muted", "مفيش قطع مطابقة دلوقتي. جرّبي كلمة تانية أو اختاري الكل."));
    return;
  }

  list.forEach((p) => {
    const card = el("article", "card");
    const media = el("div", `card-media tone-${p.tone || "sand"}`);
    if (p.image) {
      const img = document.createElement("img");
      img.src = p.image;
      img.alt = p.name;
      img.loading = "lazy";
      media.appendChild(img);
    } else {
      media.innerHTML = hangerSVG;
    }
    if (p.category) media.appendChild(el("span", "badge", p.category));

    const body = el("div", "card-body");
    body.appendChild(el("span", "code", p.id || ""));
    body.appendChild(el("h3", null, p.name));
    if (p.desc) body.appendChild(el("p", "desc", p.desc));
    const sizes = p.sizes || [];
    if (sizes.length) {
      body.appendChild(el("span", "opts", sizes.length === 1 ? "مقاس واحد" : `${sizes.length} مقاسات`));
    }

    const foot = el("div", "card-foot");
    foot.appendChild(el("span", "price", money(p.price)));
    const add = el("button", "add-btn", "أضف");
    add.type = "button";
    add.addEventListener("click", () => addToCart(p));
    foot.appendChild(add);
    body.appendChild(foot);

    card.append(media, body);
    grid.appendChild(card);
  });
}

/* ---------------------------------------------------------------- cart */

function addToCart(product, size) {
  const chosen = size || product.sizes?.[0] || "";
  const line = state.cart.find((l) => l.id === product.id && l.size === chosen);
  if (line) line.qty += 1;
  else state.cart.push({ id: product.id, size: chosen, qty: 1 });
  saveCart();
  renderCart();
  openCart();
}

function productOf(id) {
  return state.products.find((p) => p.id === id);
}

function totals() {
  const subtotal = state.cart.reduce((sum, l) => {
    const p = productOf(l.id);
    return sum + (p ? p.price * l.qty : 0);
  }, 0);
  const shippingCfg = state.settings?.shipping || { fee: 0, freeOver: Infinity };
  const shipping = state.cart.length && subtotal < shippingCfg.freeOver ? shippingCfg.fee : 0;
  return { subtotal, shipping, total: subtotal + shipping };
}

function renderCart() {
  const count = state.cart.reduce((n, l) => n + l.qty, 0);
  $("#cartCount").textContent = String(count);

  const body = $("#cartBody");
  const foot = $("#cartFoot");
  body.innerHTML = "";
  foot.innerHTML = "";

  if (!state.cart.length) {
    body.appendChild(el("p", "muted", "السلة فاضية. اختار حاجة تعجبك."));
    return;
  }

  state.cart.forEach((line) => {
    const p = productOf(line.id);
    if (!p) return;
    const row = el("div", "line");
    const info = el("div", "line-info");
    info.appendChild(el("strong", null, p.name));
    info.appendChild(el("span", null, `${line.size ? `مقاس ${line.size} · ` : ""}${money(p.price)}`));
    const qty = el("div", "qty");
    const minus = el("button", null, "−");
    minus.type = "button";
    minus.addEventListener("click", () => changeQty(line, -1));
    const plus = el("button", null, "+");
    plus.type = "button";
    plus.addEventListener("click", () => changeQty(line, 1));
    qty.append(minus, el("span", null, String(line.qty)), plus);
    row.append(info, qty);
    body.appendChild(row);
  });

  const { subtotal, shipping, total } = totals();
  const sum1 = el("div", "row");
  sum1.append(el("span", null, "المجموع"), el("span", null, money(subtotal)));
  const sum2 = el("div", "row");
  sum2.append(el("span", null, "الشحن"), el("span", null, shipping ? money(shipping) : "مجاني"));
  const sum3 = el("div", "row total");
  sum3.append(el("span", null, "الإجمالي"), el("span", null, money(total)));
  const go = el("button", "btn btn-primary", "إتمام الأوردر");
  go.type = "button";
  go.addEventListener("click", renderCheckout);
  foot.append(sum1, sum2, sum3, go);
}

function changeQty(line, delta) {
  line.qty += delta;
  if (line.qty <= 0) state.cart = state.cart.filter((l) => l !== line);
  saveCart();
  renderCart();
}

/* ---------------------------------------------------------------- checkout */

function renderCheckout() {
  const body = $("#cartBody");
  const foot = $("#cartFoot");
  body.innerHTML = "";
  foot.innerHTML = "";

  const form = el("form", "checkout");
  form.innerHTML = `
    <p class="note">الأوردر بيتأكد على واتساب قبل الشحن. الدفع عند الاستلام.</p>
    <div class="field"><label for="c-name">الاسم</label><input id="c-name" name="name" required autocomplete="name"></div>
    <div class="field"><label for="c-phone">رقم الموبايل</label><input id="c-phone" name="phone" required inputmode="tel" autocomplete="tel" placeholder="01xxxxxxxxx"></div>
    <div class="field"><label for="c-city">المحافظة</label><input id="c-city" name="city" autocomplete="address-level1"></div>
    <div class="field"><label for="c-address">العنوان بالتفصيل</label><textarea id="c-address" name="address" required placeholder="الشارع، رقم العمارة، الدور، علامة مميزة"></textarea></div>
    <div class="field"><label for="c-notes">ملاحظات (اختياري)</label><textarea id="c-notes" name="notes"></textarea></div>
    <p class="note" id="checkoutError" hidden></p>
  `;
  const submit = el("button", "btn btn-primary", "أكد الأوردر");
  submit.type = "submit";
  form.appendChild(submit);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    submit.disabled = true;
    submit.textContent = "بيتبعت…";
    try {
      const cust = Object.fromEntries(data.entries());
      const settings = state.settings || {};
      const subtotal = state.cart.reduce((sum, i) => sum + i.price * i.qty, 0);
      const shipping = subtotal >= (settings.shipping?.freeOver ?? 0) ? 0 : (settings.shipping?.fee ?? 0);
      const lines = state.cart.map((i) => `- ${i.name}${i.size ? ` (مقاس ${i.size})` : ""} x${i.qty} = ${i.price * i.qty}`).join("\n");
      const text = `أوردر جديد من موقع A&M\n\n${lines}\n\nالشحن: ${shipping ? shipping + " ج.م" : "مجاني"}\nالإجمالي: ${subtotal + shipping} ج.م\n\nالاسم: ${cust.name || ""}\nالموبايل: ${cust.phone || ""}\nالمحافظة: ${cust.city || ""}\nالعنوان: ${cust.address || ""}\nملاحظات: ${cust.notes || "-"}`;
      window.location.href = `https://wa.me/${settings.whatsapp || ""}?text=${encodeURIComponent(text)}`;
      const order = { id: "واتساب", total: subtotal + shipping };
      state.cart = [];
      saveCart();
      renderCart();
      showSuccess(order);
    } catch (error) {
      const box = $("#checkoutError");
      box.hidden = false;
      box.textContent = "حصلت مشكلة في إرسال الأوردر. جرّب تاني، أو ابعتلنا الأوردر على واتساب.";
      submit.disabled = false;
      submit.textContent = "أكد الأوردر";
    }
  });

  body.appendChild(form);
}

function showSuccess(order) {
  const body = $("#cartBody");
  const foot = $("#cartFoot");
  body.innerHTML = "";
  foot.innerHTML = "";
  const box = el("div", "ok-box");
  box.append(
    el("strong", null, `تم استلام أوردرك ✅ رقم ${order.id}`),
    el("p", "note", `الإجمالي ${money(order.total)}. هنتواصل معاك على واتساب لتأكيد العنوان.`)
  );
  const wa = el("a", "btn btn-ghost", "افتح واتساب");
  wa.href = waLink(`مرحبًا، أوردر رقم ${order.id}`);
  wa.target = "_blank";
  wa.rel = "noopener";
  box.appendChild(wa);
  body.appendChild(box);
}

function waLink(text = "") {
  const number = state.settings?.whatsapp || "";
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/* ---------------------------------------------------------------- drawer */

function openCart() {
  $("#cartDrawer").classList.add("open");
  $("#cartDrawer").setAttribute("aria-hidden", "false");
  $("#scrim").hidden = false;
}

function closeCart() {
  $("#cartDrawer").classList.remove("open");
  $("#cartDrawer").setAttribute("aria-hidden", "true");
  $("#scrim").hidden = true;
  renderCart();
}

/* ---------------------------------------------------------------- chat */

function sessionId() {
  let id = sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())) ;
    sessionStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

function chatBubble(text, who) {
  const node = el("div", `msg ${who}`);
  node.textContent = text;
  $("#chatLog").appendChild(node);
  $("#chatLog").scrollTop = $("#chatLog").scrollHeight;
  return node;
}

function chatHandoff() {
  const node = el("div", "msg bot");
  node.append(el("span", null, state.settings?.chat?.handoffNote || "كلّمنا على واتساب."), document.createElement("br"));
  const link = el("a", null, "واتساب A&M");
  link.href = waLink("مرحبًا، محتاج مساعدة في المتجر");
  link.target = "_blank";
  link.rel = "noopener";
  node.appendChild(link);
  $("#chatLog").appendChild(node);
  $("#chatLog").scrollTop = $("#chatLog").scrollHeight;
}

function openChat() {
  window.open(waLink(), "_blank", "noopener");
  return;
  state.chatOpen = true;
  $("#chatPanel").classList.add("open");
  $("#chatPanel").setAttribute("aria-hidden", "false");
  if (!state.chat.length) {
    chatBubble(state.settings?.chat?.intro || "أهلاً بيك 👋", "bot");
  }
  $("#chatInput").focus();
}

function closeChat() {
  state.chatOpen = false;
  $("#chatPanel").classList.remove("open");
  $("#chatPanel").setAttribute("aria-hidden", "true");
}

async function sendChat(text) {
  const clean = text.trim();
  if (!clean || state.chatBusy) return;
  state.chatBusy = true;
  state.chat.push({ role: "user", content: clean });
  chatBubble(clean, "user");
  $("#chatInput").value = "";
  const thinking = chatBubble("…", "bot");

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: state.chat, sessionId: sessionId() })
    });
    const payload = await res.json();
    thinking.remove();
    const reply = payload.reply || "معلش، مش قادر أرد دلوقتي.";
    state.chat.push({ role: "assistant", content: reply });
    chatBubble(reply, "bot");
    if (payload.handoff) chatHandoff();
  } catch {
    thinking.remove();
    chatBubble("النت قطع معايا. جرّب تاني أو كلّمنا على واتساب.", "bot");
    chatHandoff();
  } finally {
    state.chatBusy = false;
  }
}

function renderQuick() {
  const box = $("#chatQuick");
  box.innerHTML = "";
  ["إيه المقاسات المتاحة؟", "التوصيل بكام؟", "عايز أرجّع حاجة"].forEach((q) => {
    const btn = el("button", null, q);
    btn.type = "button";
    btn.addEventListener("click", () => sendChat(q));
    box.appendChild(btn);
  });
}

/* ---------------------------------------------------------------- boot */

async function boot() {
  $("#year").textContent = String(new Date().getFullYear());
  renderQuick();

  state.settings = window.AM_SETTINGS || null;
  state.products = window.AM_PRODUCTS || [];

  $("#waFooter").href = waLink();
  renderChips();
  renderGrid();
  renderCart();

  const search = $("#searchInput");
  if (search) search.addEventListener("input", () => { state.query = search.value; renderGrid(); });
  const sort = $("#sortSelect");
  if (sort) sort.addEventListener("change", () => { state.sort = sort.value; renderGrid(); });

  $("#cartBtn").addEventListener("click", openCart);
  $("#closeCart").addEventListener("click", closeCart);
  $("#scrim").addEventListener("click", closeCart);
  $("#chatFab").addEventListener("click", () => (state.chatOpen ? closeChat() : openChat()));
  $("#closeChat").addEventListener("click", closeChat);
  $("#chatForm").addEventListener("submit", (event) => {
    event.preventDefault();
    sendChat($("#chatInput").value);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeChat();
      closeCart();
    }
  });
}

boot();
