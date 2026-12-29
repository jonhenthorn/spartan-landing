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
  if (!campaign) return;

  document.getElementById("vip-signup").href = "/?claim=first-drink&" + campaign + "#first-visit";
  document.getElementById("vip-updates").href = "/?" + campaign + "#updates";
})();
