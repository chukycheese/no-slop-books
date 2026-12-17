"use strict";

// Minimal DOM stand-in, just wide enough for the selectors the adapters use:
// tag names, .class, tag.class, [attr="v"], [attr^="v"], [attr$="v"],
// [attr*="v"], and comma-separated groups. No descendant combinators, because
// every adapter call site either matches a single node or scans descendants.
// textContent concatenates over the subtree like a real DOM.

const ATTR_RE = /^\[\s*([A-Za-z_][\w:-]*)\s*(?:([~^$|*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+))\s*)?\]$/;

function parseSimple(selector) {
  const spec = { tag: null, classes: [], attr: null };
  let rest = selector.trim();
  const tag = rest.match(/^[A-Za-z][\w-]*/);
  if (tag) {
    spec.tag = tag[0].toLowerCase();
    rest = rest.slice(tag[0].length);
  }
  let m;
  while ((m = rest.match(/^\.([\w-]+)/))) {
    spec.classes.push(m[1]);
    rest = rest.slice(m[0].length);
  }
  if (rest) {
    const attr = rest.match(ATTR_RE);
    if (!attr) return null;
    spec.attr = {
      name: attr[1].toLowerCase(),
      op: attr[2] || null,
      value: attr[3] !== undefined ? attr[3] : attr[4] !== undefined ? attr[4] : attr[5]
    };
    rest = rest.slice(attr[0].length);
  }
  if (rest) return null;
  return spec;
}

function parseGroup(selector) {
  const parts = selector.split(",").map(parseSimple);
  if (parts.some((p) => p === null)) return null;
  return parts;
}

function attrMatches(el, attr) {
  if (!attr) return true;
  const value = el.getAttribute(attr.name);
  if (value === null) return false;
  if (!attr.op) return true;
  switch (attr.op) {
    case "=":
      return value === attr.value;
    case "^=":
      return attr.value !== "" && value.startsWith(attr.value);
    case "$=":
      return attr.value !== "" && value.endsWith(attr.value);
    case "*=":
      return attr.value !== "" && value.includes(attr.value);
    default:
      return false;
  }
}

function matchesSpecs(el, specs) {
  for (const spec of specs) {
    if (spec.tag && el.tagName.toLowerCase() !== spec.tag) continue;
    if (spec.classes.length && !spec.classes.every((c) => el.classList.contains(c))) continue;
    if (!attrMatches(el, spec.attr)) continue;
    return true;
  }
  return false;
}

class NsbClassList {
  constructor(el) {
    this.el = el;
  }
  contains(name) {
    return (this.el.attributes.class || "").split(/\s+/).includes(name);
  }
}

function textNode(text) {
  return { nodeType: 3, textContent: text, parentElement: null };
}

class NsbElement {
  constructor(tagName, attrs = {}, parent = null) {
    this.tagName = tagName.toUpperCase();
    this.nodeType = 1;
    this.parentElement = parent;
    this.childNodes = [];
    this.attributes = {};
    for (const [k, v] of Object.entries(attrs)) this.attributes[k.toLowerCase()] = String(v);
    if (parent) parent.childNodes.push(this);
  }

  get className() {
    return this.attributes.class || "";
  }

  get classList() {
    return new NsbClassList(this);
  }

  get dataset() {
    if (!this._dataset) {
      const store = {};
      for (const [k, v] of Object.entries(this.attributes)) {
        if (k.startsWith("data-")) {
          store[k.replace(/^data-/, "").replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
        }
      }
      this._dataset = store;
    }
    return this._dataset;
  }

  get textContent() {
    let out = "";
    for (const child of this.childNodes) {
      if (child.nodeType === 1) out += child.textContent;
      else out += child.textContent;
    }
    return out;
  }

  getAttribute(name) {
    const v = this.attributes[name.toLowerCase()];
    return v === undefined ? null : v;
  }

  matches(selector) {
    const group = parseGroup(selector);
    if (!group) throw new Error("unsupported selector: " + selector);
    return matchesSpecs(this, group);
  }

  closest(selector) {
    let node = this;
    while (node && node.nodeType === 1) {
      if (node.matches(selector)) return node;
      node = node.parentElement;
    }
    return null;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  querySelectorAll(selector) {
    const group = parseGroup(selector);
    if (!group) throw new Error("unsupported selector: " + selector);
    const hits = [];
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType !== 1) continue;
        if (matchesSpecs(child, group)) hits.push(child);
        walk(child);
      }
    };
    walk(this);
    return hits;
  }

  appendChild(child) {
    child.parentElement = this;
    this.childNodes.push(child);
    this._dataset = undefined;
    return child;
  }
}

class NsbDocument extends NsbElement {
  constructor() {
    super("#document", {}, null);
    this.body = new NsbElement("body", {}, this);
  }
  createElement(tagName) {
    return new NsbElement(tagName, {}, null);
  }
}

function doc() {
  return new NsbDocument();
}

function el(tagName, attrs = {}, parent = null, text = "") {
  const node = new NsbElement(tagName, attrs, parent);
  if (text) node.appendChild(textNode(text));
  return node;
}

// Book card fixture helpers -------------------------------------------------

// Aladin list card: .ss_book_box with itemId, cover link, title link (a.bo3),
// publisher link, and Aladin's own vertical button column at the top right.
function aladinSsBookBox(parent, { itemId, title, publisher }) {
  const box = el("div", { class: "ss_book_box", itemId: String(itemId) }, parent);
  const cover = el("div", { class: "cover_area" }, box);
  const coverLink = el("a", { href: `https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=${itemId}` }, cover);
  coverLink.appendChild(el("img", { src: `https://image.aladin.co.kr/product/${itemId}/cover200/x.jpg` }));
  const list = el("div", { class: "ss_book_list" }, box);
  const ul = el("ul", {}, list);
  el("a", { class: "bo3", href: `/shop/wproduct.aspx?ItemId=${itemId}` }, ul, title);
  el("a", { href: `/search/wsearchresult.aspx?PublisherSearch=@1&BranchType=1` }, ul, publisher);
  // Aladin's own right-hand button column that the toolbar must not cover.
  const float = el("div", { class: "book_Rfloat_02" }, box);
  el("div", { class: "button_search_cart_new" }, float, "장바구니");
  el("div", { class: "button_search_buyitnow_new" }, float, "바로구매");
  el("div", { class: "button_search_storage" }, float, "보관함");
  return box;
}

// Aladin grid row: ul.b-booklist > li with cover link + title inside h4.
function aladinGridRow(listEl, { itemId, title, publisher }) {
  const li = el("li", {}, listEl);
  const cover = el("div", { class: "b-cover" }, li);
  const coverLink = el("a", { href: `https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=${itemId}` }, cover);
  coverLink.appendChild(el("img", { src: `https://image.aladin.co.kr/product/${itemId}/cover200/x.jpg` }));
  const text = el("div", { class: "b-text" }, li);
  const h4 = el("h4", {}, text);
  el("a", { href: `https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=${itemId}` }, h4, title);
  el("div", { class: "b-author" }, text, `작가 | ${publisher}`);
  return li;
}

// Aladin GNB entry: <li id="#head_x_layer"><a>label</a> plus a hover layer
// (div.header_layer_box) holding a promo banner whose image links to a product.
function aladinGnbItem(ul, { id, label, bannerItemId }) {
  const li = el("li", { id }, ul);
  el("a", { href: `https://www.aladin.co.kr/home/wmain.aspx`, title: label }, li, label);
  const layer = el("div", { id: id.replace(/^#/, ""), class: "header_layer_box", style: "display:none" }, li);
  const banner = el("div", { class: "banner" }, layer);
  const bannerLink = el("a", { href: `https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=${bannerItemId}` }, banner);
  bannerLink.appendChild(el("img", { src: `https://image.aladin.co.kr/img/bn/book/2026/04/promo.jpg` }));
  return li;
}

// RIDI select grid card, matching li.GridBookList_Item structure.
function ridiGridItem(listEl, { bookId, title }) {
  const li = el("li", { class: "GridBookList_Item" }, listEl);
  const pass = el("div", { class: "pass-through" }, li);
  const wrap = el("div", { style: "width: 120px;" }, pass);
  const thumb = el("div", { class: "RSGBookThumbnail GridBookList_ItemThumbnail", style: "width:120px;height:184px" }, wrap);
  el("a", { class: "RSGBookThumbnail_Link", href: `/book/${bookId}` }, thumb);
  el("a", { class: "GridBookList_ItemLink", href: `/book/${bookId}` }, wrap, title);
  return li;
}

module.exports = { doc, el, aladinSsBookBox, aladinGridRow, aladinGnbItem, ridiGridItem };
