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
  if (!campaign && window.addEventListener) {
    const join = document.getElementById("vip-signup");
    const note = document.getElementById("friend-note");
    const refresh = () => {
      const ref = readInvite();
      if (note) note.hidden = !ref;
      join.href = ref ? "/?claim=first-drink&utm_source=spartan&utm_medium=friend&utm_campaign=vip#first-visit" :
        "/?claim=first-drink#first-visit";
      try { sessionStorage.removeItem("spartanFriendClick"); } catch { /* Storage is optional. */ }
      return ref;
    };
    refresh();
    window.addEventListener("hashchange", refresh);
    window.addEventListener("pageshow", refresh);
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
