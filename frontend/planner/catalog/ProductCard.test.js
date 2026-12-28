import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../../app.js", import.meta.url), "utf8");
const openCard = source.slice(source.indexOf("function openProductCard("), source.indexOf("async function openProductEditor("));

for (const photos of [[], ["/photo.webp"]]) {
  test(`product details open ${photos.length ? "with a photo" : "with a generated thumbnail"}`, () => {
    const product = { id: 7, name: "Шкаф", price: 25000, stock: 2, category_id: 1 };
    const elements = new Map();
    const element = (id) => {
      if (!elements.has(id)) elements.set(id, { innerHTML: "", textContent: "", classList: { toggle() {} }, querySelectorAll: () => [], addEventListener() {} });
      return elements.get(id);
    };
    let shown = false;
    let thumbnailProduct;
    const context = {
      state: { products: [product], cart: [], wishlistIds: new Set() },
      document: { getElementById: element }, APP_MODE: "storefront",
      displayProductTitle: (p) => p.name, productGalleryUrls: () => photos,
      demoMeta: () => ({}), categoryName: () => "Шкафы", displayProductBrand: () => "Петров",
      displayProductDescription: () => "Описание", money: String, escapeHtml: String,
      catalogThumbnailSvg: (p) => { thumbnailProduct = p; return '<svg data-thumbnail></svg>'; },
      bootstrap: { Modal: { getOrCreateInstance: () => ({ show: () => { shown = true; } }) } },
    };
    vm.runInNewContext(`${openCard}\nopenProductCard(7);`, context);
    assert.equal(shown, true);
    assert.equal(element("productCardTitle").textContent, "Шкаф");
    assert.equal(element("productCardPrice").textContent, "25000");
    if (photos.length) assert.match(element("productCardGallery").innerHTML, /photo.webp/);
    else {
      assert.equal(thumbnailProduct, product);
      assert.match(element("productCardGallery").innerHTML, /data-thumbnail/);
    }
  });
}
