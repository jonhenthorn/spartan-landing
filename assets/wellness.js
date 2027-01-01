// U.S. Herbalife Wellness Rewards only. Compare fixed rates, not projected
// tier upgrades. Keep entered amounts local, outside signup forms/analytics.
(() => {
  "use strict";
  const panel = document.getElementById("wellness");
  const get = key => document.getElementById("order-" + key);
  const retail = get("retail"), orders = get("count"), result = get("result");
  const plan = get("plan"), rate = get("rate");
  const fee = 1995; // cents, one year
  const dollars = new Intl.NumberFormat("en-US", {style:"currency", currency:"USD"});
  const money = cents => dollars.format(cents / 100);

  function refresh() {
    const price = retail.value.trim().replace(/^\$\s*/, "");
    const count = orders.value.trim();
    if (!price && !retail.value.trim()) {
      result.textContent = "Enter a typical order to compare your yearly cost.";
      return;
    }
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(price) || +price <= 0 || +price > 999999.99) {
      result.textContent = "Enter a positive dollar amount under $1 million, with up to two decimal places.";
      return;
    }
    if (!/^\d{1,3}$/.test(count) || +count < 1 || +count > 365) {
      result.textContent = "Enter a whole number of orders from 1 to 365.";
      return;
    }
    const cents = Math.round(+price * 100);
    const discount = select => Math.round(cents * Number(select.value) / 100);
    const extra = discount(rate) - discount(plan);
    const free = (cents - discount(plan)) * count;
    const net = extra * count - fee;
    const cover = Math.ceil(fee / extra);
    const heading = document.createElement("strong");
    heading.textContent = net > 0 ? "VIP saves you " + money(net) + " this year." :
      net < 0 ? "The free plan costs " + money(-net) + " less this year." :
      "Both plans cost the same this year.";
    const totals = document.createElement("span");
    totals.textContent = "Free plan: " + money(free) + " · VIP: " + money(free - net) +
      " including the " + money(fee) + " fee.";
    const breakeven = document.createElement("span");
    breakeven.textContent = extra > 0
      ? money(extra) + " saved per order. " + (cover === 1 ? "One order covers" : cover + " orders cover") + " the fee."
      : "No additional savings at this order size.";
    result.replaceChildren(heading, totals, breakeven);
  }

  panel.addEventListener("input", refresh);
  get("reset").addEventListener("click", () => {
    retail.value = "";
    orders.value = "1";
    plan.selectedIndex = rate.selectedIndex = 0;
    refresh();
    retail.focus();
  });
  panel.hidden = false;
  refresh();
})();
