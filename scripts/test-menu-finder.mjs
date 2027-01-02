import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const source = read("assets/site.js");
const menu = JSON.parse(read("data/menu.json"));
const homepage = read("index.html");
const menuPage = read("menu/index.html");
const names = JSON.parse(read("assets/recipe-names.json"));
const decode = (text) => text.replaceAll("&#039;", "'").replaceAll("&quot;", '"')
  .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

// Exercise the real generated names and keywords, not a parallel sample menu.
const parsePanels = (list) => Array.from(list.matchAll(/<article class="menu-panel" id="([^"]+)">([\s\S]*?)<\/article>/g), ([, id, panel]) => {
  const groups = Array.from(panel.matchAll(/<details class="menu-group">\s*<summary><h4>(.*?)<\/h4><\/summary>([\s\S]*?)<\/details>/g), ([, title, group]) => ({
    title: decode(title),
    options: Array.from(group.matchAll(/<li(?: data-menu-id="([^"]+)" data-menu-keywords="([^"]*)")?>(.*?)<\/li>/g),
      ([, menuId, keywords, text]) => ({ textContent: decode(text.replace(/^<a href="[^"]+">(.+)<\/a>$/, "$1")), dataset: { menuId, menuKeywords: decode(keywords || "") } }))
  }));
  return { id, groups };
});

let rendered;
for (const page of [homepage, menuPage]) {
  const fragment = page.split("<!-- MENU_DATA_START -->")[1].split("<!-- MENU_DATA_END -->")[0];
  assert.match(fragment, /data-menu-finder hidden/);
  assert.match(fragment, /<label for="menu-filter">/);
  assert.match(fragment, /type="search" id="menu-filter" aria-controls="drink-list"/);
  const list = fragment.split('id="drink-list"')[1];
  assert.doesNotMatch(list, /\shidden\b/);
  const parsed = parsePanels(list);
  if (rendered) assert.deepEqual(parsed, rendered, "Homepage and /menu/ should share the full searchable menu");
  rendered = parsed;
}
const allOptions = rendered.flatMap(({ groups }) => groups.flatMap(({ options }) => options));
const allItems = allOptions.map(({ textContent }) => textContent);
const homeShakes = names.filter(d => d.group === "Make at Home");
assert.equal(homeShakes.length, 8);
for (const { id, name, type, historical } of homeShakes) {
  assert.ok(type === "Shake" && !historical);
  for (const page of [homepage, menuPage]) {
    assert.ok(decode(page).includes(`<a href="/products-at-home/?recipe=${id}#find-your-drink">${name}</a>`), id);
  }
}
assert.deepEqual(allOptions.map(({ dataset }) => dataset.menuId).filter(Boolean).sort(), names.map(({ id }) => id).sort(),
  "All finder entries must be readable once per page without JavaScript");
for (const panel of rendered) {
  const section = menu.sections.find(({ id }) => id === panel.id);
  assert.deepEqual(panel.groups.map(({ title }) => title), section.groups.map(({ label }) => label));
  for (const { title, options } of panel.groups) {
    assert.ok(options.length, title);
    for (const { textContent, dataset } of options) {
      if (!dataset.menuId) continue;
      const entry = names.find(({ id }) => id === dataset.menuId);
      assert.equal(entry.historical, panel.id === "past-menus", entry.name);
      assert.equal(textContent, entry.name + (menu.flavorNotes[entry.id] ? " — " + menu.flavorNotes[entry.id] : ""));
      assert.equal(dataset.menuKeywords, [entry.group, ...entry.aliases].join(" "));
    }
  }
}
for (const location of ["menu_hero", "mobile_bar"]) {
  const orderLink = menuPage.match(/<a [^>]*data-track="order_online_click"[^>]*>/g)
    ?.find((link) => link.includes('data-track-location="' + location + '"'));
  assert.ok(orderLink?.includes('href="https://cash.app/$spartannutritionok"'));
}
assert.doesNotMatch(homepage + source, /save or screenshot this coupon/i);
assert.match(homepage, /Screenshots and copied codes may be declined/);

// Run the real customer script with a small, offline DOM fixture and no storage or network.
const panels = rendered.map(({ id, groups }) => {
  const children = groups.map(({ title, options }) => ({
    open: false, querySelector: () => ({ textContent: title }), querySelectorAll: () => options
  }));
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
const visibleOptions = () => panels.filter((node) => !node.hidden)
  .flatMap((panel) => panel.querySelectorAll().filter((node) => !node.hidden && (!input.value || node.open)))
  .flatMap((group) => group.querySelectorAll().filter((node) => !node.hidden));
const visible = () => visibleOptions().map((node) => node.textContent);
const search = (value) => {
  input.value = value;
  input.dispatchEvent(new Event("input"));
  return visible();
};
assert.equal(finder.hidden, false);
assert.deepEqual(visible(), allItems);
panels[0].querySelectorAll()[1].open = true;
const priorOpen = panels[0].querySelectorAll().map(({ open }) => open);
assert.deepEqual(search(" PiNa   COLADA "), ["Piña Colada", "Piña Colada", "Strawberry / Piña Colada"]);
assert.equal(status.textContent, "3 matches");
assert.deepEqual(search("shake mango"), ["Mango Pineapple"]);
assert.equal(status.textContent, "1 match");
assert.deepEqual(search("acai berry"), ["Açaí Berry"]);
assert.deepEqual(search("kids"), ["Kid-friendly drinks"]);
assert.deepEqual(search("Reese’s Cup"), ["Reese's Cup"]);
assert.deepEqual(search("cookies and cream"), ["Cookies & Cream"]);
assert.deepEqual(search("ken & barbie"), ["Sandy Beach"]);
assert.deepEqual(search("megan moroney"), ["Girl in the Mirror", "Hair Salon", "I’m Not Pretty", "Lucky", "Tennessee Orange", "Wonder"]);
assert.equal(search("new year").length, 5);
assert.match(search("lemon pineapple blue raspberry")[0], /^Starry Night — /);
assert.ok(search("iced mocha").includes("Mocha"));
assert.ok(search("wildberry").some((text) => text.startsWith("Winter Chill")));
assert.deepEqual(search("sunkissed"), ["Sun-Kissed"]);
for (const { id, name, aliases } of names) {
  for (const query of [name, ...aliases]) {
    search(query);
    assert.ok(visibleOptions().some((item) => item.dataset.menuId === id), `${query} should find ${id}`);
  }
}
assert.deepEqual(search("not in the menu"), []);
assert.match(status.textContent, /No matches/);
clear.dispatchEvent(new Event("click"));
assert.equal(input.value, "");
assert.equal(focused, true);
assert.deepEqual(panels[0].querySelectorAll().map(({ open }) => open), priorOpen);
assert.deepEqual(visible(), allItems);
assert.deepEqual(window.dataLayer, [], "Menu searches must not emit analytics events");
