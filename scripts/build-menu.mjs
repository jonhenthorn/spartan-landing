import { readFile, writeFile } from "node:fs/promises";

const menu = JSON.parse(await readFile(new URL("../data/menu.json", import.meta.url), "utf8"));
const publicNames = JSON.parse(await readFile(new URL("../assets/recipe-names.json", import.meta.url), "utf8"));
const megaTeaKits = JSON.parse(await readFile(new URL("../data/mega-tea-kits.json", import.meta.url), "utf8"));
const indexPath = new URL("../index.html", import.meta.url);
const menuPagePath = new URL("../menu/index.html", import.meta.url);
const specialMenuStartMarker = "<!-- SPECIAL_MENU_DATA_START -->";
const specialMenuEndMarker = "<!-- SPECIAL_MENU_DATA_END -->";
const menuStartMarker = "<!-- MENU_DATA_START -->";
const menuEndMarker = "<!-- MENU_DATA_END -->";
const megaTeaKitsStartMarker = "<!-- MEGA_TEA_KITS_DATA_START -->";
const megaTeaKitsEndMarker = "<!-- MEGA_TEA_KITS_DATA_END -->";

const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

const formatCurrency = (value) => new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: megaTeaKits.currency
}).format(value);

const replaceMarkedSection = (source, startMarker, endMarker, generated) => {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker);

  if (start === -1 || end === -1 || end < start) {
    throw new Error(`Generated-content markers were not found: ${startMarker} / ${endMarker}`);
  }

  return `${source.slice(0, start)}${generated}${source.slice(end + endMarker.length)}`;
};

const renderSpecialMenu = ({ assetPrefix = "", menuHref }) => {
  const special = menu.specialMenu;
  if (!special) throw new Error("data/menu.json is missing specialMenu");

  return `${specialMenuStartMarker}
      <span class="anchor-alias" id="current-release" aria-hidden="true"></span>
      <section class="section section-sea" id="special-menu">
        <div class="container release-grid">
          <div class="release-frame">
            <span class="release-badge">Special menu</span>
            <img
              src="${escapeHtml(`${assetPrefix}${special.image}`)}"
              width="${escapeHtml(special.imageWidth)}"
              height="${escapeHtml(special.imageHeight)}"
              alt="${escapeHtml(special.imageAlt)}"
              loading="lazy"
            />
          </div>
          <div class="release-copy">
            <p class="eyebrow">${escapeHtml(special.eyebrow)}</p>
            <h2>${escapeHtml(special.title)}</h2>
            <p>${escapeHtml(special.description)}</p>
            <p>${escapeHtml(special.continuityNote)}</p>
            <div class="inline-actions">
              <a class="button button-secondary" href="tel:+19189289755" data-track="call_click" data-track-location="special_menu">Call about a recipe</a>
              <a class="button button-ghost" href="${escapeHtml(menuHref)}" data-track="menu_click" data-track-location="special_menu">Explore our menu</a>
            </div>
          </div>
        </div>
      </section>
      ${specialMenuEndMarker}`;
};

const homeGuides = new Map([
  ["energy-teas", { location: "menu_tea_home", label: "Explore teas to make at home", note: "For a custom blend, ask our team." }],
  ["protein-shakes", { location: "menu_shake_home", label: "Find a shake to make at home" }]
]);

// Both menus use the same public names and aliases as Make at Home. Keep the
// two ordered lists that double as kit choices synchronized with that index.
const menuItems = (section, group) => {
  if (!group.types && !group.groups) return group.items.map((name) => ({ name }));
  const matches = publicNames.filter((entry) =>
    entry.historical === Boolean(section.historical) &&
    (!group.types || group.types.includes(entry.type)) &&
    (!group.groups || group.groups.includes(entry.group)) &&
    !group.exceptGroups?.includes(entry.group));
  if (!matches.length) throw new Error(`No public menu entries for ${group.label}`);
  if (!group.items) return matches.sort((a, b) => a.name.localeCompare(b.name, "en"));
  const key = (name) => name.replaceAll("’", "'");
  const byName = new Map(matches.map((entry) => [key(entry.name), entry]));
  return group.items.map((name) => {
    const entry = byName.get(key(name));
    if (!entry) throw new Error(`Missing kit choice in public menu: ${name}`);
    return entry;
  });
};

const sections = menu.sections.map((section) => ({
  ...section, groups: section.groups.map((group) => ({ ...group, items: menuItems(section, group) }))
}));
const ids = sections.flatMap(({ groups }) => groups.flatMap(({ items }) => items.map(({ id }) => id))).filter(Boolean);
if (ids.length !== publicNames.length || new Set(ids).size !== ids.length) {
  throw new Error("Each public recipe finder entry must appear in exactly one menu group.");
}

const renderItem = ({ id, name, group, aliases }) => {
  if (!id) return `<li>${escapeHtml(name)}</li>`;
  const keywords = [group, ...aliases].join(" ");
  if (group === "Make at Home") {
    const href = "/products-at-home/?recipe=" + encodeURIComponent(id) + "#find-your-drink";
    return `<li data-menu-id="${escapeHtml(id)}" data-menu-keywords="${escapeHtml(keywords)}"><a href="${href}">${escapeHtml(name)}</a></li>`;
  }
  const flavors = menu.flavorNotes[id];
  return `<li data-menu-id="${escapeHtml(id)}" data-menu-keywords="${escapeHtml(keywords)}">${escapeHtml(name)}${flavors ? ` — ${escapeHtml(flavors)}` : ""}</li>`;
};

const renderSections = (showHomeGuides) => sections.map((section) => {
  const guide = showHomeGuides && homeGuides.get(section.id);
  const homeLink = guide ? `
        <p><a href="/products-at-home/#find-your-drink" data-track="home_shipping_page_click" data-track-location="${escapeHtml(guide.location)}">${escapeHtml(guide.label)}</a>.${guide.note ? ` ${escapeHtml(guide.note)}` : ""}</p>` : "";
  const groups = section.groups.map((group) => `
        <details class="menu-group">
          <summary><h4>${escapeHtml(group.label)}</h4></summary>
          <ul class="flavor-list">
            ${group.items.map(renderItem).join("\n            ")}
          </ul>
        </details>`).join("");

  return `
      <article class="menu-panel" id="${escapeHtml(section.id)}">
        <p class="eyebrow">${escapeHtml(section.eyebrow)}</p>
        <h3>${escapeHtml(section.title)}</h3>
        <p>${escapeHtml(section.description)}</p>${homeLink}${groups}
      </article>`;
}).join("");

const renderMenu = ({ showHomeGuides = false } = {}) => `${menuStartMarker}
    <div class="menu-finder" data-menu-finder hidden>
      <div class="field">
        <label for="menu-filter">Find a flavor or drink</label>
        <div class="menu-filter-controls">
          <input type="search" id="menu-filter" aria-controls="drink-list" autocomplete="off" placeholder="Try Starry Night or mango" />
          <button type="button" class="button button-ghost" data-menu-clear>Clear</button>
        </div>
      </div>
      <p role="status" data-menu-status></p>
    </div>
    <div class="menu-grid" id="drink-list">${renderSections(showHomeGuides)}
    </div>
    <p class="menu-note">${escapeHtml(menu.note)} <a href="tel:+19189289755" data-track="call_click" data-track-location="menu_search">Call (918) 928-9755</a></p>
    ${menuEndMarker}`;

const selectionCount = megaTeaKits.selectionGroups.reduce(
  (total, group) => total + group.items.length,
  0
);
const toGoTea = megaTeaKits.toGoTea;
if (!toGoTea) throw new Error("data/mega-tea-kits.json is missing toGoTea");

const megaTeaKitGroups = megaTeaKits.selectionGroups.map((group) => `
            <details class="mega-kit-group" data-mega-kit-group="${escapeHtml(group.id)}">
              <summary>
                <span class="mega-kit-group-title">${escapeHtml(group.label)}</span>
                <span class="mega-kit-count">${group.items.length} choices</span>
              </summary>
              <p>${escapeHtml(group.description)}</p>
              <ul class="mega-kit-list">
                ${group.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("\n                ")}
              </ul>
            </details>`).join("");

const liftoffGroup = `
            <details class="mega-kit-group" data-mega-kit-group="optional-liftoff-flavors">
              <summary>
                <span class="mega-kit-group-title">Optional Liftoff flavors</span>
                <span class="mega-kit-count">${megaTeaKits.optionalLiftoffFlavors.length} choices</span>
              </summary>
              <p>Choose up to one included Liftoff flavor, or leave it out.</p>
              <ul class="mega-kit-list">
                ${megaTeaKits.optionalLiftoffFlavors.map((item) => `<li>${escapeHtml(item)}</li>`).join("\n                ")}
              </ul>
            </details>`;

const addInsGroup = `
            <details class="mega-kit-group" data-mega-kit-group="paid-add-ins">
              <summary>
                <span class="mega-kit-group-title">Optional paid add-ins</span>
                <span class="mega-kit-count">${megaTeaKits.paidAddIns.length} choices</span>
              </summary>
              <p>Add one or more available packets to customize your kit. Each listed price is added to the base kit price.</p>
              <ul class="mega-kit-list mega-kit-priced-list">
                ${megaTeaKits.paidAddIns.map((item) => `<li><span>${escapeHtml(item.name)}</span><strong>+${escapeHtml(formatCurrency(item.price))}</strong></li>`).join("\n                ")}
              </ul>
            </details>`;

const generatedMegaTeaKits = `${megaTeaKitsStartMarker}
      <section class="section mega-kits" id="mega-tea-kits" aria-labelledby="mega-tea-kits-title" data-track-view="mega_tea_kits_view">
        <div class="container mega-kits-shell">
          <div class="mega-kits-intro">
            <div>
              <p class="eyebrow">${escapeHtml(megaTeaKits.eyebrow)}</p>
              <h2 id="mega-tea-kits-title">${escapeHtml(megaTeaKits.title)}</h2>
              <p>${escapeHtml(megaTeaKits.description)}</p>
            </div>
          </div>

          <div class="take-home-tea-options" aria-label="Single-serving take-home tea options">
            <article class="take-home-tea-card" id="to-go-teas" data-track-view="to_go_tea_view">
              <div class="take-home-tea-card-heading">
                <div>
                  <p class="eyebrow">Simple single serving</p>
                  <h3>${escapeHtml(toGoTea.title)}</h3>
                </div>
                <strong>${escapeHtml(formatCurrency(toGoTea.basePrice))}</strong>
              </div>
              <p>${escapeHtml(toGoTea.description)}</p>
              <p class="take-home-tea-detail"><strong>Tea concentrate choices:</strong> ${toGoTea.baseChoices.map(escapeHtml).join(", ")}.</p>
              <div class="inline-actions">
                <a class="button button-secondary" href="${escapeHtml(megaTeaKits.orderUrl)}" target="_blank" rel="noopener noreferrer" data-track="to_go_tea_order_click" data-track-location="to_go_tea">Order a To-Go Tea</a>
                <a class="button button-ghost" href="tel:+19189289755" data-track="to_go_tea_call_click" data-track-location="to_go_tea">Call about one</a>
              </div>
            </article>
            <article class="take-home-tea-card take-home-tea-card-mega">
              <div class="take-home-tea-card-heading">
                <div>
                  <p class="eyebrow">Fuller single-serving kit</p>
                  <h3>Mega Tea Kits Sold Here</h3>
                </div>
                <strong>${escapeHtml(formatCurrency(megaTeaKits.basePrice))}</strong>
              </div>
              <p>Raspberry tea concentrate, Original N-R-G tea, one flavor or named Spartan recipe, and up to one included Liftoff flavor.</p>
              <p class="take-home-tea-detail"><strong>${selectionCount} flavor and named-tea choices</strong> plus optional paid add-ins.</p>
              <div class="inline-actions">
                <a class="button button-secondary" href="#mega-kit-options" data-track="mega_tea_kits_view_click" data-track-location="take_home_comparison">See all kit options</a>
              </div>
            </article>
          </div>

          <div class="mega-kit-includes" aria-label="What every Mega Tea Kit includes">
            <p><strong>Every kit includes:</strong> ${megaTeaKits.fixedBase.map(escapeHtml).join(" + ")}.</p>
            <p>Then choose exactly one of ${selectionCount} build-your-own or named-tea options.</p>
          </div>

          <div class="mega-kit-groups" id="mega-kit-options">${megaTeaKitGroups}${liftoffGroup}${addInsGroup}
          </div>

          <div class="mega-kit-order">
            <div>
              <h3>Choose your kit, then pick it up at Spartan.</h3>
              <p>${escapeHtml(megaTeaKits.availabilityNote)}</p>
            </div>
            <div class="inline-actions">
              <a class="button button-primary" href="${escapeHtml(megaTeaKits.orderUrl)}" target="_blank" rel="noopener noreferrer" data-track="mega_tea_kit_order_click">Order online for pickup</a>
              <a class="button button-ghost" href="tel:+19189289755" data-track="mega_tea_kit_call_click">Call about a kit</a>
            </div>
          </div>
        </div>
      </section>
      ${megaTeaKitsEndMarker}`;

const source = await readFile(indexPath, "utf8");
const withSpecialMenu = replaceMarkedSection(
  source,
  specialMenuStartMarker,
  specialMenuEndMarker,
  renderSpecialMenu({ menuHref: "/menu/#our-menu" })
);
const withMenu = replaceMarkedSection(withSpecialMenu, menuStartMarker, menuEndMarker, renderMenu());
const next = replaceMarkedSection(
  withMenu,
  megaTeaKitsStartMarker,
  megaTeaKitsEndMarker,
  generatedMegaTeaKits
);
if (next !== source) await writeFile(indexPath, next);

const menuPageSource = await readFile(menuPagePath, "utf8");
const menuPageWithSpecialMenu = replaceMarkedSection(
  menuPageSource,
  specialMenuStartMarker,
  specialMenuEndMarker,
  renderSpecialMenu({ assetPrefix: "../", menuHref: "#our-menu" })
);
const nextMenuPage = replaceMarkedSection(
  menuPageWithSpecialMenu,
  menuStartMarker,
  menuEndMarker,
  renderMenu({ showHomeGuides: true })
);
await writeFile(menuPagePath, nextMenuPage);
console.log(
  `Updated index.html and menu/index.html from data/menu.json and assets/recipe-names.json (${ids.length} entries) and data/mega-tea-kits.json (${selectionCount} kit selections).`
);
