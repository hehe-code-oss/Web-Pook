"use strict";

// Giá minh họa (VNĐ). Cập nhật giá và điền ingredients theo nhãn sản phẩm trước khi nhận đơn thật.
const products = [
  {id:"vai", name:"Vải thiều", note:"Thơm ngọt, mọng nước", image:15, color:"#f8c9cf", group:"sweet", price:39000},
  {id:"gung", name:"Gừng sẻ", note:"Cay ấm, thơm nồng", image:14, color:"#f3d787", group:"spicy", price:39000},
  {id:"viet-quat", name:"Việt quất", note:"Chua dịu, ngọt nhẹ", image:13, color:"#cdb8d2", group:"sweet", price:45000},
  {id:"tao-meo", name:"Táo mèo", note:"Chua thanh, hơi chát", image:12, color:"#cdd8a9", group:"sweet", price:39000},
  {id:"tao-chanh-day", name:"Táo chanh dây", note:"Chua ngọt, thơm hương chanh dây", image:11, color:"#f8e7a6", group:"sweet", price:45000},
  {id:"dau-tay", name:"Dâu tây", note:"Ngọt dịu, thơm mùi dâu chín", image:10, color:"#f3a9b7", group:"sweet", price:45000},
  {id:"hoa-cuc", name:"Hoa cúc", note:"Thơm nhẹ hương cúc, vị thanh dịu", image:8, color:"#d9ebf5", group:"sweet", price:42000},
  {id:"chanh-day", name:"Chanh dây", note:"Chua tươi, thơm lừng", image:9, color:"#f7d4b9", group:"sweet", price:42000}
];
const shippingFee = 50000;
const promo = {code:"POOK15", amount:15000};
const catalog = new Map(products.map(product => [product.id, product]));
const money = value => new Intl.NumberFormat("vi-VN", {style:"currency", currency:"VND"}).format(value);
const teaName = product => `Kombucha ${product.name.toLocaleLowerCase("vi")}`;
const photo = product => `./image/ly-${product.image}.png`;
const limit = n => Math.min(99, Math.max(1, Number(n) || 1));
const storageKey = "pook.cart.v1";
const localFile = location.protocol === "file:";
const page = document.body.dataset.page;
const overlay = document.getElementById("overlay");
const dialogBody = document.getElementById("dialog-body");
let modal = "";
let toastTimer;
function decodeCart(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Number.isSafeInteger(parsed.updated) || parsed.updated < 0) return null;
    const items = {};
    for (const [id, qty] of Object.entries(parsed.items || {})) {
      if (catalog.has(id) && Number.isInteger(qty) && qty > 0) items[id] = limit(qty);
    }
    return {items, code:parsed.code === promo.code && Object.keys(items).length ? promo.code : "", updated:parsed.updated};
  } catch { return null; }
}
function readStored() {
  try { return decodeCart(localStorage.getItem(storageKey)); } catch { return null; }
}
function writeStored() {
  try { localStorage.setItem(storageKey, JSON.stringify(cart)); } catch { /* Dữ liệu vẫn đi theo liên kết nội bộ khi mở tệp trực tiếp. */ }
}
const incomingUrl = new URL(location.href);
const carriedCart = localFile ? decodeCart(incomingUrl.searchParams.get("panier")) : null;
let cart = readStored() || {items:{}, code:"", updated:0};
if (carriedCart && carriedCart.updated >= cart.updated) {
  cart = carriedCart;
  writeStored();
}
function syncLinks() {
  // Khi mở bằng file://, một số trình duyệt tách bộ nhớ theo từng tệp HTML.
  // Chỉ chuyển số lượng và mã giảm giá giữa các trang cùng thư mục.
  if (!localFile || !cart.updated) return;
  const root = new URL("./", location.href).href;
  document.querySelectorAll('a[href]').forEach(link => {
    if (link.getAttribute("href").startsWith("#")) return;
    const url = new URL(link.href);
    if (url.protocol !== "file:" || new URL("./", url).href !== root || !url.pathname.endsWith(".html")) return;
    url.searchParams.set("panier", JSON.stringify(cart));
    link.href = url.href;
  });
}
function persist() {
  if (!Object.keys(cart.items).length) cart.code = "";
  cart.updated = Math.max(Date.now(), cart.updated + 1);
  writeStored();
  refresh();
}
function latestCart() {
  const saved = readStored();
  if (saved && saved.updated > cart.updated) cart = saved;
}
function changeItem(id, delta) {
  if (!catalog.has(id)) return;
  latestCart();
  const qty = (cart.items[id] || 0) + delta;
  if (qty > 0) cart.items[id] = limit(qty);
  else delete cart.items[id];
  persist();
}
function subtotal() {
  return Object.entries(cart.items).reduce((sum,[id,qty]) => sum + catalog.get(id).price * qty, 0);
}
function bill() {
  const base = subtotal();
  const shipping = base ? shippingFee : 0;
  const discount = cart.code === promo.code ? Math.min(base,promo.amount) : 0;
  return {base,shipping,discount,total:base + shipping - discount};
}
function billHtml() {
  const {base,shipping,discount,total} = bill();
  return `<dl class="bill"><div><dt>Tạm tính</dt><dd>${money(base)}</dd></div>
    <div><dt>Phí vận chuyển</dt><dd>${money(shipping)}</dd></div>
    <div><dt>Giảm giá</dt><dd>${discount ? "−" : ""}${money(discount)}</dd></div>
    <div class="grand"><dt>Tổng cộng</dt><dd>${money(total)}</dd></div></dl>`;
}
function stepper(n, label, id="") {
  return `<div class="stepper" role="group" aria-label="Số lượng ${label}" ${id ? `data-cart-id="${id}"` : ""}>
    <button type="button" data-step="-1" aria-label="Giảm số lượng ${label}" ${n<=1?"disabled":""}>−</button>
    <output>${n}</output><button type="button" data-step="1" aria-label="Tăng số lượng ${label}" ${n>=99?"disabled":""}>+</button></div>`;
}
function card(p) {
  return `<article class="product" data-item="${p.id}" data-group="${p.group}" style="--swatch:${p.color}">
    <button type="button" class="product-photo" data-product="${p.id}" aria-label="Xem ${teaName(p)}"><img src="${photo(p)}" alt="" loading="lazy"></button>
    <div class="product-info"><h3><button type="button" class="product-name" data-product="${p.id}">${teaName(p)}</button></h3>
    <p>${p.note}</p><div class="purchase-controls">${stepper(1,p.name)}
    <button class="btn small" data-add="${p.id}" aria-label="Thêm ${teaName(p)} vào giỏ">Thêm vào giỏ</button></div></div></article>`;
}
function emptyHtml() {
  return `<div class="cart-empty"><h2>Giỏ đang trống</h2><p>Chọn 1 vị để bắt đầu</p><img src="./image/linh-vat.png" alt="Linh vật Pook"></div>`;
}
function rowsHtml() {
  if (!Object.keys(cart.items).length) return emptyHtml();
  return Object.entries(cart.items).map(([id,n]) => {
    const p = catalog.get(id);
    return `<article class="cart-row"><img src="${photo(p)}" alt=""><div><h3>${teaName(p)}</h3>
      <small>${money(p.price)} / ly</small><br>${stepper(n,p.name,id)}</div>
      <div class="row-end"><b>${money(p.price*n)}</b><button class="text-button" data-remove="${id}" aria-label="Xóa ${teaName(p)}">Xóa</button></div></article>`;
  }).join("");
}
function refresh() {
  const count = Object.values(cart.items).reduce((a,b) => a+b,0);
  document.querySelectorAll("[data-cart-count]").forEach(b => b.textContent = count);
  if (page === "cart") {
    document.querySelector("#cart-items").innerHTML = rowsHtml();
    document.querySelector("#cart-bill").innerHTML = billHtml();
    document.querySelector("#checkout-button").disabled = !count;
    document.querySelector("#promo-note").textContent = cart.code ? `Đã áp dụng ${cart.code}.` : `Mã minh họa ${promo.code} giảm ${money(promo.amount)}.`;
    if (!count) document.querySelector("#coupon-input").value = "";
  }
  if (modal === "drawer") renderDrawer();
  syncLinks();
}
function notify(message) {
  const toast = document.querySelector(".toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"),2300);
}
function dialogHeader(title) {
  return `<div class="dialog-top"><h2 id="dialog-title">${title}</h2><button type="button" class="close-button" data-close aria-label="Đóng">×</button></div>`;
}
function showDialog(kind, html) {
  modal = kind;
  overlay.classList.toggle("drawer", kind === "drawer");
  dialogBody.innerHTML = html;
  if (!overlay.open) overlay.showModal();
  else overlay.querySelector("button, input, select")?.focus();
  syncLinks();
}
function productDetail(id, qty=1) {
  const p = catalog.get(id);
  if (!p) return;
  showDialog("detail",`${dialogHeader(teaName(p))}<div class="detail-grid">
    <img src="${photo(p)}" alt="${teaName(p)}" style="--swatch:${p.color}"><div>
    <p>${p.note}.</p><p class="price">${money(p.price)} / ly</p>
    <label class="field">Hương vị<select id="detail-flavour">${products.map(v=>`<option value="${v.id}" ${id===v.id?"selected":""}>${v.name}</option>`).join("")}</select></label>
    <p><strong>Thành phần</strong><br>${p.ingredients || "Pook đang cập nhật thông tin thành phần cho vị này."}</p>
    ${stepper(qty,p.name)}<br><button class="btn" data-add="${id}">Thêm vào giỏ</button></div></div>`);
}
function renderDrawer() {
  const hasItems = Boolean(subtotal());
  showDialog("drawer",`${dialogHeader("Giỏ hàng của bạn")}${rowsHtml()}${hasItems?billHtml():""}
    <div class="dialog-actions">${hasItems?'<button class="btn" data-checkout>Thanh toán</button><a class="btn outline" href="./gio-hang.html">Xem giỏ hàng</a>':'<a class="btn" href="./san-pham.html">Chọn hương vị</a>'}</div>`);
}
function checkout() {
  latestCart();
  if (!subtotal()) { refresh(); return; }
  showDialog("checkout",`${dialogHeader("Thông tin nhận hàng")}
    <form class="form-fields" id="order-form">
      <label class="field">Họ và tên<input name="fullname" autocomplete="name" maxlength="100" required></label>
      <label class="field">Số điện thoại<input type="tel" name="phone" autocomplete="tel" required></label>
      <label class="field">Địa chỉ nhận hàng<textarea name="address" autocomplete="street-address" required></textarea></label>
      <label class="field">Ghi chú (nếu có)<input name="note" maxlength="250"></label>
      <p class="form-note">Đơn minh họa được xác nhận trên trình duyệt của bạn.</p>
      ${billHtml()}<button class="btn" type="submit">Xác nhận đặt hàng</button></form>`);
}
function validateForm(form) {
  for (const field of form.querySelectorAll("input, textarea")) {
    field.setCustomValidity("");
    if (field.required && !field.value.trim()) field.setCustomValidity("Vui lòng điền thông tin này.");
    if (field.type === "tel" && field.value && !/^(?:0\d{9,10}|\+84\d{9,10})$/.test(field.value.replace(/[\s().-]/g,""))) {
      field.setCustomValidity("Vui lòng nhập số điện thoại Việt Nam hợp lệ.");
    }
  }
  return form.reportValidity();
}
document.addEventListener("input", e => e.target.setCustomValidity?.(""));
const events = [
  {name:"Bàn thử bốn vị", text:"Chạm ly cùng Pook và khám phá bốn vị kombucha trong buổi ra mắt bộ sưu tập."},
  {name:"Gặp gỡ bạn men Scoby", text:"Khám phá hình dáng Scoby và trải nghiệm thử phác họa một Scoby của riêng bạn."}
];
document.addEventListener("click", e => {
  const control = e.target.closest("button,a");
  if (!control) return;
  if (control.matches(".menu-toggle")) {
    const open = document.getElementById("main-nav").classList.toggle("open");
    control.setAttribute("aria-expanded",open);
  } else if (control.matches("[data-open-cart]")) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); latestCart(); refresh(); renderDrawer();
  } else if (control.matches("[data-close]")) {
    overlay.close();
  } else if (control.matches("[data-filter]")) {
    const group = control.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach(b => b.setAttribute("aria-pressed", b===control));
    document.querySelectorAll("[data-group]").forEach(item => item.hidden = group !== "all" && item.dataset.group !== group);
  } else if (control.matches("[data-product]")) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); productDetail(control.dataset.product);
  } else if (control.matches("[data-step]")) {
    const group = control.closest(".stepper");
    const delta = Number(control.dataset.step);
    if (group.dataset.cartId) {
      const id = group.dataset.cartId;
      changeItem(id,delta);
      (overlay.open ? overlay : document).querySelector(`[data-cart-id="${id}"] button[data-step="${delta}"]:enabled`)?.focus();
    } else {
      const out = group.querySelector("output");
      const n = limit(Number(out.textContent)+delta);
      out.textContent = n;
      group.querySelector('[data-step="-1"]').disabled = n<=1;
      group.querySelector('[data-step="1"]').disabled = n>=99;
    }
  } else if (control.matches("[data-add]")) {
    const id = control.dataset.add;
    const qty = Number(control.parentElement.querySelector("output")?.textContent || 1);
    latestCart();
    const previous = cart.items[id] || 0;
    changeItem(id,qty);
    if (overlay.open) overlay.close();
    if (cart.items[id] > previous && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.querySelector("[data-cart-count]").animate?.(
        [{ transform: "scale(1)" }, { transform: "scale(1.22)", offset: .4 }, { transform: "scale(1)" }],
        { duration: 320, easing: "ease-out" }
      );
    }
    notify(previous+qty>99 ? "Giỏ hàng chứa tối đa 99 ly cho mỗi vị." : `Đã thêm ${qty} ly ${catalog.get(id).name.toLowerCase()} vào giỏ.`);
  } else if (control.matches("[data-remove]")) {
    latestCart(); delete cart.items[control.dataset.remove]; persist(); notify("Đã xóa sản phẩm khỏi giỏ.");
  } else if (control.matches("[data-checkout]")) {
    checkout();
  } else if (control.matches("[data-event]")) {
    const item = events[Number(control.dataset.event)];
    showDialog("event",`${dialogHeader(item.name)}<p>${item.text}</p><p class="form-note">Sự kiện ngày 15/01/2024 tại Hà Nội – TP.HCM đã kết thúc.</p><div class="dialog-actions"><a href="./lien-he.html?chu-de=su-kien" class="btn">Hỏi về sự kiện tiếp theo</a></div>`);
  }
});
document.addEventListener("change", e => {
  if (e.target.id === "detail-flavour") {
    productDetail(e.target.value, Number(dialogBody.querySelector("output").textContent));
    document.querySelector("#detail-flavour").focus();
  }
});
document.addEventListener("submit", e => {
  const form = e.target;
  e.preventDefault();
  if (form.id === "coupon-form") {
    latestCart();
    const input = form.elements.coupon;
    if (!subtotal() || input.value.trim().toUpperCase() !== promo.code) {
      document.querySelector("#promo-note").textContent = subtotal() ? "Mã giảm giá chưa đúng. Vui lòng kiểm tra lại." : "Thêm sản phẩm trước khi áp dụng mã.";
      return;
    }
    cart.code = promo.code; persist();
  } else if (form.id === "order-form" && validateForm(form)) {
    const displayed = bill().total;
    latestCart();
    if (!subtotal()) { refresh(); renderDrawer(); return; }
    if (bill().total !== displayed) { checkout(); return; }
    const paid = money(bill().total);
    cart.items = {}; cart.code = ""; persist();
    showDialog("success",`${dialogHeader("Đặt hàng thành công!")}<p>Bạn đã hoàn tất đơn hàng minh họa trị giá <strong>${paid}</strong>.</p><div class="dialog-actions"><a class="btn" href="./san-pham.html">Tiếp tục mua sắm</a></div>`);
  } else if (form.id === "contact-form" && validateForm(form)) {
    const data = new FormData(form);
    const subject = form.elements.subject.selectedOptions[0].textContent;
    const body = `${data.get("message")}\n\n${data.get("fullname")}\n${data.get("email")}\n${data.get("phone")}`;
    window.location.href = `mailto:pookvietnam@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    document.querySelector("#contact-status").textContent = "Gửi thư từ ứng dụng email của bạn để hoàn tất. Địa chỉ nhận: pookvietnam@gmail.com.";
  }
});
overlay.addEventListener("close", () => { if (!overlay.open) modal = ""; });
overlay.addEventListener("click", e => {
  const r = overlay.getBoundingClientRect();
  if (e.target === overlay && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) overlay.close();
});
window.addEventListener("storage", e => {
  if (e.key === storageKey) {
    latestCart();
    if (modal === "checkout") { if (subtotal()) checkout(); else renderDrawer(); }
    refresh();
  }
});
window.addEventListener("pageshow", () => { latestCart(); refresh(); });
const grid = document.querySelector(".products");
if (grid) grid.innerHTML = products.map(card).join("");
if (page === "shop" && catalog.has(incomingUrl.searchParams.get("vi"))) productDetail(incomingUrl.searchParams.get("vi"));
if (page === "contact" && incomingUrl.searchParams.get("chu-de") === "su-kien") document.querySelector("[name=subject]").value = "su-kien";
if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver(entries => {
    entries.filter(entry => entry.isIntersecting).forEach(({target}, index) => {
      target.style.setProperty("--reveal-delay", Math.min(index, 3) * 65 + "ms");
      target.classList.add("revealed");
      observer.unobserve(target);
    });
  },{threshold:.1});
  document.querySelectorAll(
    ".flavour, .product, .event-card, .story-row, .value-card, .enjoy-grid article, .contact-grid > section, .map"
  ).forEach(el => observer.observe(el));
}
refresh();
