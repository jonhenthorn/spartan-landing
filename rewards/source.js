(() => {
  // Only carry a published campaign tuple into the existing signup routes.
  // Never forward arbitrary query values, referral codes or form results.
  const campaigns = [
    "utm_source=manychat&utm_medium=instagram_dm&utm_campaign=tea",
    "utm_source=manychat&utm_medium=facebook_dm&utm_campaign=tea",
    "utm_source=store&utm_medium=qr&utm_campaign=counter",
    "utm_source=meta&utm_medium=paid_social&utm_campaign=vip"
  ];
  const params = new URLSearchParams(window.location.search);
  const campaign = campaigns.find((query) =>
    [...new URLSearchParams(query)].every(([key, value]) =>
      params.getAll(key).length === 1 && params.get(key) === value
    )
  );
  // A fragment is never sent to the web server. Carry the invitation across
  // one same-tab signup click, never in a tracking URL or email-only signup.
  const readInvite = () => /^#invite=(I[0-9a-f]{32})$/.exec(window.location.hash || "")?.[1];
  // Same prospective change at midnight Central as assets/site.js.
  const tenDayStart = Date.parse("2027-01-01T06:00:00Z");
  if (window.addEventListener) {
    const join = document.getElementById("vip-signup");
    const note = document.getElementById("friend-note");
    const help = document.getElementById("join-note");
    const defaultLabel = join.textContent;
    const defaultHelp = help?.textContent;
    // Browser storage changes the label, not the offer. Never put the claim
    // itself in the page, URL, or invitation. Staff still verify prior use.
    const refresh = () => {
      let saved = false;
      let individual = false;
      let expired = false;
      try {
        saved = localStorage.getItem("spartanCouponClaimed") === "true";
        const code = saved && localStorage.getItem("spartanCouponCode");
        individual = typeof code === "string" && /^(?:[1-9][0-9]{5}|SN-[0-9A-F]{8})$/.test(code);
        if (individual) {
          try {
            const stamp = JSON.parse(localStorage.getItem("spartanWelcomeTime") || "null");
            expired = stamp?.code === code && Number.isSafeInteger(stamp.issued)
              && stamp.issued >= Date.parse("2026-12-29T23:44:01Z")
              && Date.now() - stamp.issued >= (stamp.issued < tenDayStart ? 30 : 10) * 86400000;
          } catch { /* Missing dates require staff review. */ }
        }
      } catch { saved = false; }
      join.textContent = !saved ? defaultLabel : expired ? "View expired offer" : individual ? "Show saved coupon" : "Check previous claim";
      if (help) help.textContent = !saved ? defaultHelp : expired
        ? "Your welcome offer has ended. You’re still a VIP. Ask us if the date looks wrong."
        : individual
        ? "This browser has a saved coupon. Show it to our team to check the original date and prior use. Opening it won’t extend the offer."
        : "It looks like you’ve claimed an offer here before. Ask our team to check it before you pay.";
      const ref = saved || campaign ? "" : readInvite();
      if (note) note.hidden = !ref;
      const source = campaign || (ref ? "utm_source=spartan&utm_medium=friend&utm_campaign=vip" : "");
      join.href = "/?claim=first-drink" + (source ? "&" + source : "") + "#first-visit";
      try { sessionStorage.removeItem("spartanFriendClick"); } catch { /* Storage is optional. */ }
      return ref;
    };
    refresh();
    window.addEventListener("hashchange", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", (event) => {
      if (!event.key || ["spartanCouponClaimed", "spartanCouponCode", "spartanWelcomeTime"].includes(event.key)) refresh();
    });
    join.addEventListener("click", (event) => {
      const ref = refresh();
      if (!ref) return;
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      try {
        sessionStorage.setItem("spartanFriendClick", JSON.stringify({ ref, at: Date.now() }));
      } catch {
        // Blocked storage must not interfere with an ordinary VIP signup.
      }
    });
  }
  if (!campaign) return;

  document.getElementById("vip-signup").href = "/?claim=first-drink&" + campaign + "#first-visit";
  document.getElementById("vip-updates").href = "/?" + campaign + "#updates";
})();
