(() => {
  "use strict";
  const get = id => document.getElementById("recipe-" + id);
  const production = ["https://spartandrink.com", "https://www.spartandrink.com"].includes(location.origin);
  const list = get("list"), results = get("results"), detail = get("detail");
  const search = get("search"), more = get("more"), status = get("status");
  const normalize = s => s.normalize("NFD").toLowerCase().replaceAll("&", "and").replace(/[^a-z0-9]/g, "");
  const filters = list.querySelectorAll("[data-filter]");
  let type = "all", drinks = [], available = new Set(), matches = [], offset = 0;
  let previous, busy = false;
  let followEnabled = false;
  const hasPDF = d => !d.historical && available.has(d.id);
  let codes = new Map();
  const recipeCode = value => /^(?:recipe\s*)?(r\d{3})$/i.exec(value.trim())?.[1].toUpperCase();
  const notice = get("notice");
  const direct = new URLSearchParams(location.search).getAll("recipe");
  const target = direct.length === 1 ? direct[0].trim() : "";
  let pending = direct.length > 0;
  const kitChoice = d => d.aliases.includes("Mega Tea Kit");
  const kitExtra = d => d.aliases.includes("Kit add-in");
  const isExtra = d => d.type === "Add-in" || kitExtra(d);
  const aliases = d => d.aliases.filter(a => a !== "Mega Tea Kit" && a !== "Kit add-in");
  const featured = ["tea-wonder", "shake-wedding-cake", "blended-coffee-caramel-creme", "tea-spring-sunrise", "shake-butter-pecan"];
  const rank = d => featured.includes(d.id) ? featured.indexOf(d.id) : featured.length;
  const category = d => d.group === "Plain" && d.type === "Tea" ? "Tea canister" : d.type;
  const labelFor = d => [category(d), d.historical ? "Past menu" : "", hasPDF(d) ? "VIP PDF" : "Ask Spartan"].filter(Boolean).join(" · ");

  async function api(path, body) {
    if (!production) throw new Error("Preview");
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: body ? {"Content-Type":"application/json"} : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(body ? 30000 : 4500),
      credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "origin"
    });
    if (response.status !== (path === "/_recipes/request" ? 202 : 200)) throw new Error("Unavailable");
    return response.json();
  }

  function append() {
    const start = offset;
    for (const d of matches.slice(start, start + 12)) {
      const row = document.createElement("li"), button = document.createElement("button");
      const label = document.createElement("small");
      button.type = "button";
      button.dataset.drink = d.id;
      button.textContent = d.name;
      label.textContent = labelFor(d);
      button.append(label);
      button.addEventListener("click", () => openDrink(d,button));
      row.append(button);
      results.append(row);
      offset++;
    }
    more.hidden = offset >= matches.length;
    if (start) results.children[start].firstChild.focus();
  }

  function filter() {
    const q = normalize(search.value);
    const code = recipeCode(search.value);
    // Keep exact names, old spellings and social phrases first, but also find
    // reordered words such as “caramel blended coffee” or “peppermint tea”.
    const words = search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
    const byName = d => {
      const terms = [d.name, d.group, d.type, d.name + d.type, d.type + d.name, ...d.aliases].map(normalize);
      return terms.some(s => s.includes(q)) ||
        (words.length > 1 && words.every(word => terms.some(s => s.includes(word))));
    };
    matches = code ? drinks.filter(d => d.id === codes.get(code) && hasPDF(d)) : drinks.filter(d =>
      (type === "all" || (type === "pdf" ? hasPDF(d) : type === "add-in" ? isExtra(d) : d.type.toLowerCase().includes(type))) &&
      (!q || byName(d)));
    if (q) {
      const score = d => d.historical ? 4 : [d.name,...aliases(d)].some(a=>normalize(a)===q) ? 0 :
        normalize(d.name).startsWith(q) ? 1 : hasPDF(d) ? 2 : 3;
      matches.sort((a,b) => score(a)-score(b));
    }
    results.replaceChildren();
    offset = 0;
    append();
    results.scrollTop = 0;
    get("count").textContent = matches.length
      ? matches.length + (matches.length === 1 ? " match" : " matches") + " · Select a name"
      : code ? "Check the recipe code or search by name." : "No matches. Try another name or ask us below.";
  }

  function clearRoute() {
    pending = false;
    notice.hidden = true;
    const url = new URL(location.href);
    if (!url.searchParams.has("recipe")) return;
    url.searchParams.delete("recipe");
    history.replaceState(history.state, "", url);
  }

  // Never interpret a link as consent to send a PDF or subscribe.
  function resolveRoute() {
    if (!pending) return;
    pending = false;
    const code = recipeCode(target);
    const id = code ? codes.get(code) : target;
    const drink = drinks.find(d => d.id === id && hasPDF(d));
    if (drink) return openDrink(drink);
    notice.textContent = !available.size
      ? "Recipe emails aren’t available right now. Search by name to ask Spartan for help."
      : target === "choose" && codes.size
        ? "Search for your drink by name, then tap it to request the PDF by email."
        : "We couldn’t open that recipe. Try searching by name or choose another VIP PDF.";
    notice.hidden = false;
    list.scrollIntoView({block:"start", behavior:"instant"});
  }

  function describe(d) {
    const version = get("version"), guide = get("guide");
    guide.replaceChildren();
    version.hidden = !hasPDF(d);
    let help = "No automatic PDF yet. Ask us about a home version and mention any extras.";
    if (d.type === "Food") help = "No PDF for this snack yet. Ask us for the recipe and tell us which flavor you tried.";
    if (d.type === "Workout") help = "Ask which product and flavor match your order before you buy.";
    if (d.type === "Add-in") help = "Tell us what you want to add this to so we can help with the product and portion.";
    if (d.historical) help = "This is from a past menu. Ask us if we can still make a home version.";
    if (kitChoice(d)) help = "Ask us about making this flavor at home. You don’t need to know the tea base.";
    if (hasPDF(d)) {
      version.textContent = "One-page home recipe with measurements, steps and ingredient links.";
      help = "Made it your own? Ask about extras or changes.";
      if (d.type === "Shake" && d.group === "Make at Home") help = "Missing an ingredient? Ask us about substitutions for this shake.";
      if (d.type === "Tea" && d.group === "Plain") help = "This PDF uses a canister of Herbal Tea Concentrate. For a sealed packet, search for the To-Go version.";
      if (d.type === "Tea packet") help = "This PDF is for the sealed packet, not a custom Energy Tea.";
      if (d.type === "Tea flavor") version.textContent = "Single-flavor home tea with Original tea and a flavor stick. Not a Mega Tea Kit.";
      if (kitChoice(d) && d.type === "Tea") version.textContent =
        "Home pitcher for " + (d.id === "tea-spring-sunrise" ? "two" : "three") + " to share. Not a single serving or the in-store kit.";
      if (d.type === "Add-in" || d.type === "Workout") version.textContent = "How to prepare this product on its own with water. Not a custom drink or kit recipe.";
      if (d.id === "sport-sport-workout-shake") version.textContent = "Choose chocolate or vanilla Rebuild Strength. Ask us about other shake flavors.";
      if (d.id === "extra-cr7-drive-packet" || d.id === "sport-advanced-hydration-cr7") version.textContent = "CR7 Drive with water. One packet makes two servings.";
      if (d.type === "Shake" && /latte|mocha/i.test(d.name)) version.textContent = "This is the shake made with Cafe Latte shake mix, not a blended coffee.";
      if (d.type === "Blended coffee") version.textContent = "This version starts with protein iced coffee, not a coffee-flavored shake.";
      if (d.id === "shake-mango-pineapple") version.textContent = "Home variation with vanilla protein. Your in-store mix may differ.";
    }
    get("help").textContent = help;
    function link(text,url) {
      const a = document.createElement("a");
      a.href = url;
      a.textContent = text;
      a.rel = "noopener noreferrer";
      guide.append(a);
    }
    if (kitChoice(d)) link("See Mega Tea Kit options for Bixby pickup", "/#mega-tea-kits");
    else if (kitExtra(d)) link("See optional Mega Tea Kit add-ins", "/#mega-tea-kits");
    if (d.id === "food-protein-balls") {
      guide.append("Want to try a different recipe? ");
      link("Herbalife’s peanut butter bites", "https://www.herbalife.com/en-us/wellness-resources/recipes/peanut-butter-bites");
      guide.append(" are not Spartan’s store recipe.");
    }
    guide.hidden = !guide.childNodes.length;
  }

  function teamHelp(d, shopping) {
    const item = d.name + " (" + d.type + ")";
    const body = shopping
      ? "Hi Spartan! Which products do I still need for " + item + "?\nI already have: "
      : "Hi Spartan! Can you help me make " + item + " at home?" +
        (isExtra(d) ? "\nI’d like to use it with: " : "\nFlavor or changes to my order: ");
    get("ask").href = "mailto:bixbynutrition@gmail.com?subject=" +
      encodeURIComponent((shopping ? "Ingredient help: " : "Recipe inquiry: ") + item) +
      "&body=" + encodeURIComponent(body);
  }

  function openDrink(d,button) {
    previous = button;
    get("type").textContent = [category(d), d.historical ? "From a past menu" : "", hasPDF(d) ? "VIP PDF" : "Ask Spartan"].filter(Boolean).join(" · ");
    get("title").textContent = d.name;
    status.textContent = "";
    get("action").replaceChildren();
    get("next").hidden = true;
    teamHelp(d, false);
    if (hasPDF(d)) setupPDF(d);
    else describe(d);
    list.hidden = true;
    detail.hidden = false;
    get("title").focus({preventScroll:true});
    detail.scrollIntoView({block:"start", behavior:"instant"});
  }

  function setupPDF(d) {
    describe(d);
    get("type").textContent = labelFor(d);
    get("action").append(get("template").content.cloneNode(true));
    const form = get("form"), fields = form.querySelector("fieldset");
    const email = get("email"), name = get("name"), consent = get("consent");
    const join = get("join"), signup = get("signup");
    const follow = get("follow");
    follow.closest("label").hidden = follow.disabled = !followEnabled;
    function resetChoices() {
      consent.checked = follow.checked = false;
    }
    resetChoices();
    function mode(newMember) {
      resetChoices();
      signup.hidden = name.disabled = consent.disabled = !newMember;
      get("mode").textContent = newMember ? "Join Spartan VIP for free" : "Already a Spartan VIP?";
      join.textContent = newMember ? "Already a VIP? Use my email" : "New here? Join free";
      join.setAttribute("aria-expanded", String(newMember));
      get("submit").textContent = newMember ? "Join & request PDF" : "Email me this PDF";
      status.textContent = "";
    }
    join.addEventListener("click", () => mode(signup.hidden));
    email.addEventListener("input", () => { resetChoices(); email.setCustomValidity(""); });
    name.addEventListener("input", () => name.setCustomValidity(""));
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!production || busy || !form.reportValidity()) return;
      const address = email.value.trim().toLowerCase(), joining = !signup.hidden;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
        email.setCustomValidity("Check your email address, including the ending.");
        return email.reportValidity();
      }
      if (joining && (!name.value.trim() || !consent.checked || consent.disabled)) {
        name.setCustomValidity("Enter your first name and check the email box to join.");
        return form.reportValidity();
      }
      const request = {id:d.id, email:address};
      if (followEnabled && !follow.disabled && follow.checked) request.follow = "home-v1";
      busy = fields.disabled = get("back").disabled = true;
      status.textContent = joining ? "Checking your signup…" : "Requesting your recipe…";
      try {
        if (joining) {
          const id = crypto.randomUUID();
          const reply = await api("/api/forms", {
            record_type:"email_signup", submission_id:id, form_id:"homepage-updates-v2",
            source_page:"products-at-home", name:name.value.trim(), email:address, email_consent:"yes"
          });
          if (reply?.ok !== true || reply.filtered !== false || reply.record_type !== "email_signup" ||
              reply.handler_version !== "spartan-forms-v3.2-2026-08-15" ||
              reply.worker_form_contract_version !== "spartan-worker-form-v1-2026-08-15" ||
              reply.submission_id !== id || reply.coupon_result !== "" || reply.coupon_code !== "" ||
              !["requested","duplicate"].includes(reply.updates_result)) {
            status.textContent = "We couldn’t confirm your VIP signup. Check your inbox or ask us for help.";
            return;
          }
          mode(false);
          status.textContent = "Requesting your recipe…";
        }
        const reply = await api("/_recipes/request", request);
        if (reply?.ok !== true) throw new Error("Unconfirmed");
        form.remove();
        status.textContent = "Request received. If this address has an active Spartan VIP subscription, look for your recipe in your inbox or spam folder.";
        get("next").hidden = false;
        get("help").textContent = "Not sure what to buy? Tell us what you already have and we’ll help you fill in the gaps.";
        teamHelp(d, true);
      } catch {
        status.textContent = "We couldn’t confirm your request. Check your inbox first, or contact us below.";
      } finally {
        resetChoices();
        busy = fields.disabled = get("back").disabled = false;
        status.focus();
      }
    });
  }

  get("back").addEventListener("click", () => {
    if (busy) return;
    clearRoute();
    get("next").hidden = true;
    get("action").replaceChildren();
    detail.hidden = true;
    get("help").textContent = "Can’t find a drink? Tell us its name or what’s in it.";
    get("ask").href = "mailto:bixbynutrition@gmail.com";
    list.hidden = false;
    (previous?.isConnected ? previous : search).focus();
  });
  window.addEventListener("pageshow", () => {
    for (const input of [get("consent"), get("follow")]) if (input) input.checked = false;
  });
  search.addEventListener("input", filter);
  // If someone starts browsing during a slow connection, keep their choice.
  for (const event of ["focusin","click","input"]) list.addEventListener(event, clearRoute, {once:true});
  more.addEventListener("click", append);
  filters.forEach(button => button.addEventListener("click", () => {
    type = button.dataset.filter;
    filters.forEach(b => b.setAttribute("aria-pressed", String(b === button)));
    filter();
  }));

  async function start() {
    const response = await fetch("/assets/recipe-names.json?v=b78d96de5570", {credentials:"omit", redirect:"error", referrerPolicy:"origin"});
    if (!response.ok) throw new Error("Catalog unavailable");
    drinks = await response.json();
    if (!Array.isArray(drinks) || !drinks.length) throw new Error("Empty catalog");
    drinks.sort((a,b) => Number(a.historical)-Number(b.historical) || a.name.localeCompare(b.name, "en"));
    filter();
    list.hidden = false;
    if (!production) return;
    const lookup = api("/assets/recipe-links.json?v=4070165126cc").then(table => {
      codes = new Map(Object.entries(table));
      if (recipeCode(search.value) && detail.hidden) filter();
    }).catch(() => { /* Named links and normal searches don’t need codes. */ });
    const manifest = await api("/_recipes/available").catch(() => null);
    if (!Array.isArray(manifest?.ids)) return offline();
    followEnabled = manifest.follow === "home-v1";
    const ids = new Set(manifest.ids);
    available = new Set(drinks.filter(d => !d.historical && ids.has(d.id)).map(d => d.id));
    if (!available.size) return offline();
    get("intro").textContent = "Search the full list or tap VIP PDFs for " + available.size + " recipes and mixing guides by email. Join Spartan VIP for free when you request one.";
    list.querySelector('[data-filter="pdf"]').hidden = false;
    search.placeholder = "Try Wedding Cake or mango";
    results.querySelectorAll("[data-drink]").forEach(button => {
      button.querySelector("small").textContent = labelFor(drinks.find(d=>d.id === button.dataset.drink));
    });
    // Keep the list stable if the user has already started browsing.
    if (!detail.hidden) {
      const d = drinks.find(x => x.id === previous.dataset.drink);
      if (hasPDF(d) && !get("form")) setupPDF(d);
    } else if (recipeCode(search.value)) {
      filter();
    } else if (!search.value && type === "all" && offset <= 12 && !list.contains(document.activeElement)) {
      drinks.sort((a,b) => Number(hasPDF(b))-Number(hasPDF(a)) || rank(a)-rank(b));
      filter();
    }
    if (target === "choose" || recipeCode(target)) await lookup;
    resolveRoute();
  }
  function offline() {
    get("intro").textContent = list.hidden
      ? "The recipe list couldn’t load. Contact us below with your drink name or try again later."
      : "Recipe emails are temporarily unavailable. Search by name and ask our team for help.";
    if (!list.hidden) resolveRoute();
  }
  start().catch(offline);
})();
