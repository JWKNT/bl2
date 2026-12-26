(() => {
  "use strict";

  const weapons = Array.isArray(window.BL2_ITEMS) ? window.BL2_ITEMS : [];
  const filterConfig = [
    { key: "category", label: "Category" },
    { key: "contentKey", label: "DLC / Expansion", display: (item) => item.contentShort },
    { key: "rarity", label: "Rarity" },
    { key: "type", label: "Item type" },
    { key: "manufacturer", label: "Manufacturer" },
  ];

  const state = {
    query: "",
    sort: "release",
    filters: Object.fromEntries(filterConfig.map(({ key }) => [key, new Set()])),
  };

  const els = {
    search: document.querySelector("#weapon-search"),
    sort: document.querySelector("#sort-select"),
    groups: document.querySelector("#filter-groups"),
    rows: document.querySelector("#weapon-rows"),
    cards: document.querySelector("#weapon-cards"),
    count: document.querySelector("#result-count"),
    reset: document.querySelector("#reset-filters"),
    emptyReset: document.querySelector("#empty-reset"),
    empty: document.querySelector("#empty-state"),
    chips: document.querySelector("#active-chips"),
    activeFilterCount: document.querySelector("#active-filter-count"),
    filters: document.querySelector("#filters"),
    dialog: document.querySelector("#weapon-dialog"),
    dialogContent: document.querySelector("#dialog-content"),
    itemBrowse: document.querySelector("#item-browse"),
    itemPosition: document.querySelector("#item-position"),
    previous: document.querySelector("#previous-item"),
    next: document.querySelector("#next-item"),
    sourceLink: document.querySelector("#source-link"),
  };

  const escapeHtml = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");

  // Original category outlines, separate from the colour of the item’s rarity.
  const marks = new Map([
    ["Weapon", '<path d="m3 9 13-5 2 4-7 3-1 3-2 1 2 4-3 1-3-7-1 1-1-4zM17 5l4-1 1 2-4 1M9 12l4-1-.5 3-2 .7"/>'],
    ["Grenade", '<path d="M9 7V4h6v3m-6 0-4 4v6l4 4h6l4-4v-6l-4-4zM15 4h3l3 6M5 13h14M10 8v12m4-12v12"/>'],
    ["Shield", '<path d="m12 2 8 3v6c0 4-3 8-8 11-5-3-8-7-8-11V5zM8 8l4-1.6L16 8v3c0 2-1.5 4-4 6-2.5-2-4-4-4-6z"/>'],
    ["Class Mod", '<path d="m12 2 9 5v10l-9 5-9-5V7zM8 12h8m-4-4v8"/>'],
    ["Relic", '<path d="m3 9 5-5h8l5 5-9 12zM3 9h18M8 9l4-5 4 5-4 12z"/>'],
  ]);
  function categoryMark(category) {
    const shape = marks.get(category);
    return shape ? `<svg class="item-mark" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${shape}</svg>` : "";
  }

  function valuesFor(key) {
    const byValue = new Map();
    for (const weapon of weapons) {
      const value = weapon[key];
      if (!value || value === "—") continue;
      const display = filterConfig.find((item) => item.key === key)?.display?.(weapon) || value;
      if (!byValue.has(value)) {
        byValue.set(value, {
          value,
          display,
          rarity: key === "rarity" ? weapon.rarityKey : null,
          count: 0,
          order: key === "category" ? weapon.categoryOrder : weapon.contentOrder,
        });
      }
      byValue.get(value).count += 1;
    }
    return [...byValue.values()].sort((a, b) => {
      if (key === "contentKey" || key === "category") return a.order - b.order;
      return a.display.localeCompare(b.display);
    });
  }

  function renderFilterGroups() {
    els.groups.innerHTML = filterConfig
      .map(
        ({ key, label }) => {
          const options = valuesFor(key);
          const expanded = key === "category" || key === "rarity";
          return `
          <details class="filter-group"${expanded ? " open" : ""}>
            <summary>${escapeHtml(label)}<span class="filter-tally" data-tally="${key}" data-options="${options.length}">${options.length} options</span></summary>
            ${options
              .map(
                ({ value, display, count, rarity }) => `
                  <label class="filter-option"${rarity ? ` data-rarity="${escapeHtml(rarity)}"` : ""}>
                    <input type="checkbox" data-filter="${escapeHtml(key)}" value="${escapeHtml(value)}" />
                    <span class="fake-check" aria-hidden="true"></span>
                    <span${rarity ? ' class="rarity-badge"' : ""}>${key === "category" ? categoryMark(value) : ""}${escapeHtml(display)}</span>
                    <span class="option-count">${count}</span>
                  </label>`,
              )
              .join("")}
          </details>`;
        },
      )
      .join("");

    els.groups.addEventListener("change", (event) => {
      const input = event.target.closest("input[data-filter]");
      if (!input) return;
      const selected = state.filters[input.dataset.filter];
      input.checked ? selected.add(input.value) : selected.delete(input.value);
      render();
    });
  }

  function searchText(weapon) {
    return [
      weapon.name,
      weapon.category,
      weapon.content,
      weapon.contentShort,
      weapon.rarity,
      weapon.type,
      weapon.manufacturer,
      weapon.character,
      weapon.elements.join(" "),
      weapon.sources.map((source) => `${source.name} ${source.type} ${source.location}`).join(" "),
      weapon.rates.map((rate) => `${rate.name} ${rate.value}`).join(" "),
      weapon.note,
    ]
      .join(" ")
      .toLowerCase();
  }

  function filteredWeapons() {
    const tokens = state.query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const filtered = weapons.filter((weapon) => {
      if (tokens.length && !tokens.every((token) => searchText(weapon).includes(token))) return false;
      return filterConfig.every(({ key }) => {
        const selected = state.filters[key];
        return !selected.size || selected.has(weapon[key]);
      });
    });

    return filtered.sort((a, b) => {
      if (state.sort === "name") return a.name.localeCompare(b.name);
      if (state.sort === "rate-desc") return (b.bestRate ?? -1) - (a.bestRate ?? -1) || a.name.localeCompare(b.name);
      if (state.sort === "rate-asc") return (a.bestRate ?? Infinity) - (b.bestRate ?? Infinity) || a.name.localeCompare(b.name);
      if (state.sort === "rarity") return a.rarity.localeCompare(b.rarity) || a.name.localeCompare(b.name);
      return a.contentOrder - b.contentOrder || a.categoryOrder - b.categoryOrder || a.name.localeCompare(b.name);
    });
  }

  function primarySource(weapon) {
    const source = weapon.sources[0];
    if (!source) return { name: "Special acquisition", location: "See details" };
    return source;
  }

  function primaryRate(weapon) {
    const rate = weapon.rates[0];
    return rate || { name: "See source", value: "N/A" };
  }

  function rateLabel(rate) {
    const label = escapeHtml(rate.value || "N/A");
    // Costs, formulas and qualified rates do not share a probability scale.
    if (!/^\d+(?:\.\d+)?%$/.test(rate.value) || !Number.isFinite(rate.percent)) return label;
    return `<span class="rate-scale" aria-hidden="true" style="--chance:${rate.percent}%"></span>${label}`;
  }

  function rowMarkup(weapon) {
    const source = primarySource(weapon);
    const rate = primaryRate(weapon);
    const extraRates = Math.max(0, weapon.rates.length - 1);
    const extraSources = Math.max(0, weapon.sources.length - 1);
    const rateNote = [
      rate.name !== source.name || extraRates || extraSources ? rate.name : "",
      extraRates ? `+${extraRates} route${extraRates === 1 ? "" : "s"}` : "",
    ].filter(Boolean).join(" · ");
    const type = [weapon.manufacturer, weapon.type].filter(value => value && value !== "—").join(" · ");
    return `
      <tr class="weapon-row" data-id="${escapeHtml(weapon.id)}" data-rarity="${escapeHtml(weapon.rarityKey)}">
        <td>
          <span class="weapon-name">${escapeHtml(weapon.name)}</span>
          <span class="content-tag">${escapeHtml(weapon.contentShort)}</span>
        </td>
        <td>
          <div class="item-type">
            ${categoryMark(weapon.category)}
            <div><span class="rarity-badge">${escapeHtml(weapon.rarity)}</span> <span class="category-label">${escapeHtml(weapon.category)}</span>
            <span class="meta-line">${escapeHtml(type)}</span></div>
          </div>
        </td>
        <td>
          <span class="source-name">${escapeHtml(source.name)}${extraSources ? ` <span class="source-count" title="${extraSources} more source${extraSources === 1 ? "" : "s"}">+${extraSources}</span>` : ""}</span>
          <span class="source-location">${escapeHtml(source.type || "Special")} · ${escapeHtml(source.location || "See details")}</span>
        </td>
        <td>
          <span class="rate-main">${rateLabel(rate)}</span>
          ${rateNote ? `<span class="rate-more">${escapeHtml(rateNote)}</span>` : ""}
        </td>
        <td><button class="details-button" type="button" data-open="${escapeHtml(weapon.id)}" aria-label="View ${escapeHtml(weapon.name)} details">→</button></td>
      </tr>`;
  }

  function cardMarkup(weapon) {
    const source = primarySource(weapon);
    const rate = primaryRate(weapon);
    return `
      <article class="weapon-card" data-id="${escapeHtml(weapon.id)}" data-rarity="${escapeHtml(weapon.rarityKey)}">
        <span class="weapon-name">${escapeHtml(weapon.name)}</span>
        <span class="content-tag">${escapeHtml(weapon.contentShort)}</span>
        <button class="details-button" type="button" data-open="${escapeHtml(weapon.id)}" aria-label="View ${escapeHtml(weapon.name)} details">→</button>
        <div class="card-meta">
          <span class="card-taxonomy">${escapeHtml(weapon.category)} · ${escapeHtml(weapon.manufacturer)} · ${escapeHtml(weapon.type)}</span>
          <span class="rarity-badge">${escapeHtml(weapon.rarity)}</span>
        </div>
        <div class="card-farm">
          <div>
            <span class="source-name">${escapeHtml(source.name)}</span>
            <span class="source-location">${escapeHtml(source.location || source.type || "See details")}</span>
          </div>
          <span class="rate-main">${escapeHtml(rate.value)}</span>
        </div>
      </article>`;
  }

  function renderChips() {
    const chips = [];
    if (state.query) chips.push({ key: "query", value: state.query, label: `Search: ${state.query}` });
    for (const { key, display } of filterConfig) {
      for (const value of state.filters[key]) {
        const weapon = weapons.find((item) => item[key] === value);
        chips.push({ key, value, label: display?.(weapon) || value });
      }
    }
    els.chips.innerHTML = chips
      .map(
        (chip) => `<button class="chip" type="button" data-chip-key="${escapeHtml(chip.key)}" data-chip-value="${escapeHtml(chip.value)}" aria-label="Remove ${escapeHtml(chip.label)} filter">${escapeHtml(chip.label)} ×</button>`,
      )
      .join("");
    els.activeFilterCount.textContent = String(chips.length);
    document.querySelectorAll("[data-tally]").forEach((tally) => {
      const count = state.filters[tally.dataset.tally].size;
      tally.textContent = count ? `${count} selected` : `${tally.dataset.options} options`;
    });
  }

  function syncUrl() {
    const params = new URLSearchParams();
    if (state.query) params.set("q", state.query);
    if (state.sort !== "release") params.set("sort", state.sort);
    for (const { key } of filterConfig) {
      if (state.filters[key].size) params.set(key, [...state.filters[key]].join(","));
    }
    const query = params.toString();
    history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
  }

  function render() {
    const current = filteredWeapons();
    els.rows.innerHTML = current.map(rowMarkup).join("");
    els.cards.innerHTML = current.map(cardMarkup).join("");
    els.count.textContent = String(current.length);
    document.querySelector("#item-unit").textContent = current.length === 1 ? "item" : "items";
    els.empty.hidden = current.length > 0;
    document.querySelector(".weapon-table-wrap").hidden = current.length === 0;
    els.cards.hidden = current.length === 0;
    renderChips();
    syncUrl();
  }

  const elementPaths = {
    kinetic: "M5 16 15 6l5-1-1 5L9 20zM8 13l4 4M4 7h5M3 11h2",
    fire: "M12 2c1 6-7 7-7 13a7 7 0 0 0 14 0c0-3-1-5-3-7q0 4-3 5c2-5 1-8-1-11zM10 21q-2-4 2-6 4 3 2 6",
    shock: "M14 2 4 14h7l-1 8L20 9h-7z",
    corrosive: "M12 2 6 11a7 7 0 1 0 12 0zM9 14q0 3 3 3",
    slag: "M3 9 8 3h8l5 6-9 13zM3 9h18M12 3 9 9l3 13 3-13-3-6",
    explosive: "m12 2 2 7 6-3-3 6 5 2-6 1 1 6-5-4-5 4 1-6-6-1 5-2-3-6 6 3z"
  };
  function elementLabel(name) {
    const path = elementPaths[name];
    const icon = path ? `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>` : "";
    return `<span data-element="${escapeHtml(name)}">${icon}${escapeHtml(name)}</span>`;
  }

  function openWeapon(id, updateHash = true) {
    const weapon = weapons.find((item) => item.id === id);
    if (!weapon) return;
    const type = [weapon.manufacturer, weapon.type].filter(value => value && value !== "—").join(" · ");
    els.dialogContent.innerHTML = `
      <h2 class="dialog-title" id="dialog-title" data-rarity="${escapeHtml(weapon.rarityKey)}">${categoryMark(weapon.category)}${escapeHtml(weapon.name)}</h2>
      <div class="dialog-meta" data-rarity="${escapeHtml(weapon.rarityKey)}">
        <span><b class="rarity-badge">${escapeHtml(weapon.rarity)}</b> ${escapeHtml(weapon.category)}</span>
        ${type ? `<span>${escapeHtml(type)}</span>` : ""}
        <span>${escapeHtml(weapon.contentShort)}</span>
      </div>
      ${weapon.elements.length ? `<div class="element-list">${weapon.elements.map(elementLabel).join("")}</div>` : ""}
      <div class="dialog-grid">
        <section class="dialog-section">
          <h3>Where to get it</h3>
          ${weapon.sources.length
            ? weapon.sources.map((source) => `
              <div class="source-card">
                <strong>${escapeHtml(source.name)}</strong>
                <span>${escapeHtml(source.type)} · ${escapeHtml(source.location)}</span>
              </div>`).join("")
            : '<div class="source-card"><strong>Special acquisition</strong><span>See linked source</span></div>'}
        </section>
        <section class="dialog-section">
          <h3>Drop rate / cost</h3>
          ${weapon.rates.length
            ? weapon.rates.map((rate) => `
              <div class="rate-card">
                <strong>${rateLabel(rate)}</strong>
                <span>${escapeHtml(rate.name)}</span>
              </div>`).join("")
            : '<div class="rate-card"><strong>N/A</strong><span>See linked source</span></div>'}
        </section>
        ${weapon.note ? `<div class="note-card"><strong>Field note:</strong> ${escapeHtml(weapon.note)}</div>` : ""}
      </div>`;
    els.sourceLink.href = weapon.sourceUrl;
    const matches = filteredWeapons();
    const index = matches.findIndex((item) => item.id === id);
    els.itemBrowse.hidden = index < 0 || matches.length < 2;
    els.itemPosition.textContent = `${index + 1} / ${matches.length}`;
    for (const [button, target] of [[els.previous, matches[index - 1]], [els.next, matches[index + 1]]]) {
      button.disabled = !target;
      button.title = target?.name ?? "";
      button.dataset.open = target?.id ?? "";
    }
    if (!els.dialog.open) els.dialog.showModal();
    else {
      if (els.previous.disabled) els.next.focus();
      if (els.next.disabled) els.previous.focus();
      els.dialog.scrollTop = 0;
    }
    if (updateHash) history.replaceState(null, "", `${location.pathname}${location.search}#${weapon.id}`);
  }

  function resetAll() {
    state.query = "";
    state.sort = "release";
    Object.values(state.filters).forEach((set) => set.clear());
    els.search.value = "";
    els.sort.value = "release";
    window.JehlpUI?.enhance(els.sort);
    document.querySelectorAll("input[data-filter]").forEach((input) => { input.checked = false; });
    render();
    els.search.focus();
  }

  function restoreState() {
    const params = new URLSearchParams(location.search);
    state.query = params.get("q") || "";
    const requestedSort = params.get("sort");
    const sortValues = new Set(Array.from(els.sort.options, (option) => option.value));
    state.sort = sortValues.has(requestedSort) ? requestedSort : "release";
    els.search.value = state.query;
    els.sort.value = state.sort;
    window.JehlpUI?.enhance(els.sort);
    for (const { key } of filterConfig) {
      const availableValues = new Set(valuesFor(key).map(({ value }) => value));
      const values = params.get(key)?.split(",").filter(Boolean) || [];
      values.filter((value) => availableValues.has(value)).forEach((value) => state.filters[key].add(value));
    }
    document.querySelectorAll("input[data-filter]").forEach((input) => {
      input.checked = state.filters[input.dataset.filter]?.has(input.value) || false;
      if (input.checked) input.closest(".filter-group").open = true;
    });
  }

  renderFilterGroups();
  restoreState();

  els.search.addEventListener("input", () => {
    state.query = els.search.value.trim();
    render();
  });
  els.sort.addEventListener("change", () => {
    state.sort = els.sort.value;
    render();
  });
  els.reset.addEventListener("click", resetAll);
  els.emptyReset.addEventListener("click", resetAll);
  els.dialog.addEventListener("close", () => {
    if (location.hash) history.replaceState(null, "", `${location.pathname}${location.search}`);
  });

  document.addEventListener("click", (event) => {
    const openButton = event.target.closest("[data-open]");
    if (openButton) openWeapon(openButton.dataset.open);

    const row = event.target.closest(".weapon-row, .weapon-card");
    if (row && !event.target.closest("button, a")) openWeapon(row.dataset.id);

    const chip = event.target.closest("[data-chip-key]");
    if (chip) {
      if (chip.dataset.chipKey === "query") {
        state.query = "";
        els.search.value = "";
      } else {
        state.filters[chip.dataset.chipKey].delete(chip.dataset.chipValue);
        const input = [...document.querySelectorAll(`input[data-filter="${chip.dataset.chipKey}"]`)]
          .find((candidate) => candidate.value === chip.dataset.chipValue);
        if (input) input.checked = false;
      }
      render();
      (els.chips.querySelector("[data-chip-key]") || els.search).focus();
    }
  });

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      els.search.focus();
    } else if (event.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) {
      event.preventDefault();
      els.search.focus();
    }
  });

  render();
  if (location.hash) openWeapon(location.hash.slice(1), false);
})();
