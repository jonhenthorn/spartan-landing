import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import "./test-menu-finder.mjs";
import "./test-coupon-events.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => readFile(path.join(root, file), "utf8");

const pages = [
  "index.html",
  "menu/index.html",
  "rewards/index.html",
  "products-at-home/index.html",
  "privacy.html",
  "offer-terms.html",
  "index_updated.html",
  "spartan-landing/index.html"
];

const pageSources = new Map(await Promise.all(
  pages.map(async (page) => [page, await read(page)])
));

for (const [page, source] of pageSources) {
  // Include metadata, structured data, hidden markup, link labels and query strings.
  // The $2 menu add-ins are prices, not a social coupon.
  const publicCopy = source.replace(/%25|&#37;/gi, "%").replace(/%24|&#36;|&dollar;/gi, "$");
  assert.doesNotMatch(publicCopy,
    /\b50\s*(?:%|percent\b)|\bhalf[- ](?:off|price)\b|(?<!\+)\$\s*2(?:\.00)?(?![\d.]|,\d{3}\b)|TEA2OFF|\b(?:BOGO|free (?:drink|tea|shake))\b/i,
    page + " must invite a request without advertising a local discount");
  assert.doesNotMatch(publicCopy, /\/_rewards\/(?:tea|new-year)\b/i,
    page + " must direct social claims through the original message");
  if (["index.html", "menu/index.html", "products-at-home/index.html", "privacy.html", "offer-terms.html"].includes(page)) {
    assert.match(source, /<meta name="referrer" content="strict-origin-when-cross-origin" \/>/);
  }
  for (const match of source.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const reference = match[1];
    if (/^(?:https?:|mailto:|tel:|#|data:)/.test(reference)) continue;

    const cleanReference = reference.split(/[?#]/)[0];
    const target = cleanReference.startsWith("/")
      ? cleanReference.slice(1)
      : path.join(path.dirname(page), cleanReference);
    const resolved = target.endsWith("/") ? path.join(target, "index.html") : target;
    assert.ok(existsSync(path.join(root, resolved)), `${page} references missing file ${reference}`);
  }
}

const homepage = pageSources.get("index.html");
const menuPage = pageSources.get("menu/index.html");
const productsPage = pageSources.get("products-at-home/index.html");
const privacyPolicy = pageSources.get("privacy.html");
assert.match(privacyPolicy, /https:\/\/policies\.google\.com\/technologies\/partner-sites/);
assert.match(privacyPolicy, /Optional discovery-source question/);
assert.match(privacyPolicy, /use it for aggregate marketing attribution and planning/);
assert.match(privacyPolicy, /Answering or skipping does not change the coupon/);
assert.match(privacyPolicy, /We do not send the selected answer to Google Analytics or Meta\./);

for (const page of ["index.html", "menu/index.html", "rewards/index.html", "products-at-home/index.html", "privacy.html", "offer-terms.html"]) {
  const source = pageSources.get(page);
  const ids = [...source.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, `${page} contains duplicate IDs`);
  for (const match of source.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(ids.includes(match[1]), `${page} links to missing anchor #${match[1]}`);
  }
}

const rewardsPage = pageSources.get("rewards/index.html");
for (const source of [homepage,rewardsPage]) {
  assert.ok(source.includes('href="https://spartandrink.com/_rewards/saved" rel="noreferrer">Find my coupons'));
}
assert.ok(productsPage.includes('id="member-savings"'));
for (const source of [homepage.split('data-coupon-result data-coupon-state=')[1], rewardsPage]) {
  const memberLinks = [...source.matchAll(/<a [^>]*href="([^"]*#member-savings[^"]*)"[^>]*>/g)];
  assert.deepEqual(memberLinks.map(link => link[1]), ["/products-at-home/#member-savings"]);
  assert.ok(memberLinks[0][0].includes("noreferrer"));
  assert.ok(source.includes("optional paid VIP membership") || source.includes("optional paid membership"));
}
assert.match(homepage, /href="\/rewards\/"/);
assert.match(await read("sitemap.xml"), /<loc>https:\/\/spartandrink\.com\/rewards\/<\/loc>/);
assert.match(rewardsPage, /<meta name="referrer" content="no-referrer" \/>/);
assert.match(rewardsPage, /id="vip-signup"[^>]+href="\/\?claim=first-drink#first-visit"/);
assert.match(rewardsPage, /id="vip-updates" href="\/#updates"/);
assert.match(rewardsPage, /src="\/rewards\/source\.js/);
assert.doesNotMatch(rewardsPage, /<form\b|<input\b|TEA2OFF/i);
const rewardsSource = await read("rewards/source.js");
function rewardsLinks(search) {
  const links = { "vip-signup": {}, "vip-updates": {} };
  vm.runInNewContext(rewardsSource, {
    URLSearchParams,
    window: { location: { search } },
    document: { getElementById: (id) => links[id] }
  });
  return Object.values(links).map(({ href }) => href);
}
for (const campaign of [
  "utm_source=manychat&utm_medium=instagram_dm&utm_campaign=tea",
  "utm_source=manychat&utm_medium=facebook_dm&utm_campaign=tea",
  "utm_source=store&utm_medium=qr&utm_campaign=counter",
  "utm_source=meta&utm_medium=paid_social&utm_campaign=vip"
]) {
  assert.deepEqual(rewardsLinks("?" + campaign + "&code=ignore&ref=ignore&email=ignore"), [
    "/?claim=first-drink&" + campaign + "#first-visit",
    "/?" + campaign + "#updates"
  ]);
  assert.deepEqual(rewardsLinks("?" + campaign + "&utm_source=duplicate"), [undefined, undefined]);
}
assert.deepEqual(rewardsLinks("?utm_source=manychat&utm_medium=instagram_dm&utm_campaign=other"), [undefined, undefined]);
assert.match(rewardsPage, /id="join-note"/);
for (const search of ["", "?utm_source=store&utm_medium=qr&utm_campaign=counter"]) {
  const handlers = {}, session = new Map(), claim = {};
  const join = { textContent:"Join", addEventListener(type, fn) { handlers[type] = fn; } };
  const help = { textContent:"New guest" }, friend = {};
  const tags = { "vip-signup":join, "vip-updates":{}, "friend-note":friend, "join-note":help };
  const ref = "I" + "b".repeat(32);
  let denied = false;
  vm.runInNewContext(rewardsSource, {
    URLSearchParams,
    window: { location:{search,hash:"#invite=" + ref}, addEventListener(type, fn) { handlers[type] = fn; } },
    document: { getElementById:id => tags[id] },
    sessionStorage: { removeItem:k => session.delete(k), setItem:(k,v) => session.set(k,v) },
    localStorage: { getItem(k) { if (denied) throw Error("blocked"); return claim[k]; } }
  });
  assert.equal(friend.hidden, !!search);
  handlers.click({});
  assert.equal(session.has("spartanFriendClick"), !search);
  claim.spartanCouponClaimed = "true";
  for (const code of ["SN-1234ABCD", "100000", "999999"]) {
    claim.spartanCouponCode = code;
    handlers.pageshow();
    handlers.click({});
    assert.equal(join.textContent, "Show saved coupon");
    assert.equal(join.href, "/?claim=first-drink" + search.replace("?", "&") + "#first-visit");
    assert.equal(friend.hidden, true);
    assert.equal(session.size, 0);
    assert.ok(!JSON.stringify(tags).includes(code));
  }
  for (const code of ["FIRST-VISIT", 123456, "012345", "99999", "1000000", "１２３４５６", "SN-123456"]) {
    claim.spartanCouponCode = code;
    handlers.storage({key:"spartanCouponCode"});
    assert.equal(join.textContent, "Check previous claim");
  }
  denied = true;
  handlers.pageshow();
  assert.equal(join.textContent, "Join");
  assert.equal(help.textContent, "New guest");
}

const schemaSource = homepage.match(
  /<script type="application\/ld\+json">([\s\S]*?)<\/script>/
)?.[1];
assert.ok(schemaSource, "LocalBusiness JSON-LD was not found");
const schema = JSON.parse(schemaSource);
assert.equal(schema["@type"], "LocalBusiness");
assert.equal(schema.telephone, "+1-918-928-9755");
assert.equal(schema.slogan, "Tasty. Healthy. Energy.");
assert.equal(schema.hasMap, "https://www.google.com/maps?cid=1058402923204900530");
assert.equal(schema.hasMenu, "https://spartandrink.com/menu/");
assert.deepEqual(schema.sameAs, [
  "https://www.facebook.com/bixbyspartannutrition/",
  "https://www.instagram.com/bixbyspartannutrition/",
  "https://www.tiktok.com/@spartan_nutrition",
  "https://www.google.com/maps?cid=1058402923204900530"
]);
const structuredData = [...homepage.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .map((match) => JSON.parse(match[1]));
const websiteSchema = structuredData.find((item) => item["@type"] === "WebSite");
assert.ok(websiteSchema, "WebSite JSON-LD was not found");
assert.equal(websiteSchema.name, "Spartan Nutrition");
assert.equal(websiteSchema.url, "https://spartandrink.com/");
assert.equal(websiteSchema.alternateName, "spartandrink.com");
assert.match(homepage, /<title>Spartan Nutrition \| Energy Teas &amp; Protein Shakes in Bixby, OK<\/title>/);
assert.match(homepage, /a Bixby favorite since 2016/);
assert.match(homepage, /A Bixby favorite since 2016/);
assert.match(homepage, /protein shakes and other made-to-order nutrition shakes/);
assert.match(homepage, /Visit Spartan Nutrition in Bixby—at 151st &amp; Memorial\./);
assert.match(homepage, /\(918\) 928-9755/);
assert.match(homepage, /<p class="eyebrow">Featured menu<\/p>/);
assert.match(homepage, /<h2>Megan Moroney Menu<\/h2>/);
assert.doesNotMatch(homepage.split("<!-- SPECIAL_MENU_DATA_START -->")[1].split("<!-- SPECIAL_MENU_DATA_END -->")[0], /Golden Hour|Sunset Squeeze/);
assert.match(homepage, /Your new favorite drink is/);
assert.match(homepage, /Hot or iced energy teas/);
assert.doesNotMatch(homepage, /Bright, cold/);
assert.match(homepage, /small \(16 oz\), medium \(24 oz\) and large \(32 oz\)/);
assert.match(homepage, /served near 151st &amp; Memorial in Bixby/);
assert.match(homepage, /<li data-menu-id="tea-plain-original-tea" [^>]*>Plain Original Tea<\/li>/);
assert.match(homepage, /immunity-support/);
assert.match(homepage, /More than drinks/);
assert.match(homepage, /https:\/\/cash\.app\/\$spartannutritionok/);
assert.match(homepage, /href="\/menu\/"/);
assert.match(homepage, /href="\/products-at-home\/"/);
assert.match(homepage, /class="container visit-map" data-track-view="google_map_view"/);
assert.match(homepage, /google\.com\/maps\/embed\?pb=/);
assert.match(homepage, /loading="lazy"/);
assert.match(homepage, /class="hero-social"/);
assert.match(homepage, /Online availability may differ from the full in-store menu\./);
assert.match(homepage, /locally owned by Jon and Shana Henthorn/);
assert.doesNotMatch(homepage, /Bixby-owned\. Veteran-owned/);
assert.match(homepage, /assets\/shana\.webp/);
assert.equal((homepage.match(/class="review-card"/g) || []).length, 5);
for (const faqQuestion of [
  "What is Spartan Nutrition?",
  "What makes your drinks “healthy”?",
  "Do you have products for specific health and fitness goals?",
  "How much protein is in your shakes?",
  "Are your teas caffeinated?",
  "Can kids have your drinks?",
  "Do you have seasonal or limited-time drinks?",
  "Do you take call-in or online orders?",
  "Can you make custom drinks?",
  "Do you sponsor local events or teams?",
  "Do you offer vegan, dairy-free or gluten-free options?"
]) {
  assert.ok(homepage.includes(faqQuestion), `Original FAQ question was not restored: ${faqQuestion}`);
}
const searchableMenu = homepage.split("<!-- MENU_DATA_START -->")[1].split("<!-- MENU_DATA_END -->")[0];
for (const flavor of [
  "Rainbow Candy",
  "Pineapple Fandango",
  "Açaí Berry",
  "Prickly Pear",
  "Sour Black Cherry"
]) {
  assert.ok(searchableMenu.includes(`>${flavor}</li>`), `Our menu is missing flavor: ${flavor}`);
}

const menu = JSON.parse(await read("data/menu.json"));
assert.equal(menu.specialMenu.eyebrow, "Featured menu");
assert.equal(menu.specialMenu.title, "Megan Moroney Menu");
assert.equal(menu.specialMenu.image, "assets/current-release-menu.webp");
assert.equal(menu.specialMenu.imageWidth, 989);
assert.equal(menu.specialMenu.imageHeight, 1280);
assert.match(menuPage, /<title>Spartan Nutrition Bixby Menu \| Energy Teas &amp; Protein Shakes<\/title>/);
assert.match(menuPage, /name="description"\s+content="[^"]*Bixby[^"]*pickup[^"]*custom drink/);
assert.match(menuPage, /data-track-view="menu_page_permanent_view"/);
assert.match(menuPage, /data-track="current_menu_click"/);
assert.match(menuPage, /data-track="permanent_menu_click"/);
assert.equal(
  (menuPage.match(/href="\/\?claim=first-drink#first-visit"/g) || []).length,
  3,
  "All menu-page offer links must open the existing coupon form directly"
);
assert.doesNotMatch(menuPage, /href="\/#first-visit"/);
assert.match(menuPage, /<p class="eyebrow">Featured menu<\/p>/);
assert.match(menuPage, /<h2>Megan Moroney Menu<\/h2>/);
assert.match(menuPage, /<li data-menu-id="tea-plain-original-tea" [^>]*>Plain Original Tea<\/li>/);
assert.match(menuPage, /href="\/products-at-home\/"/);
for (const page of [homepage, menuPage]) {
  assert.match(page, />Our menu</);
  assert.match(page, />Special menu</);
  assert.match(page, /Most popular tea recipes/);
  assert.match(page, /Most popular shake flavors/);
  assert.match(page, /recipes remain available/);
  assert.doesNotMatch(page, />Permanent menu</);
  assert.doesNotMatch(page, /Availability can change before the next menu/);
}
assert.match(homepage, /the recipes are not limited to that promotion/);

assert.match(productsPage, /<title>At Home: Recipes &amp; Ingredients \| Spartan Nutrition<\/title>/);
assert.match(productsPage, /<h1>Make your Spartan favorites at home\.<\/h1>/);
assert.match(productsPage, /Full-size products for home delivery/);
assert.ok(productsPage.includes('id="find-your-drink"'));
for (const location of ["menu_tea_home", "menu_shake_home"]) {
  assert.ok(menuPage.includes('href="/products-at-home/#find-your-drink" data-track="home_shipping_page_click" data-track-location="' + location + '"'));
}
for (const [id, words] of Object.entries({
  "wedding-cake": ["French Vanilla", "Protein Drink Mix", "White Chocolate"],
  "iced-coffee": ["House Blend", "Mocha", "Caramel Macchiato"],
  "blended-coffee": ["Cafe Mocha Madness", "Dutch Chocolate", "Caramel Mocha", "Dulce de Leche", "different drink", "House Blend", "Caramel Creme", "Pumpkin Spice Latte"],
  tea: ["Herbal Tea Concentrate", "custom tea", "#ask-spartan"]
})) {
  const card = productsPage.split('<details name="favorite" id="' + id + '">')[1]?.split("</details>")[0];
  for (const word of words) assert.ok(card?.includes(word), id + ": missing " + word);
  assert.ok(card.includes('href="https://get-started.herbalife.com/en-us/u/category/all-products" target="_blank" rel="sponsored noopener noreferrer" data-track="home_delivery_click"'));
}
assert.ok(productsPage.includes('id="first-taste"'));
const ingredients = [...productsPage.matchAll(/<a class="ingredient" href="([^"]+)"([^>]+)>([^<]+)<\/a>/g)];
assert.equal(ingredients.length, 72, "66 products plus six repeat links across drink types");
assert.match(productsPage, /data-filter="pdf" aria-pressed="false" hidden/);
assert.equal(new Set(ingredients.map(([, url]) => url)).size, 66);
assert.ok(ingredients.some(([,url]) => url.endsWith("-106k")));
assert.ok(ingredients.some(([,url,attrs]) => url.endsWith("-2121") && attrs.includes('guide_ginger_canister')));
assert.ok(ingredients.some(([,url,attrs]) => url.endsWith("-240k") && attrs.includes('guide_ginger"')));
for (const [, url, attrs] of ingredients) {
  assert.match(url, /^https:\/\/get-started\.herbalife\.com\/en-us\/u\/products\/[a-z0-9-]+$/);
  assert.match(attrs, /target="_blank" rel="sponsored noopener noreferrer" data-track="home_delivery_click" data-track-location="guide_[a-z_]+"/);
}
assert.ok(productsPage.indexOf("One-time purchase") > 0 && productsPage.indexOf("One-time purchase") < productsPage.indexOf('class="ingredient"'));
assert.match(productsPage, /Subscribe &amp; Earn/);
assert.ok(productsPage.includes('href="/rewards/"'));
assert.ok(productsPage.includes('href="tel:+19189289755"'));
// No live forms on this page unless the server explicitly enables a recipe.
const recipeTemplate = productsPage.match(/<template id="recipe-template">([\s\S]*?)<\/template>/)?.[0];
assert.ok(recipeTemplate);
assert.doesNotMatch(productsPage.replace(recipeTemplate, ""), /<form\b/i);
assert.deepEqual(recipeTemplate.match(/<form\b[^>]*>/gi), ['<form id="recipe-form" method="post" action="/_recipes/request">']);
assert.match(recipeTemplate, /type="checkbox" id="recipe-consent"[^>]*required disabled/);
assert.match(recipeTemplate, /<label class="consent-row" hidden>\s*<input type="checkbox" id="recipe-follow" autocomplete="off" disabled \/>/);
assert.match(recipeTemplate, /Optional:<\/strong> I’d like a follow-up email about ingredients and Herbalife VIP\. Limit one per person\./);
assert.doesNotMatch(recipeTemplate, /\bchecked\b|type="tel"|coupon_claim|action="https?:/i);
assert.ok(recipeTemplate.includes(homepage.match(/<label for="email-consent">\s*([^<]+?)\s*<\/label>/)[1]));
const finderScript = await read("assets/recipes.js");
new Function(finderScript);
for (const file of ["assets/recipes.css", "assets/recipes.js", "assets/wellness.js"]) {
  const digest = createHash("sha256").update(await read(file)).digest("hex").slice(0, 12);
  assert.ok(productsPage.includes(`"../${file}?v=${digest}"`), `Update ${file} cache key to ${digest}`);
}
const recipeNext = productsPage.match(/<div id="recipe-next" hidden>([\s\S]*?)<\/div>/)?.[1];
assert.match(recipeNext, /One-time purchase/);
assert.deepEqual([...recipeNext.matchAll(/href="([^"]+)" data-track="product_interest_click" data-track-location="([^"]+)"/g)].map(m=>m.slice(1)), [
  ["#shop-ingredients", "recipe_ingredients"], ["#member-savings", "recipe_vip"]
]);
assert.doesNotMatch(recipeNext, /home_delivery_click|member_savings_click|mailto:/);
assert.doesNotMatch(productsPage.match(/<a [^>]*id="recipe-ask"[^>]*>/)?.[0], /data-track/);
const membership = productsPage.match(/<section [^>]*id="member-savings">([\s\S]*?)<\/section>/)?.[1];
for (const text of ["Spartan VIP · Free", "Herbalife Wellness Rewards · Free", "Optional paid upgrade", "renews automatically", "annual fee", "member_savings_click"]) {
  assert.ok(membership.includes(text), "Membership comparison needs " + text);
}
assert.match(finderScript, /if \(!production\) return;/);
assert.ok(finderScript.includes('followEnabled = manifest.follow === "home-v1"'));
assert.ok(finderScript.includes('if (followEnabled && !follow.disabled && follow.checked) request.follow = "home-v1"'));
assert.doesNotMatch(finderScript, /localStorage|sessionStorage|coupon_claim|fbq\(|console\.|gtag\(/);
const recipeNames = JSON.parse(await read("assets/recipe-names.json"));
// Shared post codes must never point at another recipe after a menu reorder.
const codeTable = await read("assets/recipe-links.json");
const codeDigest = createHash("sha256").update(codeTable).digest("hex").slice(0,12);
assert.ok(finderScript.includes("/assets/recipe-links.json?v=" + codeDigest), "Update the recipe link cache key");
const linksByCode = Object.entries(JSON.parse(codeTable)).sort();
assert.deepEqual(linksByCode.map(([code]) => code), Array.from({length:94}, (_,i) => "R" + (101+i)));
assert.equal(new Set(linksByCode.map(([,id]) => id)).size, 94);
for (const [,id] of linksByCode) assert.ok(recipeNames.some(d => d.id === id && !d.historical), id);
assert.equal(createHash("sha256").update(JSON.stringify(linksByCode)).digest("hex"),
  "2baee538a8b1ac227d912dfa3ec44c2167db5ce6b6de38c2cd22dbfa1545c444", "Verify published code assignments");
assert.ok(homepage.includes('<a href="/products-at-home/">At Home</a>'));
assert.ok(homepage.includes('<article class="action-card" id="at-home">'));
assert.doesNotMatch(productsPage, /recipe-(?:copy|copied|manual|share|url)\b|Copy recipe link|\.pdf\b/i);
assert.doesNotMatch(finderScript, /clipboard|\.pdf\b/i);
assert.match(recipeTemplate, /<input [^>]*type="email"[^>]*required/);
for (const href of ["mailto:bixbynutrition@gmail.com", "tel:+19189289755",
  "https://ig.me/m/bixbyspartannutrition", "https://m.me/bixbyspartannutrition"]) {
  assert.ok(productsPage.split('id="ask-spartan">')[1].split("</div>")[0].includes('href="' + href + '"'));
}
// Social replies stay in the fragment until the first script narrows them
// to a known public recipe code. The tag loader must see only the safe URL.
const recipeBoot = new vm.Script(productsPage.match(/<script>([\s\S]*?)<\/script>/)[1]);
function recipeLanding(suffix, blocked = false) {
  const location = new URL("https://spartandrink.com/products-at-home/" + suffix);
  let seen;
  recipeBoot.runInNewContext({
    URLSearchParams, location, window:{location, addEventListener() {}},
    history:{replaceState(state, _, url) {
      assert.equal(state, null);
      if (blocked) throw Error("URL changes unavailable");
      location.href = new URL(url, location).href;
    }},
    document:{createElement:() => ({}), head:{appendChild() { seen = location.search + location.hash; }}}
  });
  return seen;
}
for (const [code] of linksByCode) {
  assert.equal(recipeLanding("?recipe=choose&via=fb#recipe%3D" + code),
    "?recipe=" + code + "&via=fb#find-your-drink");
  assert.equal(recipeLanding("?recipe=choose&via=ig#recipe=" + code.toLowerCase()),
    "?recipe=" + code + "&via=ig#find-your-drink");
}
for (const reply of ["R100","R195","R101&recipe=R102","R101%20text","%52%31%30%31",""]) {
  assert.equal(recipeLanding("?recipe=choose&via=fb#recipe=" + reply), "?recipe=choose&via=fb#find-your-drink");
}
assert.equal(recipeLanding("?recipe=choose&recipe=choose&via=x#recipe=R101"), "?recipe=choose#find-your-drink");
assert.equal(recipeLanding("?recipe=choose&via=ig#recipe=private", true), undefined);
assert.equal(recipeLanding("?recipe=choose&via=ig#recipe%3D%7B%7Blast_input_text%7D%7D"), "?recipe=choose&via=ig#find-your-drink");
assert.equal(recipeLanding("#member-savings"), "#member-savings");
assert.ok(finderScript.includes('drinks.find(d => d.id === id && hasPDF(d))'));
const namesDigest = createHash("sha256").update(await read("assets/recipe-names.json")).digest("hex").slice(0,12);
assert.ok(finderScript.includes("/assets/recipe-names.json?v=" + namesDigest));
for (const type of ["food","add-in","workout"]) assert.ok(productsPage.includes('data-filter="'+type+'"'));
assert.equal(recipeNames.filter(d=>d.aliases.includes("Mega Tea Kit")).length,112);
assert.equal(recipeNames.filter(d=>d.aliases.includes("Kit add-in")).length,30);
for (const key of ["food-protein-waffle","food-protein-balls","extra-fiber","tea-relax"]) {
  assert.ok(recipeNames.some(d=>d.id===key && !d.historical));
}
assert.ok(recipeNames.filter(d=>d.historical).length >= 103);
assert.ok(recipeNames.filter(d=>!d.historical && d.type!=="Tea packet").length >= 137);
assert.equal(recipeNames.filter(d=>d.type==="Tea packet").length,5);
assert.ok(recipeNames.find(d=>d.id==="tea-plain-ginger-tea").aliases.includes("Sweet Ginger"));
assert.equal(new Set(recipeNames.map(d=>d.id)).size, recipeNames.length);
for (const d of recipeNames) {
  assert.deepEqual(Object.keys(d).sort(), ["aliases", "group", "historical", "id", "name", "type"]);
  assert.match(d.id,/^[a-z0-9-]+$/);
  assert.ok(Array.isArray(d.aliases) && typeof d.historical === "boolean");
}
assert.match(productsPage, /name="description"\s+content="[^"]*home delivery[^"]*Herbalife[^"]*Bixby/);
for (const page of [menuPage, productsPage]) {
  assert.match(page, /href="\/#mega-tea-kits" data-track="mega_tea_kits_view_click"/);
}
assert.match(menuPage, /data-track="first_visit_page_click" data-track-location="menu_header">VIP invite<\/a>/);
assert.match(productsPage, /data-track="first_visit_page_click" [^>]*>In-store VIP<\/a>/);
assert.doesNotMatch(productsPage, /50% off/);
assert.match(productsPage, /data-track="home_delivery_click" data-track-location="member_savings"/);
assert.match(productsPage, /data-track="home_delivery_click"/);
assert.match(productsPage, /data-track="member_savings_click"/);
assert.equal(
  (productsPage.match(/href="\/\?claim=first-drink#first-visit"/g) || []).length,
  1,
  "The shipped-products offer link must open the existing coupon form directly"
);
assert.match(productsPage, /rel="sponsored noopener noreferrer"/);
assert.match(productsPage, /https:\/\/get-started\.herbalife\.com\/en-us\/u\/category\/all-products/);
assert.match(productsPage, /https:\/\/get-started\.herbalife\.com\/en-us\/u\/loyalty/);
assert.match(productsPage, /https:\/\/www\.herbalife\.com\/en-us\/footer\/herbalife-privacy-policy/);
assert.match(productsPage, /Spartan does not pack or ship these orders\./);
assert.doesNotMatch(productsPage, /connect\.facebook\.net|fbq\(/);
// Only the named U.S. Wellness Rewards program can show its fee and tier rates.
assert.doesNotMatch(productsPage.replace(membership, ""), /\$19\.95|\b(?:15|20|25|35)%/);
assert.match(membership, /Herbalife Wellness Rewards VIP · Optional paid upgrade/);
assert.match(membership, /\$19\.95 annual fee/);
assert.match(membership, /15% off/);
assert.match(membership, /Silver is 25% after \$500.*Gold is 35% after \$2,500/);
assert.match(membership, /limited to 20%/);
assert.ok(productsPage.includes('href="#savings-calculator">Savings calculator</a>'));
assert.equal(recipeLanding("?recipe=choose&via=ig#savings-calculator"), "?recipe=choose&via=ig#savings-calculator");
const calculator = await read("assets/wellness.js");
assert.doesNotMatch(calculator, /fetch\(|XMLHttpRequest|sendBeacon|\.cookie|localStorage|sessionStorage|fbq\(|gtag\(|dataLayer|console\./);
{
  // Exercise the shipped calculator, including rounding, the fee and the free
  // plan's own subscription discount. No network or browser state available.
  const ui = new Map();
  const element = () => ({
    value: "",
    addEventListener(name, fn) { this[name] = fn; },
    replaceChildren(...items) { this.textContent = items.map(item => item.textContent).join(" "); }
  });
  for (const id of ["wellness", "order-retail", "order-count", "order-rate", "order-plan", "order-reset", "order-result"]) {
    assert.ok(membership.includes('id="' + id + '"'));
    ui.set(id, element());
  }
  vm.runInNewContext(calculator, { document: { getElementById: id => ui.get(id), createElement: element } });
  function compare(price, n, tier = 15, baseline = 0) {
    for (const [key, value] of Object.entries({retail:price, count:n, plan:baseline, rate:tier})) {
      ui.get("order-" + key).value = String(value);
    }
    ui.get("wellness").input();
    return ui.get("order-result").textContent;
  }
  assert.match(compare(100, 1), /free plan costs \$4\.95 less.*2 orders cover/);
  assert.match(compare(133, 1), /same this year.*One order covers/);
  assert.match(compare(100, 12), /VIP saves you \$160\.05/);
  assert.match(compare(100, 12, 15, 5), /VIP saves you \$100\.05/);
  assert.match(compare(100, 12, 20), /VIP saves you \$220\.05/);
  assert.match(compare(100, 12, 25), /VIP saves you \$280\.05/);
  assert.match(compare(100, 12, 35), /VIP saves you \$400\.05/);
  assert.match(compare(".01", 1), /No additional savings/);
  for (const bad of ["-1", "0", "1.234", "1e2"]) assert.match(compare(bad, 3), /positive dollar amount/);
  for (const bad of ["", "-1", "0", "1.5", "366"]) assert.match(compare("10", bad), /whole number/);
}
assert.doesNotMatch(productsPage, /Sponsor ID/i);
assert.match(privacyPolicy, /External product storefront/);
const megaTeaKits = JSON.parse(await read("data/mega-tea-kits.json"));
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
const selectionCounts = new Map([
  ["build-your-own-flavors", 51],
  ["spartan-favorites", 15],
  ["more-named-recipes", 46]
]);

assert.equal(megaTeaKits.title, "Choose your take-home tea.");
assert.equal(megaTeaKits.toGoTea.title, "$5 To-Go Tea");
assert.equal(megaTeaKits.toGoTea.basePrice, 5);
assert.deepEqual(megaTeaKits.toGoTea.baseChoices, [
  "Chai",
  "Lemon",
  "Peach",
  "Raspberry",
  "Sweet Ginger"
]);
assert.equal(megaTeaKits.toGoTea.optionalLiftoffPrice, 3.25);
assert.equal(megaTeaKits.basePrice, 10.75);
assert.equal(megaTeaKits.orderUrl, "https://cash.app/$spartannutritionok");
assert.deepEqual(megaTeaKits.fixedBase, [
  "Raspberry tea concentrate packet",
  "Original N-R-G tea packet"
]);
assert.equal(megaTeaKits.selectionGroups.length, 3);
for (const group of megaTeaKits.selectionGroups) {
  assert.equal(group.items.length, selectionCounts.get(group.id), `Unexpected item count for ${group.id}`);
  assert.equal(new Set(group.items).size, group.items.length, `Duplicate choices found in ${group.id}`);
}
const allSelections = megaTeaKits.selectionGroups.flatMap((group) => group.items);
assert.equal(allSelections.length, 112);
assert.equal(new Set(allSelections).size, 112, "Mega Tea Kit named/flavor choices must be unique");
const energyTeaGroups = menu.sections.find((section) => section.id === "energy-teas")?.groups;
assert.ok(energyTeaGroups, "Energy tea groups are missing from our menu");
assert.deepEqual(
  energyTeaGroups.find((group) => group.label === "Flavor options")?.items,
  megaTeaKits.selectionGroups.find((group) => group.id === "build-your-own-flavors")?.items,
  "Our menu flavor options and Mega Tea Kit build-your-own flavors must stay synchronized"
);
assert.deepEqual(
  energyTeaGroups.find((group) => group.label === "Most popular tea recipes")?.items,
  megaTeaKits.selectionGroups.find((group) => group.id === "spartan-favorites")?.items,
  "Our menu most-popular tea recipes and Mega Tea Kit Spartan favorites must stay synchronized"
);
assert.equal(
  megaTeaKits.selectionGroups.find((group) => group.id === "more-named-recipes")?.label,
  "Special-menu recipes"
);
assert.equal(megaTeaKits.optionalLiftoffFlavors.length, 8);
assert.equal(new Set(megaTeaKits.optionalLiftoffFlavors).size, 8, "Liftoff flavors must be unique");
assert.equal(megaTeaKits.paidAddIns.length, 30);
assert.equal(new Set(megaTeaKits.paidAddIns.map((item) => item.name)).size, 30, "Paid add-ins must be unique");
for (const addIn of megaTeaKits.paidAddIns) {
  assert.ok(Number.isFinite(addIn.price) && addIn.price > 0, `Invalid price for ${addIn.name}`);
}

const megaTeaKitsBlock = homepage.match(
  /<!-- MEGA_TEA_KITS_DATA_START -->([\s\S]*?)<!-- MEGA_TEA_KITS_DATA_END -->/
)?.[1];
assert.ok(megaTeaKitsBlock, "Generated Mega Tea Kits section was not found");
assert.match(megaTeaKitsBlock, /Tea concentrate choices:/);
assert.match(megaTeaKitsBlock, /<h2 id="mega-tea-kits-title">Choose your take-home tea\.<\/h2>/);
assert.match(megaTeaKitsBlock, /<h3>Mega Tea Kits Sold Here<\/h3>/);
assert.match(megaTeaKitsBlock, /Then choose exactly one of 112 build-your-own or named-tea options\./);
assert.match(megaTeaKitsBlock, /data-track="mega_tea_kit_order_click"/);
assert.match(megaTeaKitsBlock, /data-track="mega_tea_kit_call_click"/);
assert.match(megaTeaKitsBlock, /id="to-go-teas" data-track-view="to_go_tea_view"/);
assert.match(megaTeaKitsBlock, /data-track="to_go_tea_order_click" data-track-location="to_go_tea"/);
assert.match(megaTeaKitsBlock, /data-track="to_go_tea_call_click" data-track-location="to_go_tea"/);
assert.match(megaTeaKitsBlock, /A simple single-serving tea to mix when you’re ready./);
assert.match(homepage, /href="#mega-tea-kits" data-track="mega_tea_kits_view_click"/);
assert.match(homepage, /What comes in a Mega Tea Kit\?/);
assert.match(homepage, /What’s the difference between a To-Go Tea and a Mega Tea Kit\?/);
assert.match(homepage, /Mega Tea Kits for pickup/);
assert.match(homepage, /id="first-visit" data-track-view="first_visit_section_view"/);
assert.match(homepage, /id="updates" data-track-view="updates_view"/);

const getRenderedMegaGroup = (groupId) => {
  const start = megaTeaKitsBlock.indexOf(`data-mega-kit-group="${groupId}"`);
  assert.notEqual(start, -1, `Rendered Mega Tea Kit group missing: ${groupId}`);
  const end = megaTeaKitsBlock.indexOf("</details>", start);
  assert.notEqual(end, -1, `Rendered Mega Tea Kit group was not closed: ${groupId}`);
  return megaTeaKitsBlock.slice(start, end);
};

for (const group of megaTeaKits.selectionGroups) {
  const rendered = getRenderedMegaGroup(group.id);
  assert.equal((rendered.match(/<li>/g) || []).length, group.items.length, `Rendered count differs for ${group.id}`);
  for (const item of group.items) {
    assert.ok(rendered.includes(`<li>${escapeHtml(item)}</li>`), `Rendered ${group.id} is missing ${item}`);
  }
}

const renderedLiftoff = getRenderedMegaGroup("optional-liftoff-flavors");
assert.equal((renderedLiftoff.match(/<li>/g) || []).length, megaTeaKits.optionalLiftoffFlavors.length);
for (const flavor of megaTeaKits.optionalLiftoffFlavors) {
  assert.ok(renderedLiftoff.includes(`<li>${escapeHtml(flavor)}</li>`), `Rendered Liftoff list is missing ${flavor}`);
}

const renderedAddIns = getRenderedMegaGroup("paid-add-ins");
assert.equal((renderedAddIns.match(/<li>/g) || []).length, megaTeaKits.paidAddIns.length);
for (const addIn of megaTeaKits.paidAddIns) {
  const renderedAddIn = `<li><span>${escapeHtml(addIn.name)}</span><strong>+${formatCurrency(addIn.price)}</strong></li>`;
  assert.ok(renderedAddIns.includes(renderedAddIn), `Rendered add-in list is missing ${addIn.name}`);
}

const siteScript = await read("assets/site.js");
new Function(siteScript);
const siteStyles = await read("assets/site.css");
assert.match(siteStyles, /\.release-frame img\s*\{[\s\S]*?height: auto;/);
assert.match(siteStyles, /\.vip-ticket\s*\{\s*width: min\(100%, 25rem\);/);
assert.doesNotMatch(homepage, /assets\/coupon\.webp|first-time guests|first-time customers only/i);
assert.match(homepage, /class="vip-ticket"/);
assert.match(homepage, /class="vip-ticket">\s*<p [^>]*>[^<]*<span data-offer-label>/);
assert.match(homepage, /class="vip-ticket">\s*<p [^>]*>.*?<\/p>\s*<strong data-offer-value><\/strong>/);
assert.match(rewardsPage, /New VIP Join · Email signup/);
const teaCard = rewardsPage.match(/<section aria-labelledby="dm-title">([\s\S]*?)<\/section>/)?.[1] ?? "";
const teaTerms = pageSources.get("offer-terms.html").match(/<h2>Comment TEA:[\s\S]*?<\/ul>/)?.[0] ?? "";
assert.match(teaCard, /Comment TEA · Social offer/);
assert.match(teaCard, /coupon link in our reply[\s\S]*Show my coupon/);
for (const section of [teaCard, teaTerms]) {
  assert.match(section, /ongoing/i);
  assert.match(section, /10 days from your first claim/);
  assert.match(section, /six-digit coupon/);
  assert.match(section, /original message/);
  assert.match(section, /One TEA coupon per person and per U\.S\. mobile number across/);
  assert.match(section, /original terms/);
}
assert.match(rewardsPage, /Comment TEA or NEW YEAR:[\s\S]*Reopen the coupon link/);
assert.match(rewardsPage, /original TEA coupon was the message itself/);
assert.match(homepage, /Coupon code <span data-coupon-code><\/span><\/p>\s*<p class="coupon-validity">Valid until <span data-vip-deadline><\/span><\/p>/);
assert.match(homepage, /<p data-vip-terms>/);
assert.match(homepage, /30 days from signup/);
assert.match(rewardsPage, /30 days from signup/);
assert.match(rewardsPage, /A previous first-drink redemption counts\./);
assert.match(siteStyles, /\.coupon-result \[data-coupon-result-title\]:focus\s*\{[\s\S]*?outline: none;/);
assert.match(siteStyles, /\.coupon-state-notice\s*\{[\s\S]*?font-weight: 900;/);
assert.match(siteStyles, /\.coupon-result\[data-coupon-state="duplicate"\] \.vip-ticket/);
assert.match(siteScript, /isPreviewMode/);
assert.match(siteScript, /window\.gtag\("event", eventName, details\)/);
assert.match(siteScript, /utm_campaign/);
assert.match(siteScript, /mega_tea_kit_options_expand/);
assert.match(siteScript, /data-track-view/);
assert.match(siteScript, /link_location:/);
const metaBlockedList = siteScript.match(/const metaBlockedEvents = new Set\(\[([\s\S]*?)\n  \]\);/)?.[1] || "";
for (const eventName of [
  "discovery_source_saved",
  "home_products_view",
  "home_delivery_click",
  "member_savings_click",
  "home_shipping_page_click",
  "product_interest_click"
]) {
  assert.match(metaBlockedList, new RegExp(`"${eventName}"`), `${eventName} must remain blocked from Meta`);
}
assert.match(siteScript, /typeof window\.fbq === "function" && !metaBlockedEvents\.has\(eventName\)/);
const discoverySourceValues = [
  "google_search",
  "google_maps",
  "facebook",
  "instagram",
  "tiktok",
  "other_social_media",
  "friend_family",
  "drive_by_nearby",
  "community_event_local_group",
  "other"
];
const discoveryFormBlock = homepage.match(
  /<form class="coupon-discovery" id="coupon-discovery-form" data-coupon-discovery hidden>([\s\S]*?)<\/form>/
)?.[1];
assert.ok(discoveryFormBlock, "The initially hidden post-coupon discovery form is missing");
assert.match(discoveryFormBlock, /One quick question—how did you first hear about Spartan\?/);
assert.match(discoveryFormBlock, /Optional—your coupon is already ready\./);
assert.match(discoveryFormBlock, /type="button" data-discovery-skip>No thanks<\/button>/);
assert.match(discoveryFormBlock, /role="status" aria-live="polite" tabindex="-1" data-discovery-status/);
assert.doesNotMatch(discoveryFormBlock, /\b(?:checked|required)\b/, "Discovery must have no default or required answer");
assert.deepEqual(
  [...discoveryFormBlock.matchAll(/name="discovery_source" value="([^"]+)"/g)].map((match) => match[1]),
  discoverySourceValues,
  "The optional discovery question must expose exactly the reviewed ten choices"
);
const scriptDiscoveryValues = siteScript.match(
  /const discoverySources = new Set\(\[([\s\S]*?)\n  \]\);/
)?.[1] || "";
assert.deepEqual(
  [...scriptDiscoveryValues.matchAll(/"([a-z_]+)"/g)].map((match) => match[1]),
  discoverySourceValues,
  "Browser validation and visible discovery choices must stay synchronized"
);
assert.match(siteScript, /const discoveryEndpoint = "\/api\/forms\/discovery"/);
assert.match(siteScript, /const discoveryContractVersion = "spartan-discovery-v1-2026-08-16"/);
assert.match(siteScript, /body: JSON\.stringify\(\{\s*submission_id: submissionId,\s*discovery_source: discoverySource\s*\}\)/);
assert.match(siteScript, /const expectedKeys = \[\s*"discovery_contract_version",\s*"discovery_result",\s*"ok",\s*"record_type",\s*"submission_id"\s*\]/);
assert.match(siteScript, /actualKeys\.length === expectedKeys\.length/);
assert.match(siteScript, /\["saved", "already_saved"\]\.includes\(result\.discovery_result\)/);
assert.match(siteScript, /if \(couponStatus === "success"\) \{[\s\S]*?showDiscoveryPrompt\(submissionId\);[\s\S]*?\n    \}/);
assert.equal(
  (siteScript.match(/showDiscoveryPrompt\(submissionId\);/g) || []).length,
  1,
  "Only a newly confirmed coupon may reveal the discovery question"
);
assert.match(siteScript, /showCouponResult\(rememberedCode, "", "remembered"\)/);
assert.match(siteScript, /couponStatus === "duplicate" \? "duplicate" : "success"/);
assert.match(siteScript, /couponDiscoverySkip\?\.addEventListener\("click", \(\) => \{\s*resetDiscoveryPrompt\(\);/);
assert.match(siteScript, /if \(result\.discovery_result === "saved"\) track\("discovery_source_saved"\);/);
assert.match(siteScript, /couponDiscoveryForm\.removeAttribute\("aria-busy"\);[\s\S]*?couponDiscoveryStatus\?\.focus\(\{ preventScroll: true \}\);/);
assert.match(siteScript, /couponDiscoverySkip\?\.addEventListener\("click", \(\) => \{\s*resetDiscoveryPrompt\(\);\s*couponResultNextAction\?\.focus\(\{ preventScroll: true \}\);/);
assert.doesNotMatch(
  siteScript,
  /track\("discovery_source_saved"\s*,/,
  "Discovery analytics must remain a generic saved event without the selected answer"
);
assert.match(siteScript, /crypto\.randomUUID/);
assert.match(siteScript, /prepareSubmission\(couponForm, "coupon"\)/);
assert.match(siteScript, /returnedSubmissionId === pendingSubmission\.id/);
assert.match(siteScript, /if \(compatible && !existingId && pending\)/);
assert.match(siteScript, /spartan-forms-v3\.1-2026-08-10/);
assert.match(siteScript, /spartan-forms-v3\.2-2026-08-15/);
assert.match(siteScript, /spartan-worker-form-v1-2026-08-15/);
assert.match(siteScript, /const confirmationEndpoint = "\/api\/forms"/);
assert.match(siteScript, /const confirmationTimeoutMs = 30000/);
assert.match(siteScript, /credentials: "omit"/);
assert.match(siteScript, /result\.worker_form_contract_version === expectedWorkerContractVersion/);
assert.match(siteScript, /const formPayloadFieldNames = \[/);
for (const forbiddenWorkerField of ["return_url", "consent_language", "consent_language_version"]) {
  const payloadList = siteScript.match(/const formPayloadFieldNames = \[([\s\S]*?)\n  \];/)?.[1] || "";
  assert.doesNotMatch(payloadList, new RegExp(`"${forbiddenWorkerField}"`));
}
assert.match(siteScript, /analyticsPageLocation/);
assert.match(siteScript, /campaignParameterNames\.forEach/);
assert.match(siteScript, /safe\.searchParams\.set/);
assert.match(siteScript, /const attributionReferrer = \(\) =>/);
assert.match(siteScript, /`\$\{referrer\.origin\}\$\{referrer\.pathname\}`/);
assert.doesNotMatch(siteScript, /referrer:\s*document\.referrer/);
assert.match(siteScript, /couponStatus === "success"/);
assert.match(siteScript, /showCouponResult\(rememberedCode, "", "remembered"\)/);
assert.match(siteScript, /notice: "No new coupon was created\."/);
assert.match(siteScript, /notice: "This is your original saved claim—not a new coupon\."/);
assert.match(siteScript, /couponStatus === "duplicate" \? "duplicate" : "success"/);
assert.match(siteScript, /You already claimed this offer\./);
assert.match(siteScript, /title: "Show before paying\."/);
assert.match(siteScript, /One per person\. Valid only if you haven’t used it\./);
assert.match(siteScript, /updatesResult === "requested"/);
assert.match(siteScript, /updatesResult === "pending"/);
assert.match(siteScript, /updatesResult === "blocked"/);
assert.match(siteScript, /updatesResult === "confirmed"/);
assert.match(siteScript, /email_doi_requested/);
assert.match(siteScript, /email_signup_accepted/);
assert.match(siteScript, /email_confirmation_return/);
assert.doesNotMatch(siteScript, /email_signup_confirmed/);
assert.match(siteScript, /const showUpdatesConfirmation = \(\) =>/);
assert.match(siteScript, /updatesForm\?\.setAttribute\("hidden", ""\)/);
assert.match(siteScript, /updatesConfirmation\?\.removeAttribute\("hidden"\)/);
assert.match(siteScript, /updatesGrid\?\.setAttribute\("data-updates-confirmed", "true"\)/);
assert.match(siteScript, /updatesConfirmation\?\.scrollIntoView\(\{ block: "start", behavior: "instant" \}\)/);
assert.match(siteScript, /updatesConfirmationTitle\?\.focus\(\{ preventScroll: true \}\)/);
assert.match(siteScript, /window\.addEventListener\("load", focusConfirmation, \{ once: true \}\)/);
assert.match(homepage, /data-updates-confirmation[\s\S]*role="region"[\s\S]*aria-labelledby="updates-confirmation-title"[\s\S]*hidden/);
assert.match(homepage, /id="updates-confirmation-title" tabindex="-1" data-updates-confirmation-title/);
assert.match(homepage, /Your Spartan VIP updates subscription is confirmed\./);
assert.match(homepage, /data-track="menu_click" data-track-location="updates_confirmation"/);
assert.match(homepage, /data-track="directions_click"[\s\S]*data-track-location="updates_confirmation"/);
assert.match(siteStyles, /\.updates-confirmation-card/);
assert.match(siteStyles, /\.updates-confirmation-card\[hidden\]\s*\{\s*display: none;/);
assert.match(siteStyles, /\.updates-grid\[data-updates-confirmed="true"\] \.updates-confirmation-card\s*\{\s*order: -1;/);
assert.match(homepage, /Sign up for Spartan VIP updates<\/button>/);
assert.match(homepage, /Check the box and submit to sign up in one step\./);
assert.match(homepage, /<label class="coupon-vip" for="coupon-email-consent">\s*<input id="coupon-email-consent" name="email_consent" type="checkbox" value="yes" autocomplete="off" required \/>/);
assert.match(homepage, /Spartan VIP updates<\/strong> <small>Required<\/small>/);
assert.doesNotMatch(homepage, /No texts\.|Spartan VIP emails/i);
assert.match(homepage, /One coupon per guest\. <a href="offer-terms\.html">Offer Terms<\/a>/);
assert.match(homepage, /type="submit">Sign up &amp; get my coupon<\/button>/);
assert.match(privacyPolicy, /Both forms use the same email list/);
assert.match(privacyPolicy, /you must check the marketing email box/);
assert.match(pageSources.get("offer-terms.html"), /check the email signup box and submit/);
assert.doesNotMatch(homepage + privacyPolicy, /(?:four|4) emails (?:a|per) month/i);
assert.doesNotMatch(homepage, /Send me a confirmation link|use the link in our email to join/);
assert.match(privacyPolicy, /Past coupon claims do not create new permission\./);
assert.match(privacyPolicy, /These forms now use one-step signup\./);
assert.match(privacyPolicy, /Earlier requests that required email confirmation stay subject to that requirement\./);
assert.match(homepage, /id="coupon-result-title" tabindex="-1" data-coupon-result-title/);
assert.match(homepage, /data-coupon-state-notice hidden/);
assert.match(homepage, /data-track="menu_click" data-track-location="coupon_result"/);
assert.match(homepage, /data-track="directions_click" data-track-location="coupon_result"/);
assert.equal(
  (siteScript.match(/callback\(\);/g) || []).length,
  1,
  "Confirmed analytics callback must have only one execution path"
);
assert.match(siteScript, /resultParameterNames\.forEach/);
assert.match(siteScript, /const directCouponRequested = params\.get\("claim"\) === "first-drink"/);
assert.match(siteScript, /cleanUrl\.searchParams\.delete\("claim"\)/);
assert.match(siteScript, /if \(directCouponRequested && couponDialog && !returnMatches\) \{/);
assert.match(siteScript, /openCoupon\(\);/);
assert.match(siteScript, /page_location:/);
assert.doesNotMatch(homepage, /fbq\('track','PageView'\)/);
assert.match(siteScript, /window\.fbq\("track", "PageView"\)/);
assert.ok(
  siteScript.indexOf("window.history.replaceState") < siteScript.indexOf('window.fbq("track", "PageView")'),
  "Meta PageView must run after form-result parameters are removed"
);
assert.ok(
  siteScript.indexOf("window.history.replaceState") < siteScript.indexOf("if (returnMatches && hasCouponResult)"),
  "Native confirmed conversions must be handled after form-result parameters are removed"
);
assert.match(homepage, /\["spartandrink\.com", "www\.spartandrink\.com"\]/);
assert.match(homepage, /G-C3R237CCQ7/);
assert.match(homepage, /googletagmanager\.com\/gtag\/js\?id=G-C3R237CCQ7/);
assert.match(homepage, /send_page_view:\s*false/);
assert.match(homepage, /allow_google_signals:\s*false/);
assert.match(homepage, /allow_ad_personalization_signals:\s*false/);
assert.match(homepage, /ad_storage:\s*"denied"/);
assert.match(homepage, /ad_user_data:\s*"denied"/);
assert.match(homepage, /ad_personalization:\s*"denied"/);
assert.match(homepage, /analytics_storage:\s*"granted"/);
for (const socialOrMapUrl of [
  "https://www.facebook.com/bixbyspartannutrition/",
  "https://www.instagram.com/bixbyspartannutrition/",
  "https://www.tiktok.com/@spartan_nutrition",
  "https://www.google.com/maps?cid=1058402923204900530",
  "https://g.page/r/CbL23NrZM7AOEBE/review",
  "https://maps.apple.com/"
]) {
  assert.ok(homepage.includes(socialOrMapUrl), `Homepage is missing ${socialOrMapUrl}`);
}
assert.match(homepage, /href="#faq"/);
assert.doesNotMatch(homepage, /google\.com\/search\?q=Spartan/);
assert.equal(
  (homepage.match(/googletagmanager\.com\/gtag\/js\?id=G-C3R237CCQ7/g) || []).length,
  1,
  "Homepage must load the GA4 library exactly once"
);
assert.equal(
  (homepage.match(/window\.gtag\("config", "G-C3R237CCQ7"/g) || []).length,
  1,
  "Homepage must configure GA4 exactly once"
);
assert.equal(
  (siteScript.match(/window\.gtag\("event", "page_view"/g) || []).length,
  1,
  "Site script must send exactly one manual GA4 page-view event"
);
assert.ok(
  homepage.indexOf('window.gtag("config", "G-C3R237CCQ7"') < homepage.indexOf("<!-- Meta Pixel"),
  "The production-only Google tag must be initialized before the Meta Pixel block"
);
assert.ok(
  siteScript.indexOf("window.history.replaceState") < siteScript.indexOf('window.gtag("event", "page_view"'),
  "GA4 PageView must run after form-result parameters are removed"
);
assert.doesNotMatch(homepage, /facebook\.com\/tr\?/);
assert.equal((homepage.match(/class="honeypot" aria-hidden="true" inert/g) || []).length, 2);

const serverFiles = (await readdir(path.join(root, "apps-script"), { recursive: true }))
  .filter(name => /\.(?:gs|js)$/i.test(name));
assert.deepEqual(serverFiles, ["Code.gs"], "Review additional Apps Script server files before shipping them");
const appsScriptSource = await read("apps-script/Code.gs");
const squareJourneyPilot = await read("docs/SQUARE-JOURNEY-PILOT.md");
new Function(appsScriptSource);
assert.doesNotMatch(
  appsScriptSource,
  /message:\s*safeBrevoDiagnosticText_/,
  "Provider response messages must not be written to execution logs"
);
const consentLanguage = appsScriptSource.match(
  /const EMAIL_CONSENT_LANGUAGE = '([^']+)'/
)?.[1];
assert.ok(consentLanguage, "Apps Script email-consent language was not found");
const updatesLanguage = "Send me Spartan VIP updates by email, including holiday hours, specials, events, drink recipes and new menu items. I can unsubscribe at any time.";
const vipLanguage = "Yes, email me about Spartan’s holiday hours, specials, events and drink recipes. Unsubscribe anytime.";
for (const [form, id, disclosure] of [
  ["updates", "homepage-updates-v2", updatesLanguage],
  ["coupon", "first-visit-modal-v2", vipLanguage]
]) {
  const block = homepage.split('id="' + form + '-form"')[1]?.split("</form>")[0];
  assert.ok(block?.includes('name="form_id" value="' + id + '"'));
  assert.ok(block.includes('name="consent_language_version" value="email-updates-v2-2026-12-29"'));
  assert.equal(block.match(/name="consent_language"\s+value="([^"]+)"/)?.[1], disclosure);
  assert.equal(block.split(disclosure).length - 1, 2, "Both visible and native disclosure must match");
}

const rows = [
  ["timestamp", "name", "phone", "email", "source_ip"],
  [new Date("2025-08-16T10:10:26Z"), "Historic Lead", "(918) 555-0142", "historic@example.com", ""]
];

const makeSheet = (sheetRows, sheetId = 123456, sheetName = "") => {
  let frozenRows = 0;
  let writeOperationCount = 0;
  const headerFontWeights = [];
  const plainTextColumns = new Set();
  const formulas = [];
  const maxRows = 1000;

  return {
    getName: () => sheetName,
    getSheetId: () => sheetId,
    getMaxRows: () => maxRows,
    getLastColumn: () => Math.max(0, ...sheetRows.map((row) => row.length)),
    getLastRow: () => sheetRows.length,
    getFrozenRows: () => frozenRows,
    setFrozenRows: (count) => { frozenRows = count; writeOperationCount += 1; },
    getRange(row, column, rowCount, columnCount) {
      const range = {
      getValues: () => sheetRows
        .slice(row - 1, row - 1 + rowCount)
        .map((source) => Array.from(
          { length: columnCount },
          (_, index) => source[column - 1 + index] ?? ""
        )),
      setValues: (values) => {
        writeOperationCount += 1;
        values.forEach((valueRow, rowOffset) => {
          valueRow.forEach((value, columnOffset) => {
            sheetRows[row - 1 + rowOffset] ||= [];
            sheetRows[row - 1 + rowOffset][column - 1 + columnOffset] = value;
          });
        });
      },
      getFormulas: () => Array.from(
        { length: rowCount },
        (_, rowOffset) => Array.from(
          { length: columnCount },
          (_, columnOffset) => formulas[row - 1 + rowOffset]?.[column - 1 + columnOffset] || ""
        )
      ),
      getFontWeights: () => Array.from(
        { length: rowCount },
        (_, rowOffset) => Array.from(
          { length: columnCount },
          (_, columnOffset) => row + rowOffset === 1
            ? (headerFontWeights[column - 1 + columnOffset] || "normal")
            : "normal"
        )
      ),
      setFontWeight: (weight) => {
        writeOperationCount += 1;
        if (row === 1) {
          for (let index = 0; index < columnCount; index += 1) {
            headerFontWeights[column - 1 + index] = weight;
          }
        }
        return range;
      },
      getNumberFormats: () => Array.from(
        { length: rowCount },
        () => Array.from(
          { length: columnCount },
          (_, columnOffset) => plainTextColumns.has(column - 1 + columnOffset) ? "@" : "General"
        )
      ),
      setNumberFormat: (format) => {
        writeOperationCount += 1;
        if (row === 1 && rowCount === maxRows && columnCount === 1 && format === "@") {
          plainTextColumns.add(column - 1);
        }
        return range;
      }
    };
      return range;
    },
    appendRow: (row) => sheetRows.push(Array.from(row)),
    __rows: sheetRows,
    __headerFontWeights: headerFontWeights,
    __plainTextColumns: plainTextColumns,
    __formulas: formulas,
    __getWriteOperationCount: () => writeOperationCount
  };
};

const sheet = makeSheet(rows, 123456, "spartan leads");
let activeSheet = sheet;
const ledgerSheets = new Map();
let insertedSheetId = 500000;

const spreadsheet = {
  getSheetByName: (name) => name === "spartan leads" ? activeSheet : (ledgerSheets.get(name) || null),
  getSheets: () => [activeSheet, ...ledgerSheets.values()],
  insertSheet: (name) => {
    if (name === "spartan leads" || ledgerSheets.has(name)) {
      throw new Error(`Sheet already exists: ${name}`);
    }
    const inserted = makeSheet([], ++insertedSheetId, name);
    ledgerSheets.set(name, inserted);
    return inserted;
  }
};

const scriptProperties = {
  SPREADSHEET_ID: "test-id",
  SHEET_NAME: "spartan leads",
  BREVO_SYNC_ENABLED: "false",
  OWNER_NOTIFICATION_ENABLED: "false",
  OWNER_NOTIFICATION_EMAIL: "owner@example.com",
  LEGACY_GET_UNTIL: "2099-09-10T00:00:00.000Z"
};
const brevoRequests = [];
const ownerNotificationMails = [];
const ownerNotificationTriggers = [];
let uuidCounter = 0;
let brevoResponseCode = 201;
let ownerNotificationMailShouldFail = false;
let ownerNotificationMailHook = null;

const context = {
  console: { error: () => {}, log: () => {} },
  Date,
  LockService: {
    getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} })
  },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (key) => scriptProperties[key] ?? null
    })
  },
  SpreadsheetApp: {
    openById: () => spreadsheet,
    getActiveSpreadsheet: () => spreadsheet,
    flush: () => {}
  },
  Utilities: {
    getUuid: () => `${(++uuidCounter).toString(16).padStart(8, "0")}-abcd-4000-8000-000000000000`
  },
  MailApp: {
    getRemainingDailyQuota: () => 100,
    sendEmail: (message) => {
      if (ownerNotificationMailShouldFail) throw new Error("test mail failure");
      ownerNotificationMails.push(message);
      if (ownerNotificationMailHook) ownerNotificationMailHook(message);
    }
  },
  ScriptApp: {
    EventType: { CLOCK: "CLOCK" },
    TriggerSource: { CLOCK: "CLOCK_SOURCE" },
    getProjectTriggers: () => Array.from(ownerNotificationTriggers),
    deleteTrigger: (trigger) => {
      const index = ownerNotificationTriggers.indexOf(trigger);
      if (index >= 0) ownerNotificationTriggers.splice(index, 1);
    },
    newTrigger: (handler) => {
      const trigger = {
        handler,
        minutes: 0,
        getHandlerFunction: () => handler,
        getEventType: () => "CLOCK",
        getTriggerSource: () => "CLOCK_SOURCE",
        timeBased() { return this; },
        everyMinutes(minutes) { this.minutes = minutes; return this; },
        create() { ownerNotificationTriggers.push(this); return this; }
      };
      return trigger;
    }
  },
  HtmlService: {
    createHtmlOutput: (html) => ({ html })
  },
  ContentService: {
    MimeType: { JSON: "json" },
    createTextOutput: (text) => ({ setMimeType: () => ({ text }) })
  },
  UrlFetchApp: {
    fetch: (url, options) => {
      brevoRequests.push({ url, options });
      return {
        getResponseCode: () => brevoResponseCode,
        getContentText: () => brevoResponseCode === 201 ? "{}" : JSON.stringify({ message: "private provider detail" })
      };
    }
  }
};

vm.createContext(context);
const injectedBindings = new Map(Object.entries(context));
vm.runInContext(appsScriptSource, context);
const webHandlers = ["doGet", "doPost"];
const publicDeclarations = Array.from(
  appsScriptSource.matchAll(/^(?:async\s+)?function\s+([\w$]+)\s*\(/gm), match => match[1]
).filter(name => !name.endsWith("_"));
assert.deepEqual(publicDeclarations.sort(), webHandlers, "Only one declaration per web handler is allowed");
// Function declarations and var assignments appear on the VM global object.
// Top-level const/let aliases do not; check those bindings separately.
const publicFunctions = Object.getOwnPropertyNames(context).filter(name =>
  context[name] !== injectedBindings.get(name) && typeof context[name] === "function" && !name.endsWith("_")
);
for (const [, name] of appsScriptSource.matchAll(/^(?:const|let|class)\s+([\w$]+)/gm)) {
  if (!name.endsWith("_") && vm.runInContext(`typeof ${name}`, context) === "function") {
    publicFunctions.push(name);
  }
}
assert.deepEqual(publicFunctions.sort(), webHandlers, "Only the two web handlers may be public Apps Script functions");

const documentedLedgerHeaders = (sheetName) => {
  const headingIndex = squareJourneyPilot.indexOf(`### \`${sheetName}\``);
  assert.notEqual(headingIndex, -1, `${sheetName} is missing from the Square journey pilot`);
  const block = squareJourneyPilot.slice(headingIndex).match(/```text\n([\s\S]*?)\n```/);
  assert.ok(block, `${sheetName} header block is missing from the Square journey pilot`);
  return block[1].trim().split("\n");
};
const ledgerSpecs = JSON.parse(vm.runInContext(
  "JSON.stringify(JOURNEY_LEDGER_SHEET_SPECS)",
  context
));
assert.deepEqual(
  ledgerSpecs.map((spec) => spec.name),
  ["Identity Links", "Journey Events"]
);
ledgerSpecs.forEach((spec) => {
  assert.deepEqual(
    spec.headers,
    documentedLedgerHeaders(spec.name),
    `${spec.name} Apps Script headers must exactly match the reviewed pilot schema`
  );
});

const leadRowsBeforeLedgerSetup = structuredClone(rows);
const leadWritesBeforeLedgerSetup = sheet.__getWriteOperationCount();
const missingLedgerDiagnostic = JSON.parse(JSON.stringify(context.diagnoseJourneyLedgerSetup_()));
assert.equal(missingLedgerDiagnostic.ready, false);
assert.equal(missingLedgerDiagnostic.read_only, true);
assert.deepEqual(
  missingLedgerDiagnostic.sheets.map((ledgerSheet) => ledgerSheet.state),
  ["missing", "missing"]
);
assert.equal(ledgerSheets.size, 0, "Read-only diagnosis must not create ledger tabs");
assert.equal(
  sheet.__getWriteOperationCount(),
  leadWritesBeforeLedgerSetup,
  "Read-only diagnosis must not write or format the lead tab"
);
const firstLedgerSetup = JSON.parse(JSON.stringify(context.setupJourneyLedgerSheets_()));
assert.equal(firstLedgerSetup.ready, true);
assert.equal(firstLedgerSetup.created_count, 2);
assert.equal(firstLedgerSetup.initialized_count, 0);
assert.equal(firstLedgerSetup.verified_count, 0);
assert.equal(firstLedgerSetup.writes_to_lead_sheet, 0);
assert.equal(firstLedgerSetup.journey_rows_appended, 0);
assert.deepEqual(rows, leadRowsBeforeLedgerSetup, "Ledger setup must not edit the existing lead tab");
assert.equal(
  sheet.__getWriteOperationCount(),
  leadWritesBeforeLedgerSetup,
  "Ledger setup must not write or format the existing lead tab"
);
ledgerSpecs.forEach((spec) => {
  const ledgerSheet = ledgerSheets.get(spec.name);
  assert.ok(ledgerSheet, `${spec.name} must be created`);
  assert.deepEqual(ledgerSheet.__rows, [spec.headers], `${spec.name} must contain only its exact header row`);
  assert.equal(ledgerSheet.getFrozenRows(), 1, `${spec.name} must freeze exactly one header row`);
  assert.deepEqual(
    ledgerSheet.__headerFontWeights.slice(0, spec.headers.length),
    Array(spec.headers.length).fill("bold"),
    `${spec.name} header row must be bold`
  );
  spec.plainTextHeaders.forEach((header) => {
    assert.ok(
      ledgerSheet.__plainTextColumns.has(spec.headers.indexOf(header)),
      `${spec.name}.${header} must be formatted as plain text`
    );
  });
});

const ledgerRowsBeforeRepeat = new Map(
  Array.from(ledgerSheets, ([name, ledgerSheet]) => [name, structuredClone(ledgerSheet.__rows)])
);
const ledgerWriteCountsBeforeDiagnostic = new Map(
  Array.from(ledgerSheets, ([name, ledgerSheet]) => [name, ledgerSheet.__getWriteOperationCount()])
);
const ledgerDiagnostic = JSON.parse(JSON.stringify(context.diagnoseJourneyLedgerSetup_()));
assert.equal(ledgerDiagnostic.ready, true);
assert.equal(ledgerDiagnostic.read_only, true);
ledgerSpecs.forEach((spec) => {
  assert.equal(
    ledgerSheets.get(spec.name).__getWriteOperationCount(),
    ledgerWriteCountsBeforeDiagnostic.get(spec.name),
    `${spec.name} diagnosis must perform zero writes`
  );
});
const repeatedLedgerSetup = JSON.parse(JSON.stringify(context.setupJourneyLedgerSheets_()));
assert.equal(repeatedLedgerSetup.created_count, 0);
assert.equal(repeatedLedgerSetup.initialized_count, 0);
assert.equal(repeatedLedgerSetup.verified_count, 2);
assert.equal(repeatedLedgerSetup.header_write_count, 0);
assert.equal(repeatedLedgerSetup.format_change_count, 0);
assert.equal(repeatedLedgerSetup.write_operation_count, 0);
assert.equal(repeatedLedgerSetup.protection_change_count, 0);
ledgerSpecs.forEach((spec) => {
  assert.deepEqual(
    ledgerSheets.get(spec.name).__rows,
    ledgerRowsBeforeRepeat.get(spec.name),
    `${spec.name} setup must be idempotent`
  );
  assert.equal(
    ledgerSheets.get(spec.name).__getWriteOperationCount(),
    ledgerWriteCountsBeforeDiagnostic.get(spec.name),
    `${spec.name} repeated setup must perform zero writes or format calls`
  );
});
assert.deepEqual(rows, leadRowsBeforeLedgerSetup, "Repeated ledger setup must not edit the lead tab");
assert.equal(sheet.__getWriteOperationCount(), leadWritesBeforeLedgerSetup);

ledgerSheets.delete("Identity Links");
ledgerSheets.set(
  "Journey Events",
  makeSheet([["wrong_header"]], 500099, "Journey Events")
);
assert.throws(
  () => context.setupJourneyLedgerSheets_(),
  /Journey ledger preflight failed: Journey Events \(header mismatch\)/,
  "A nonblank ledger header mismatch must fail instead of being overwritten"
);
assert.equal(
  ledgerSheets.has("Identity Links"),
  false,
  "Both ledger tabs must pass preflight before a missing tab is created"
);
assert.deepEqual(
  ledgerSheets.get("Journey Events").__rows,
  [["wrong_header"]],
  "A mismatched existing ledger tab must not be overwritten"
);
assert.deepEqual(rows, leadRowsBeforeLedgerSetup, "Mismatch failure must not edit the lead tab");

const expectLedgerPreflightFailure = (sheetName, testSheet, pattern) => {
  ledgerSheets.clear();
  ledgerSheets.set(sheetName, testSheet);
  assert.throws(() => context.setupJourneyLedgerSheets_(), pattern);
  assert.equal(ledgerSheets.size, 1, "Rejected preflight must not partially create another ledger tab");
  assert.deepEqual(rows, leadRowsBeforeLedgerSetup, "Rejected preflight must not edit the lead tab");
  assert.equal(sheet.__getWriteOperationCount(), leadWritesBeforeLedgerSetup);
};

expectLedgerPreflightFailure(
  "identity links",
  makeSheet([], 500100, "identity links"),
  /Identity Links \(case-insensitive tab-name conflict\)/
);

expectLedgerPreflightFailure(
  "Identity Links ",
  makeSheet([], 500105, "Identity Links "),
  /Identity Links \(case-insensitive tab-name conflict\)/
);

const duplicateIdentityHeaders = Array.from(ledgerSpecs[0].headers);
duplicateIdentityHeaders[1] = duplicateIdentityHeaders[0];
expectLedgerPreflightFailure(
  "Identity Links",
  makeSheet([duplicateIdentityHeaders], 500101, "Identity Links"),
  /Identity Links \(duplicate header found\)/
);

const reorderedIdentityHeaders = Array.from(ledgerSpecs[0].headers);
[reorderedIdentityHeaders[0], reorderedIdentityHeaders[1]] = [
  reorderedIdentityHeaders[1],
  reorderedIdentityHeaders[0]
];
expectLedgerPreflightFailure(
  "Identity Links",
  makeSheet([reorderedIdentityHeaders], 500102, "Identity Links"),
  /Identity Links \(header mismatch\)/
);

const formulaIdentitySheet = makeSheet([Array.from(ledgerSpecs[0].headers)], 500103, "Identity Links");
formulaIdentitySheet.__formulas[0] = ["=\"identity_link_id\""];
expectLedgerPreflightFailure(
  "Identity Links",
  formulaIdentitySheet,
  /Identity Links \(formula found in ledger tab\)/
);

expectLedgerPreflightFailure(
  "Identity Links",
  makeSheet(
    [Array.from(ledgerSpecs[0].headers), ["unexpected-data"]],
    500104,
    "Identity Links"
  ),
  /Identity Links \(ledger tab contains data rows\)/
);

ledgerSheets.clear();
ledgerSpecs.forEach((spec, index) => {
  ledgerSheets.set(spec.name, makeSheet([], 500110 + index, spec.name));
});
const initializedBlankLedgers = JSON.parse(JSON.stringify(context.setupJourneyLedgerSheets_()));
assert.equal(initializedBlankLedgers.created_count, 0);
assert.equal(initializedBlankLedgers.initialized_count, 2);
ledgerSpecs.forEach((spec) => {
  assert.deepEqual(ledgerSheets.get(spec.name).__rows, [spec.headers]);
});
assert.deepEqual(rows, leadRowsBeforeLedgerSetup, "Blank-tab initialization must not edit the lead tab");

const submit = (parameters) => context.doPost({
  parameter: {
    return_url: "http://127.0.0.1:4173/#first-visit",
    form_id: "automated-test",
    source_page: "local-test",
    ...parameters
  }
});

const indexOf = (header) => rows[0].indexOf(header);

const historicCountBefore = rows.length;
const historicRepeatResponse = submit({
  record_type: "coupon_claim",
  submission_id: "validation-historic-repeat",
  name: "Historic Lead",
  phone: "918-555-0142",
  email: "historic@example.com"
});
assert.equal(rows.length, historicCountBefore);
assert.match(historicRepeatResponse.html, /coupon=duplicate/);
assert.match(historicRepeatResponse.html, /code=FIRST-VISIT/);

const historicConsentResponse = submit({
  record_type: "coupon_claim",
  submission_id: "validation-historic-consent",
  name: "Historic Lead",
  phone: "918-555-0142",
  email: "historic@example.com",
  email_consent: "yes"
});
assert.equal(rows.length, historicCountBefore + 1);
assert.match(historicConsentResponse.html, /coupon=duplicate/);
assert.match(historicConsentResponse.html, /updates=pending/);
assert.equal(rows.at(-1)[indexOf("email_consent_status")], "granted");
assert.equal(rows.at(-1)[indexOf("email_provider_sync_status")], "not_configured");

const p1Parameters = {
  record_type: "coupon_claim",
  submission_id: "validation-p1",
  name: "= Test",
  phone: "918-555-0101",
  email: "coupon@example.com"
};
const p1Response = submit(p1Parameters);
assert.match(p1Response.html, /coupon=success/);
assert.match(p1Response.html, /Spartan VIP · 50% off one prepared drink/);
assert.match(p1Response.html, /30 days from signup/);
assert.doesNotMatch(p1Response.html, /New customers only/);
assert.match(p1Response.html, /target="_top"/);
assert.doesNotMatch(p1Response.html, /<script/i);
assert.doesNotMatch(p1Response.html, /http-equiv/i);
assert.equal(rows.at(-1)[indexOf("email_consent_status")], "not_requested");
assert.equal(rows.at(-1)[indexOf("sms_consent_status")], "not_requested");
assert.equal(rows.at(-1)[indexOf("name")], "'= Test");
assert.equal(rows.at(-1)[indexOf("coupon_redemption_status")], "not_recorded");
assert.equal(rows.at(-1)[indexOf("submission_method")], "website_post");
assert.equal(rows.at(-1)[indexOf("submission_id")], "validation-p1");
assert.equal(rows.at(-1)[indexOf("handler_version")], "spartan-forms-v3.2-2026-08-15");
assert.equal(rows.at(-1)[indexOf("owner_notification_status")], "pending");
assert.deepEqual(rows[0].slice(0, 5), ["timestamp", "name", "phone", "email", "source_ip"]);
assert.equal(rows[0].length, 41);
const discoveryHeaders = [
  "discovery_source",
  "discovery_source_question_version",
  "discovery_source_form_id",
  "discovery_source_recorded_at"
];
assert.deepEqual(rows[0].slice(-4), discoveryHeaders);

const discoveryWriteBlock = appsScriptSource.match(
  /updateRecordFields_\(sheet, headers, target\.rowNumber, \{([\s\S]*?)\n    \}\);/
)?.[1] || "";
assert.ok(discoveryWriteBlock, "Discovery evidence write block is missing");
assert.ok(
  discoveryWriteBlock.indexOf("discovery_source_recorded_at")
    < discoveryWriteBlock.indexOf("discovery_source: discoverySource"),
  "Discovery source must remain the final idempotency-sentinel write"
);

const p1Row = rows.at(-1);
const p1RowBeforeDiscovery = Array.from(p1Row);
const rowCountBeforeDiscovery = rows.length;
const providerRequestCountBeforeDiscovery = brevoRequests.length;
const ownerMailCountBeforeDiscovery = ownerNotificationMails.length;
const savedDiscovery = context.processDiscoverySource_({
  submission_id: "validation-p1",
  discovery_source: "google_search"
});
assert.equal(savedDiscovery.submissionId, "validation-p1");
assert.equal(savedDiscovery.discoveryResult, "saved");
assert.equal(rows.length, rowCountBeforeDiscovery, "A discovery answer must update the coupon row, not append a row");
assert.equal(p1Row[indexOf("discovery_source")], "google_search");
assert.equal(
  p1Row[indexOf("discovery_source_question_version")],
  "spartan-discovery-source-question-v1-2026-08-16"
);
assert.equal(p1Row[indexOf("discovery_source_form_id")], "post-coupon-discovery-v1");
assert.ok(p1Row[indexOf("discovery_source_recorded_at")] instanceof Date);
for (const header of rows[0]) {
  if (discoveryHeaders.includes(header)) continue;
  assert.deepEqual(
    p1Row[indexOf(header)],
    p1RowBeforeDiscovery[indexOf(header)],
    `Discovery must not mutate ${header}`
  );
}
assert.equal(brevoRequests.length, providerRequestCountBeforeDiscovery, "Discovery must not call Brevo");
assert.equal(ownerNotificationMails.length, ownerMailCountBeforeDiscovery, "Discovery must not send an owner alert");

// Simulate a failure after evidence cells were written but before the source
// sentinel. The retry must finish the same row rather than treating it as done.
p1Row[indexOf("discovery_source")] = "";
p1Row[indexOf("discovery_source_question_version")] = "spartan-discovery-source-question-v1-2026-08-16";
p1Row[indexOf("discovery_source_form_id")] = "post-coupon-discovery-v1";
p1Row[indexOf("discovery_source_recorded_at")] = new Date("2026-08-16T12:00:00Z");
const completedPartialDiscovery = context.processDiscoverySource_({
  submission_id: "validation-p1",
  discovery_source: "google_search"
});
assert.equal(completedPartialDiscovery.discoveryResult, "saved");
assert.equal(p1Row[indexOf("discovery_source")], "google_search");

const p1RowAfterFirstDiscovery = Array.from(p1Row);
const repeatedDiscovery = context.processDiscoverySource_({
  submission_id: "validation-p1",
  discovery_source: "instagram"
});
assert.equal(repeatedDiscovery.discoveryResult, "already_saved");
assert.deepEqual(p1Row, p1RowAfterFirstDiscovery, "The first discovery answer must win on every retry");
assert.throws(
  () => context.processDiscoverySource_({
    submission_id: "validation-p1",
    discovery_source: "not_a_reviewed_source"
  }),
  /Invalid discovery source/
);
assert.throws(
  () => context.processDiscoverySource_({
    submission_id: "validation-unknown-coupon",
    discovery_source: "google_maps"
  }),
  /Eligible coupon claim not found/
);
assert.throws(
  () => context.processDiscoverySource_({
    submission_id: "validation-historic-consent",
    discovery_source: "friend_family"
  }),
  /Eligible coupon claim not found/,
  "A repeat/historic coupon row must not become eligible for the new-only question"
);
assert.equal(rows.length, rowCountBeforeDiscovery);
assert.deepEqual(p1Row, p1RowAfterFirstDiscovery);

const countBeforeP1Retry = rows.length;
const p1Retry = submit(p1Parameters);
assert.equal(rows.length, countBeforeP1Retry);
assert.match(p1Retry.html, /coupon=duplicate/);

const collisionResponse = submit({
  ...p1Parameters,
  name: "Different Person",
  phone: "918-555-0198",
  email: "collision@example.com"
});
assert.equal(rows.length, countBeforeP1Retry);
assert.match(collisionResponse.html, /We could not save that form/);

const consentCollisionResponse = submit({
  ...p1Parameters,
  email_consent: "yes"
});
assert.equal(rows.length, countBeforeP1Retry);
assert.match(consentCollisionResponse.html, /We could not save that form/);

const repeatContactResponse = submit({
  ...p1Parameters,
  submission_id: "validation-p3"
});
assert.equal(rows.length, countBeforeP1Retry);
assert.match(repeatContactResponse.html, /coupon=duplicate/);

const optedInResponse = submit({
  record_type: "coupon_claim",
  submission_id: "validation-p4",
  name: "Opted In",
  phone: "918-555-0102",
  email: "opted-in@example.com",
  email_consent: "yes"
});
assert.match(optedInResponse.html, /coupon=success/);
assert.match(optedInResponse.html, /updates=pending/);
assert.match(optedInResponse.html, /confirmation email was not sent yet/);
assert.equal(rows.at(-1)[indexOf("email_consent_status")], "granted");
assert.equal(rows.at(-1)[indexOf("opt_out_status")], "not_opted_out");
assert.match(rows.at(-1)[indexOf("consent_language")], /1–4 emails per month/);
assert.equal(rows.at(-1)[indexOf("email_provider_sync_status")], "not_configured");

const countBeforeRejectedSignup = rows.length;
const rejected = submit({
  record_type: "email_signup",
  submission_id: "validation-e1",
  name: "No Permission",
  email: "no-permission@example.com"
});
assert.equal(rows.length, countBeforeRejectedSignup);
assert.match(rejected.html, /We could not save that form/);

const subscriberParameters = {
  record_type: "email_signup",
  submission_id: "validation-e2",
  name: "Subscriber",
  email: "subscriber@example.com",
  email_consent: "yes",
  referrer: "https://example.com/community",
  utm_source: "google",
  utm_campaign: "bixby-summer"
};
const subscriberResponse = submit(subscriberParameters);
assert.match(subscriberResponse.html, /updates=pending/);
assert.equal(rows.at(-1)[indexOf("record_type")], "email_signup");
assert.equal(rows.at(-1)[indexOf("tags")], "email_updates,website_signup");
assert.equal(rows.at(-1)[indexOf("referrer")], "https://example.com/community");
assert.equal(rows.at(-1)[indexOf("utm_source")], "google");
assert.equal(rows.at(-1)[indexOf("utm_campaign")], "bixby-summer");

const countBeforeSignupRetries = rows.length;
assert.match(submit(subscriberParameters).html, /updates=pending/);
assert.equal(rows.length, countBeforeSignupRetries);
assert.match(submit({ ...subscriberParameters, submission_id: "validation-e4" }).html, /updates=pending/);
assert.equal(rows.length, countBeforeSignupRetries + 1);

const optOutValues = {
  timestamp: new Date("2026-08-10T12:00:00Z"),
  name: "Subscriber",
  email: "subscriber@example.com",
  submission_id: "validation-opt-out",
  record_type: "email_signup",
  email_consent_status: "revoked",
  consent_language_version: "email-updates-v1-2026-07-31",
  opt_out_status: "opted_out",
  handler_version: "spartan-forms-v3.2-2026-08-15"
};
rows.push(rows[0].map((header) => optOutValues[header] ?? ""));
const blockedReplayCountBefore = rows.length;
const blockedReplayResponse = submit(subscriberParameters);
assert.match(blockedReplayResponse.html, /updates=blocked/);
assert.equal(rows.length, blockedReplayCountBefore);
const regrantCountBefore = rows.length;
const regrantResponse = submit({
  record_type: "email_signup",
  submission_id: "validation-e5-regrant",
  name: "Subscriber",
  email: "subscriber@example.com",
  email_consent: "yes"
});
assert.equal(rows.length, regrantCountBefore + 1);
assert.match(regrantResponse.html, /updates=pending/);
assert.equal(rows.at(-1)[indexOf("email_consent_status")], "granted");
assert.equal(rows.at(-1)[indexOf("opt_out_status")], "not_opted_out");

const countBeforeSubscriberCoupon = rows.length;
const subscriberCouponResponse = submit({
  record_type: "coupon_claim",
  submission_id: "validation-subscriber-coupon",
  name: "Subscriber",
  phone: "918-555-0103",
  email: "subscriber@example.com",
  email_consent: "yes"
});
assert.equal(rows.length, countBeforeSubscriberCoupon + 1);
assert.match(subscriberCouponResponse.html, /coupon=success/);
assert.match(subscriberCouponResponse.html, /updates=pending/);
assert.equal(rows.at(-1)[indexOf("record_type")], "coupon_claim");
assert.equal(rows.at(-1)[indexOf("email_consent_status")], "granted");
assert.equal(rows.at(-1)[indexOf("email_provider_sync_status")], "not_configured");

const legacyCountBefore = rows.length;
const legacyResponse = context.doGet({
  parameter: {
    name: "Legacy Compatibility Test",
    phone: "918-555-0199",
    email: "legacy@example.com"
  }
});
assert.equal(rows.length, legacyCountBefore + 1);
assert.equal(rows.at(-1)[indexOf("record_type")], "coupon_claim");
assert.equal(rows.at(-1)[indexOf("email_consent_status")], "not_requested");
assert.equal(rows.at(-1)[indexOf("sms_consent_status")], "not_requested");
assert.equal(rows.at(-1)[indexOf("submission_method")], "legacy_get");
assert.match(rows.at(-1)[indexOf("tags")], /legacy_get/);
const legacyPayload = JSON.parse(legacyResponse.text);
assert.equal(legacyPayload.ok, true);
assert.equal(legacyPayload.coupon_result, "success");

const legacyRepeatCount = rows.length;
const legacyRepeat = context.doGet({
  parameter: {
    name: "Legacy Compatibility Test",
    phone: "918-555-0199",
    email: "legacy@example.com"
  }
});
assert.equal(rows.length, legacyRepeatCount);
assert.equal(JSON.parse(legacyRepeat.text).coupon_result, "duplicate");

const healthResponse = context.doGet({ parameter: {} });
assert.deepEqual(JSON.parse(healthResponse.text), {
  ok: true,
  service: "spartan-website-forms",
  handler_version: "spartan-forms-v3.2-2026-08-15",
  form_contract_version: "spartan-form-contract-v3-2026-08-10",
  worker_form_contract_version: "spartan-worker-form-v1-2026-08-15",
  discovery_contract_version: "spartan-discovery-contract-v1-2026-08-16",
  worker_json_configured: false,
  owner_notification_version: "spartan-owner-notifications-v1-2026-08-16",
  owner_notifications_configured: false,
  consent_version: "email-updates-v1-2026-07-31",
  legacy_get_compatibility: true,
  legacy_get_state: "enabled",
  legacy_get_until: "2099-09-10T00:00:00.000Z",
  supported_record_types: ["coupon_claim", "email_signup", "discovery_source"]
});

scriptProperties.LEGACY_GET_UNTIL = "2020-01-01T00:00:00.000Z";
const expiredLegacyCount = rows.length;
const expiredLegacyResponse = context.doGet({
  parameter: {
    name: "Expired Legacy Form",
    phone: "918-555-0188",
    email: "expired-legacy@example.com"
  }
});
assert.equal(rows.length, expiredLegacyCount);
assert.deepEqual(JSON.parse(expiredLegacyResponse.text), {
  ok: false,
  message: "The form was not saved."
});
const expiredHealthPayload = JSON.parse(context.doGet({ parameter: {} }).text);
assert.equal(expiredHealthPayload.legacy_get_compatibility, false);
assert.equal(expiredHealthPayload.legacy_get_state, "expired");
scriptProperties.LEGACY_GET_UNTIL = "2099-09-10T00:00:00.000Z";

const honeypotCount = rows.length;
const filteredResponse = submit({
  record_type: "coupon_claim",
  submission_id: "validation-b1",
  name: "Bot",
  phone: "918-555-0111",
  email: "bot@example.com",
  company: "Spam Company"
});
assert.equal(rows.length, honeypotCount);
assert.match(filteredResponse.html, /filtered=success/);
assert.doesNotMatch(filteredResponse.html, /coupon=/);

const invalidReturnResponse = context.doPost({
  parameter: {
    return_url: "https://example.com/",
    record_type: "coupon_claim",
    submission_id: "validation-u1",
    name: "Bot",
    phone: "918-555-0112",
    email: "bot2@example.com",
    company: "Spam Company"
  }
});
assert.equal(rows.length, honeypotCount);
assert.match(invalidReturnResponse.html, /href="https:\/\/spartandrink\.com\/\?/);

const storageCountBefore = rows.length;
delete scriptProperties.SPREADSHEET_ID;
assert.match(submit({
  record_type: "email_signup",
  submission_id: "validation-storage-id",
  name: "Missing Storage ID",
  email: "missing-id@example.com",
  email_consent: "yes"
}).html, /We could not save that form/);
assert.equal(rows.length, storageCountBefore);
scriptProperties.SPREADSHEET_ID = "test-id";

delete scriptProperties.SHEET_NAME;
assert.match(submit({
  record_type: "email_signup",
  submission_id: "validation-storage-name",
  name: "Missing Sheet Name",
  email: "missing-name@example.com",
  email_consent: "yes"
}).html, /We could not save that form/);
assert.equal(rows.length, storageCountBefore);
scriptProperties.SHEET_NAME = "spartan leads";

scriptProperties.SHEET_NAME = "wrong tab";
assert.match(submit({
  record_type: "email_signup",
  submission_id: "validation-storage-tab",
  name: "Wrong Sheet Tab",
  email: "wrong-tab@example.com",
  email_consent: "yes"
}).html, /We could not save that form/);
assert.equal(rows.length, storageCountBefore);
scriptProperties.SHEET_NAME = "spartan leads";

const originalFirstHeader = rows[0][0];
rows[0][0] = "wrong_timestamp_header";
assert.match(submit({
  record_type: "email_signup",
  submission_id: "validation-storage-schema",
  name: "Wrong Sheet Schema",
  email: "wrong-schema@example.com",
  email_consent: "yes"
}).html, /We could not save that form/);
assert.equal(rows.length, storageCountBefore);
rows[0][0] = originalFirstHeader;

const customRows = [["timestamp", "name", "phone", "email", "source_ip", "owner_note"]];
const customHeaders = context.ensureHeaders_(makeSheet(customRows));
assert.deepEqual(customRows[0].slice(0, 6), ["timestamp", "name", "phone", "email", "source_ip", "owner_note"]);
assert.equal(Array.from(customHeaders).length, 42);
assert.deepEqual(customRows[0].slice(-4), discoveryHeaders);
assert.ok(customRows[0].indexOf("owner_notification_sent_at") < customRows[0].indexOf("discovery_source"));

const notificationRows = [["timestamp", "name", "phone", "email", "source_ip"]];
const notificationSheet = makeSheet(notificationRows, 24680);
activeSheet = notificationSheet;
scriptProperties.OWNER_NOTIFICATION_ENABLED = "true";
assert.equal(context.authorizeOwnerNotificationMailAccess_().message_sent, false);
assert.equal(ownerNotificationMails.length, 0);

scriptProperties.SHEET_NAME = "missing tab";
const missingSheetDiagnostic = context.diagnoseOwnerNotifications_();
assert.equal(missingSheetDiagnostic.properties_complete, true);
assert.equal(missingSheetDiagnostic.sheet_tab_found, false);
assert.equal(missingSheetDiagnostic.configuration_valid, false);
assert.equal(missingSheetDiagnostic.sheet_resolution, "sheet_not_found");
assert.equal(missingSheetDiagnostic.sheet_url, "");
assert.equal(missingSheetDiagnostic.queue, null);
assert.throws(
  () => context.processPendingOwnerNotifications_(),
  /Script Properties are invalid/
);
assert.throws(
  () => context.installOwnerNotificationTrigger_(),
  /Script Properties must be complete and enabled/
);
scriptProperties.SHEET_NAME = "spartan leads";

const configuredDiagnostic = context.diagnoseOwnerNotifications_();
assert.equal(configuredDiagnostic.delivery_enabled, true);
assert.equal(configuredDiagnostic.properties_complete, true);
assert.equal(configuredDiagnostic.sheet_tab_found, true);
assert.equal(configuredDiagnostic.configuration_valid, true);
assert.equal(configuredDiagnostic.sheet_resolution, "ready");
assert.equal(
  configuredDiagnostic.sheet_url,
  "https://docs.google.com/spreadsheets/d/test-id/edit#gid=24680"
);
assert.equal(configuredDiagnostic.current_account_trigger_count, 0);
assert.equal(configuredDiagnostic.current_account_trigger_present, false);
assert.equal(configuredDiagnostic.operational, false);

context.ScriptApp.newTrigger("unrelatedWorker").timeBased().everyMinutes(30).create();
const legacyOwnerTrigger = context.ScriptApp.newTrigger("processPendingOwnerNotifications")
  .timeBased().everyMinutes(15).create();
const createTrigger = context.ScriptApp.newTrigger;
try {
  context.ScriptApp.newTrigger = () => { throw new Error("creation unavailable"); };
  assert.throws(() => context.installOwnerNotificationTrigger_(), /creation unavailable/);
  assert.ok(ownerNotificationTriggers.includes(legacyOwnerTrigger));
} finally {
  context.ScriptApp.newTrigger = createTrigger;
}
const firstTriggerInstall = context.installOwnerNotificationTrigger_();
const firstPrivateClock = ownerNotificationTriggers.at(-1);
const secondTriggerInstall = context.installOwnerNotificationTrigger_();
const ownerTriggers = ownerNotificationTriggers.filter(
  (trigger) => trigger.getHandlerFunction() === "processPendingOwnerNotifications_"
);
assert.equal(ownerNotificationTriggers.length, 3, "Installer must preserve unrelated and legacy schedules");
assert.ok(ownerNotificationTriggers.includes(legacyOwnerTrigger));
assert.equal(ownerTriggers.length, 1, "Trigger installation must not create owner-alert duplicates");
assert.equal(ownerTriggers[0], firstPrivateClock, "A repeat install must retain the existing clock");
assert.equal(ownerTriggers[0].minutes, 15);
assert.equal(firstTriggerInstall.handler, "processPendingOwnerNotifications_");
assert.equal(firstTriggerInstall.interval_minutes, 15);
assert.equal(secondTriggerInstall.interval_minutes, null, "Do not infer an existing clock's cadence");
assert.equal(firstTriggerInstall.current_account_trigger_count, 1);
assert.equal(secondTriggerInstall.removed_current_account_trigger_count, 0);
assert.equal(secondTriggerInstall.current_account_trigger_count, 1);
const intendedSchedule = [...ownerNotificationTriggers];
for (const invalidClock of [
  { ...firstPrivateClock, getEventType: () => "ON_EDIT" },
  { ...firstPrivateClock, getTriggerSource: () => "SPREADSHEETS" }
]) {
  ownerNotificationTriggers[ownerNotificationTriggers.length - 1] = invalidClock;
  const before = [...ownerNotificationTriggers];
  assert.equal(context.diagnoseOwnerNotifications_().operational, false);
  assert.throws(() => context.installOwnerNotificationTrigger_(), /Inspect the owner notification triggers/);
  assert.deepEqual(ownerNotificationTriggers, before);
}
ownerNotificationTriggers.splice(0, ownerNotificationTriggers.length, ...intendedSchedule);
const duplicateClock = context.ScriptApp.newTrigger("processPendingOwnerNotifications_")
  .timeBased().everyMinutes(15).create();
assert.equal(context.diagnoseOwnerNotifications_().operational, false);
assert.throws(() => context.installOwnerNotificationTrigger_(), /Inspect the owner notification triggers/);
assert.deepEqual(ownerNotificationTriggers, [...intendedSchedule, duplicateClock]);
ownerNotificationTriggers.pop();
const operationalDiagnostic = context.diagnoseOwnerNotifications_();
assert.equal(operationalDiagnostic.current_account_trigger_count, 1);
assert.equal(operationalDiagnostic.current_account_trigger_present, true);
assert.equal(operationalDiagnostic.operational, true);

const notificationCouponParameters = {
  record_type: "coupon_claim",
  submission_id: "validation-owner-alert-coupon",
  name: "Owner Alert Test",
  phone: "918-555-0177",
  email: "owner-alert-test@example.com"
};
assert.match(submit(notificationCouponParameters).html, /coupon=success/);
const notificationIndexOf = (header) => notificationRows[0].indexOf(header);
assert.equal(notificationRows.at(-1)[notificationIndexOf("owner_notification_status")], "pending");
const notificationCouponRowCount = notificationRows.length;
assert.match(submit(notificationCouponParameters).html, /coupon=duplicate/);
assert.equal(notificationRows.length, notificationCouponRowCount, "Exact retry must not queue another owner alert");

assert.match(submit({
  record_type: "coupon_claim",
  submission_id: "validation-owner-alert-coupon-consent",
  name: "Coupon Consent Test",
  phone: "918-555-0178",
  email: "coupon-consent-test@example.com",
  email_consent: "yes"
}).html, /coupon=success/);
assert.match(submit({
  ...notificationCouponParameters,
  submission_id: "validation-owner-alert-repeat-consent",
  email_consent: "yes"
}).html, /coupon=duplicate/);
assert.match(submit({
  record_type: "email_signup",
  submission_id: "validation-owner-alert-email-consent",
  name: "Email Consent Test",
  email: "email-consent-test@example.com",
  email_consent: "yes"
}).html, /updates=pending/);

const sentOwnerSummary = context.processPendingOwnerNotifications_();
assert.equal(sentOwnerSummary.state, "sent");
assert.equal(sentOwnerSummary.claimed, 4);
assert.equal(sentOwnerSummary.coupon_claims, 2);
assert.equal(sentOwnerSummary.email_consent_grants, 3);
assert.equal(sentOwnerSummary.finalized, 4);
assert.equal(sentOwnerSummary.mail_call_completed, true);
assert.equal(sentOwnerSummary.sent, true);
assert.equal(ownerNotificationMails.length, 1);
assert.equal(ownerNotificationMails[0].to, "owner@example.com");
assert.match(ownerNotificationMails[0].subject, /4 new submissions/);
assert.match(ownerNotificationMails[0].body, /First-drink coupon claims: 2/);
assert.match(ownerNotificationMails[0].body, /Rows with granted email consent: 3/);
assert.match(ownerNotificationMails[0].body, /Total saved rows in this alert: 4/);
assert.match(ownerNotificationMails[0].body, /docs\.google\.com\/spreadsheets\/d\/test-id\/edit#gid=24680/);
assert.doesNotMatch(ownerNotificationMails[0].body, /repeat.claim/i);
assert.doesNotMatch(
  ownerNotificationMails[0].body,
  /Owner Alert Test|Coupon Consent Test|Email Consent Test|918-555-017[78]|(?:owner-alert|coupon-consent|email-consent)-test@example\.com/
);
notificationRows.slice(1).forEach((row) => {
  assert.equal(row[notificationIndexOf("owner_notification_status")], "sent");
  assert.ok(row[notificationIndexOf("owner_notification_attempted_at")] instanceof Date);
  assert.ok(row[notificationIndexOf("owner_notification_sent_at")] instanceof Date);
});
assert.equal(context.processPendingOwnerNotifications_().state, "idle");
assert.equal(ownerNotificationMails.length, 1, "An idle worker must not send an email");

assert.match(submit({
  record_type: "email_signup",
  submission_id: "validation-owner-alert-email",
  name: "Email Alert Test",
  email: "email-alert-test@example.com",
  email_consent: "yes"
}).html, /updates=pending/);
ownerNotificationMailShouldFail = true;
assert.throws(() => context.processPendingOwnerNotifications_(), /test mail failure/);
ownerNotificationMailShouldFail = false;
assert.equal(notificationRows.at(-1)[notificationIndexOf("owner_notification_status")], "failed");
assert.equal(ownerNotificationMails.length, 1, "A failed batch must not be recorded as another sent mail");
const transientFailureRow = notificationRows.at(-1);
notificationRows.push(notificationRows[0].map((header) => ({
  submission_id: "validation-owner-alert-ambiguous",
  record_type: "email_signup",
  email_consent_status: "granted",
  tags: "email_updates,website_signup",
  owner_notification_status: "attempting"
})[header] ?? ""));
const ambiguousRow = notificationRows.at(-1);
const requeueResult = context.requeueFailedOwnerNotifications_();
assert.deepEqual(JSON.parse(JSON.stringify(requeueResult)), {
  requeued: 1,
  remaining_failed: 0,
  limit: 50
});
assert.equal(transientFailureRow[notificationIndexOf("owner_notification_status")], "pending");
assert.equal(ambiguousRow[notificationIndexOf("owner_notification_status")], "attempting");
const recoveredOwnerSummary = context.processPendingOwnerNotifications_();
assert.equal(recoveredOwnerSummary.state, "sent");
assert.equal(recoveredOwnerSummary.claimed, 1);
assert.equal(recoveredOwnerSummary.finalized, 1);
assert.equal(ownerNotificationMails.length, 2);
assert.equal(ambiguousRow[notificationIndexOf("owner_notification_status")], "attempting");
assert.equal(context.processPendingOwnerNotifications_().state, "idle");

const boundedRecoveryRows = [Array.from(notificationRows[0])];
const boundedRecoveryIndexOf = (header) => boundedRecoveryRows[0].indexOf(header);
for (let index = 0; index < 51; index += 1) {
  boundedRecoveryRows.push(boundedRecoveryRows[0].map((header) => ({
    submission_id: `validation-owner-recovery-${index}`,
    record_type: "email_signup",
    email_consent_status: "granted",
    tags: "email_updates,website_signup",
    owner_notification_status: "failed"
  })[header] ?? ""));
}
boundedRecoveryRows.push(boundedRecoveryRows[0].map((header) => ({
  submission_id: "validation-owner-recovery-ambiguous",
  record_type: "email_signup",
  email_consent_status: "granted",
  tags: "email_updates,website_signup",
  owner_notification_status: "attempting"
})[header] ?? ""));
activeSheet = makeSheet(boundedRecoveryRows, 24681);
const boundedRecovery = context.requeueFailedOwnerNotifications_();
assert.equal(boundedRecovery.requeued, 50);
assert.equal(boundedRecovery.remaining_failed, 1);
assert.equal(boundedRecovery.limit, 50);
assert.equal(
  boundedRecoveryRows.slice(1).filter(
    (row) => row[boundedRecoveryIndexOf("owner_notification_status")] === "pending"
  ).length,
  50
);
assert.equal(
  boundedRecoveryRows.slice(1).filter(
    (row) => row[boundedRecoveryIndexOf("owner_notification_status")] === "failed"
  ).length,
  1
);
assert.equal(
  boundedRecoveryRows.slice(1).filter(
    (row) => row[boundedRecoveryIndexOf("owner_notification_status")] === "attempting"
  ).length,
  1
);

const boundedWorkerRows = [Array.from(notificationRows[0])];
const boundedWorkerIndexOf = (header) => boundedWorkerRows[0].indexOf(header);
for (let index = 0; index < 51; index += 1) {
  boundedWorkerRows.push(boundedWorkerRows[0].map((header) => ({
    submission_id: `validation-owner-worker-${index}`,
    record_type: "email_signup",
    email_consent_status: "granted",
    tags: "email_updates,website_signup",
    owner_notification_status: "pending"
  })[header] ?? ""));
}
activeSheet = makeSheet(boundedWorkerRows, 24682);
ownerNotificationMails.length = 0;
const firstBoundedWorkerSummary = context.processPendingOwnerNotifications_();
assert.equal(firstBoundedWorkerSummary.claimed, 50);
assert.equal(firstBoundedWorkerSummary.email_consent_grants, 50);
assert.equal(firstBoundedWorkerSummary.finalized, 50);
assert.equal(
  boundedWorkerRows.slice(1).filter(
    (row) => row[boundedWorkerIndexOf("owner_notification_status")] === "pending"
  ).length,
  1
);
const secondBoundedWorkerSummary = context.processPendingOwnerNotifications_();
assert.equal(secondBoundedWorkerSummary.claimed, 1);
assert.equal(secondBoundedWorkerSummary.finalized, 1);
assert.equal(ownerNotificationMails.length, 2);

const finalizationMismatchRows = [
  Array.from(notificationRows[0]),
  notificationRows[0].map((header) => ({
    submission_id: "validation-owner-finalize-mismatch",
    record_type: "email_signup",
    email_consent_status: "granted",
    tags: "email_updates,website_signup",
    owner_notification_status: "pending"
  })[header] ?? "")
];
const finalizationMismatchIndexOf = (header) => finalizationMismatchRows[0].indexOf(header);
activeSheet = makeSheet(finalizationMismatchRows, 24683);
ownerNotificationMails.length = 0;
ownerNotificationMailHook = () => {
  finalizationMismatchRows[1][finalizationMismatchIndexOf("owner_notification_status")] = "pending";
};
assert.throws(
  () => context.processPendingOwnerNotifications_(),
  /finalization was incomplete \(0\/1\)/
);
ownerNotificationMailHook = null;
const quarantinedMismatchRow = finalizationMismatchRows.find(
  (row) => row[finalizationMismatchIndexOf("submission_id")] === "validation-owner-finalize-mismatch"
);
assert.ok(quarantinedMismatchRow);
assert.equal(quarantinedMismatchRow[finalizationMismatchIndexOf("owner_notification_status")], "attempting");
assert.equal(quarantinedMismatchRow[finalizationMismatchIndexOf("owner_notification_sent_at")], "");
assert.equal(ownerNotificationMails.length, 1);
const mismatchFollowup = context.processPendingOwnerNotifications_();
assert.equal(mismatchFollowup.state, "idle");
assert.equal(mismatchFollowup.sent, false);
assert.equal(ownerNotificationMails.length, 1, "An ambiguous attempting row must not be sent again");

activeSheet = sheet;
scriptProperties.OWNER_NOTIFICATION_ENABLED = "false";

scriptProperties.BREVO_API_KEY = "test-api-key";
scriptProperties.BREVO_LIST_ID = "42";
scriptProperties.BREVO_DOI_TEMPLATE_ID = "7";
scriptProperties.BREVO_SYNC_ENABLED = "true";
const providerParameters = {
  record_type: "email_signup",
  submission_id: "validation-br1",
  name: "Provider Sync",
  email: "provider-sync@example.com",
  email_consent: "yes"
};
const providerResponse = submit(providerParameters);
assert.match(providerResponse.html, /updates=requested/);
assert.equal(brevoRequests.length, 1);
assert.equal(brevoRequests[0].url, "https://api.brevo.com/v3/contacts/doubleOptinConfirmation");
const brevoPayload = JSON.parse(brevoRequests[0].options.payload);
assert.equal(brevoPayload.email, "provider-sync@example.com");
assert.equal(brevoPayload.attributes.FIRSTNAME, "Provider");
assert.deepEqual(brevoPayload.includeListIds, [42]);
assert.equal(brevoPayload.templateId, 7);
assert.equal(brevoPayload.redirectionUrl, "https://spartandrink.com/?updates=confirmed#updates");
assert.equal("emailBlacklisted" in brevoPayload, false);
assert.equal(rows.at(-1)[indexOf("email_provider")], "brevo");
assert.equal(rows.at(-1)[indexOf("email_provider_sync_status")], "confirmation_requested");
assert.ok(rows.at(-1)[indexOf("email_provider_requested_at")] instanceof Date);
assert.equal(rows.at(-1)[indexOf("email_provider_synced_at")], "");
assert.equal(rows.at(-1)[indexOf("email_provider_contact_id")], "");

const providerAcceptedRowCount = rows.length;
assert.match(submit(providerParameters).html, /updates=requested/);
assert.equal(rows.length, providerAcceptedRowCount);
assert.equal(brevoRequests.length, 1, "An exact accepted retry must not request a second DOI email");
assert.match(submit({
  ...providerParameters,
  submission_id: "validation-br1-new-id"
}).html, /updates=duplicate/);
assert.equal(rows.length, providerAcceptedRowCount);
assert.equal(brevoRequests.length, 1, "A new ID must not duplicate an accepted DOI request");

const providerCouponParameters = {
  record_type: "coupon_claim",
  submission_id: "validation-br1-coupon",
  name: "Provider Sync",
  phone: "918-555-0161",
  email: "provider-sync@example.com",
  email_consent: "yes"
};
const providerCouponResponse = submit(providerCouponParameters);
assert.match(providerCouponResponse.html, /coupon=success/);
assert.match(providerCouponResponse.html, /updates=duplicate/);
assert.equal(rows.at(-1)[indexOf("email_provider_sync_status")], "not_needed_existing");
const requestsBeforeCouponRetry = brevoRequests.length;
assert.match(submit(providerCouponParameters).html, /updates=duplicate/);
assert.equal(brevoRequests.length, requestsBeforeCouponRetry);

rows.push(rows[0].map((header) => ({
  timestamp: new Date(),
  name: "Provider Sync",
  email: "provider-sync@example.com",
  submission_id: "validation-br1-opt-out",
  record_type: "email_signup",
  email_consent_status: "revoked",
  opt_out_status: "opted_out",
  handler_version: "spartan-forms-v3.2-2026-08-15"
})[header] ?? ""));
const requestsBeforeAcceptedReplay = brevoRequests.length;
assert.match(submit(providerParameters).html, /updates=blocked/);
assert.equal(brevoRequests.length, requestsBeforeAcceptedReplay);

brevoResponseCode = 503;
const providerFailureParameters = {
  record_type: "email_signup",
  submission_id: "validation-br2-failure",
  name: "Provider Failure",
  email: "provider-failure@example.com",
  email_consent: "yes"
};
const providerFailureResponse = submit(providerFailureParameters);
assert.match(providerFailureResponse.html, /updates=pending/);
assert.doesNotMatch(providerFailureResponse.html, /private provider detail|provider_http_503/);
assert.equal(rows.at(-1)[indexOf("email_provider")], "brevo");
assert.equal(rows.at(-1)[indexOf("email_provider_sync_status")], "failed");
assert.equal(rows.at(-1)[indexOf("email_provider_requested_at")], "");
assert.equal(rows.at(-1)[indexOf("email_provider_error")], "provider_http_503");
brevoResponseCode = 201;

const retryCandidates = context.collectBrevoRetryCandidates_(
  rows.slice(1),
  rows[0]
);
assert.ok(
  Array.from(retryCandidates).some((candidate) => candidate.submissionId === "validation-br2-failure"),
  "Failed current-consent DOI requests must remain eligible for controlled retry"
);

const providerFailureRowCount = rows.length;
const recoveredProviderResponse = submit(providerFailureParameters);
assert.match(recoveredProviderResponse.html, /updates=requested/);
assert.equal(rows.length, providerFailureRowCount, "An exact failed retry must reuse its auditable row");
assert.equal(rows.at(-1)[indexOf("email_provider_sync_status")], "confirmation_requested");
const providerRequestsAfterRecovery = brevoRequests.length;
assert.match(submit({
  ...providerFailureParameters,
  submission_id: "validation-br2-new-id"
}).html, /updates=duplicate/);
assert.equal(rows.length, providerFailureRowCount);
assert.equal(brevoRequests.length, providerRequestsAfterRecovery);

brevoResponseCode = 503;
const staleFailureParameters = {
  record_type: "email_signup",
  submission_id: "validation-br-stale-old",
  name: "Stale Failure",
  email: "stale-failure@example.com",
  email_consent: "yes"
};
assert.match(submit(staleFailureParameters).html, /updates=pending/);
brevoResponseCode = 201;
assert.match(submit({
  ...staleFailureParameters,
  submission_id: "validation-br-stale-new"
}).html, /updates=requested/);
const requestsBeforeStaleReplay = brevoRequests.length;
assert.match(submit(staleFailureParameters).html, /updates=duplicate/);
assert.equal(brevoRequests.length, requestsBeforeStaleReplay);

const retryStateRow = (fields) => rows[0].map((header) => fields[header] ?? "");
const deniedRetryRows = [
  retryStateRow({
    name: "Earlier Permission",
    email: "later-denied@example.com",
    record_type: "email_signup",
    submission_id: "validation-br3-earlier-grant",
    email_consent_status: "granted",
    consent_language_version: "email-updates-v1-2026-07-31",
    opt_out_status: "not_opted_out",
    email_provider_sync_status: "failed"
  }),
  retryStateRow({
    name: "Later Denial",
    email: "later-denied@example.com",
    record_type: "email_signup",
    submission_id: "validation-br3-later-denial",
    email_consent_status: "denied",
    opt_out_status: "not_applicable",
    email_provider_sync_status: "not_applicable"
  })
];
const deniedRetryCandidates = context.collectBrevoRetryCandidates_(deniedRetryRows, rows[0]);
assert.equal(
  Array.from(deniedRetryCandidates).length,
  0,
  "A newer denied state must block retrying an older granted record"
);

console.log("Spartan site validation passed: pages, links, schema, scripts, menu data, and consent flows are internally consistent.");
