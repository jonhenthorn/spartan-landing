import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const source = read("assets/site.js");
const menu = JSON.parse(read("data/menu.json"));
const homepage = read("index.html");
const menuPage = read("menu/index.html");
const allItems = menu.sections.flatMap(({ groups }) => groups.flatMap(({ items }) => items));

for (const page of [homepage, menuPage]) {
  const fragment = page.split("<!-- MENU_DATA_START -->")[1].split("<!-- MENU_DATA_END -->")[0];
  assert.match(fragment, /data-menu-finder hidden/);
  assert.match(fragment, /<label for="menu-filter">/);
  assert.match(fragment, /type="search" id="menu-filter" aria-controls="drink-list"/);
  const list = fragment.split('id="drink-list"')[1];
  assert.doesNotMatch(list, /\shidden\b/);
  assert.deepEqual(Array.from(list.matchAll(/<li>(.*?)<\/li>/g), ([, text]) =>
    text.replaceAll("&#039;", "'").replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")
  ), allItems, "All menu options must remain readable without JavaScript");
}
for (const location of ["menu_hero", "mobile_bar"]) {
  const orderLink = menuPage.match(/<a [^>]*data-track="order_online_click"[^>]*>/g)
    ?.find((link) => link.includes('data-track-location="' + location + '"'));
  assert.ok(orderLink?.includes('href="https://cash.app/$spartannutritionok"'));
}
assert.doesNotMatch(homepage + source, /save or screenshot this coupon/i);
assert.match(homepage, /Screenshots and copied codes may be declined/);

// Run the real customer script with a small, offline DOM fixture and no storage or network.
const panels = menu.sections.map(({ id, groups }) => {
  const children = groups.map(({ label, items }) => {
    const options = items.map((textContent) => ({ textContent }));
    return { querySelector: () => ({ textContent: label }), querySelectorAll: () => options };
  });
  return { id, querySelectorAll: () => children };
});
const grid = { classList: { toggle() {} }, querySelectorAll: () => panels };
const input = new EventTarget();
input.value = "";
let focused = false;
input.focus = () => { focused = true; };
const clear = new EventTarget();
const status = {};
const controls = { "#menu-filter": input, "[data-menu-clear]": clear, "[data-menu-status]": status };
const finder = { hidden: true, querySelector: (key) => controls[key] };
const document = {
  getElementById: (key) => key === "drink-list" ? grid : null,
  querySelector: (key) => key === "[data-menu-finder]" ? finder : null,
  querySelectorAll: () => [],
  addEventListener() {}
};
const window = { location: new URL("https://example.invalid/menu/"), dataLayer: [] };
vm.runInNewContext(source, { document, window, URL, URLSearchParams });
const visible = () => panels.filter((node) => !node.hidden)
  .flatMap((panel) => panel.querySelectorAll().filter((node) => !node.hidden))
  .flatMap((group) => group.querySelectorAll().filter((node) => !node.hidden))
  .map((node) => node.textContent);
const search = (value) => {
  input.value = value;
  input.dispatchEvent(new Event("input"));
  return visible();
};
assert.equal(finder.hidden, false);
assert.deepEqual(visible(), allItems);
assert.deepEqual(search(" PiNa   COLADA "), ["Piña Colada", "Piña Colada"]);
assert.equal(status.textContent, "2 matches");
assert.deepEqual(search("shake mango"), ["Mango Pineapple"]);
assert.equal(status.textContent, "1 match");
assert.deepEqual(search("acai berry"), ["Açaí Berry"]);
assert.deepEqual(search("kids"), ["Kid-friendly drinks"]);
assert.deepEqual(search("Reese's Cup"), ["Reese’s Cup"]);
assert.deepEqual(search("cookies and cream"), ["Cookies & Cream"]);
assert.deepEqual(search("not in the menu"), []);
assert.match(status.textContent, /No matches/);
clear.dispatchEvent(new Event("click"));
assert.equal(input.value, "");
assert.equal(focused, true);
assert.deepEqual(visible(), allItems);
assert.deepEqual(window.dataLayer, [], "Menu searches must not emit analytics events");
