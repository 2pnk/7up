(() => {
  const config = window.LONG_NGUYEN_CONFIG || {};
  const phone = config.hotlineTel || "+84902024519";
  const phoneDisplay = config.hotlineDisplay || "0902024519";
  const zalo = config.zaloUrl || "https://zalo.me/84902024519";

  document.querySelectorAll("[data-site-phone]").forEach((node) => {
    node.textContent = phoneDisplay;
  });
  document.querySelectorAll("[data-site-tel]").forEach((node) => {
    node.setAttribute("href", `tel:${phone}`);
  });
  document.querySelectorAll("[data-site-zalo]").forEach((node) => {
    node.setAttribute("href", zalo);
  });

  const menuButton = document.querySelector("[data-menu-toggle]");
  const navigation = document.querySelector("[data-main-nav]");
  if (menuButton && navigation) {
    menuButton.addEventListener("click", () => {
      const isOpen = navigation.classList.toggle("is-open");
      menuButton.setAttribute("aria-expanded", String(isOpen));
    });
    navigation.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navigation.classList.remove("is-open");
        menuButton.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Keep listing cards usable if a third-party photo URL has expired or blocks hotlinking.
  document.querySelectorAll("img[data-image-fallback]").forEach((img) => {
    img.addEventListener("error", () => {
      img.removeAttribute("srcset");
      const fallback = img.getAttribute("data-image-fallback");
      if (fallback && img.src !== new URL(fallback, location.href).href) {
        img.src = fallback;
      } else {
        img.hidden = true;
      }
    }, { once: true });
  });

  // The homepage filters the statically rendered cards, so search works without an API.
  const grid = document.querySelector("[data-property-grid]");
  if (grid) {
    const cards = Array.from(grid.querySelectorAll("[data-property-card]"));
    const search = document.querySelector("#listing-search");
    const status = document.querySelector("#filter-status");
    const area = document.querySelector("#filter-area");
    const sort = document.querySelector("#filter-sort");
    const visibleCount = document.querySelector("[data-visible-count]");
    const resultCount = document.querySelector("[data-result-count]");
    const empty = document.querySelector("[data-empty-state]");
    const loadMore = document.querySelector("[data-load-more]");
    const reset = document.querySelector("[data-reset-filters]");
    const clearSearch = document.querySelector("[data-clear-search]");
    const advancedToggle = document.querySelector("[data-advanced-toggle]");
    const advancedPanel = document.querySelector("[data-advanced-panel]");
    const chipButtons = Array.from(document.querySelectorAll("[data-filter-chip]"));
    const pageSize = 12;
    let visibleLimit = pageSize;
    const selected = { project: "all", price: "all", type: "all" };

    const normalizeSearch = (value) => String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, (letter) => letter === "Đ" ? "D" : "d")
      .toLocaleLowerCase("vi");

    const activateChip = (group, value) => {
      selected[group] = value;
      chipButtons.filter((button) => button.dataset.filterGroup === group).forEach((button) => {
        const active = button.dataset.filterValue === value;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
    };

    const projectFromUrl = new URLSearchParams(location.search).get("project");
    if (projectFromUrl && chipButtons.some((button) => button.dataset.filterGroup === "project" && button.dataset.filterValue === projectFromUrl)) {
      activateChip("project", projectFromUrl);
    }

    const priceRanges = {
      under3: [0, 3],
      "3to10": [3, 10],
      "10to30": [10, 30],
      "30to60": [30, 60],
      "60to100": [60, 100],
      over100: [100, Infinity],
    };

    const currentMatches = (override = {}) => {
      const pick = { ...selected, ...override };
      const words = normalizeSearch(search?.value).split(/\s+/).filter(Boolean);
      const projectValue = pick.project;
      const typeValue = pick.type;
      const priceValue = pick.price;
      const statusValue = status?.value || "all";
      const areaValue = area?.value || "all";

      return cards.filter((card) => {
        const text = (card.searchText ??= normalizeSearch(card.dataset.search));
        if (!words.every((word) => text.includes(word))) return false;
        if (projectValue !== "all" && card.dataset.project !== projectValue) return false;
        if (typeValue !== "all" && card.dataset.type !== typeValue) return false;
        if (statusValue === "available" && card.dataset.available !== "1") return false;
        if (statusValue === "other" && (card.dataset.available === "1" || card.dataset.sold === "1")) return false;
        if (statusValue === "sold" && card.dataset.sold !== "1") return false;

        if (priceValue !== "all") {
          const range = priceRanges[priceValue];
          const min = Number(card.dataset.priceMin);
          const max = Number(card.dataset.priceMax || card.dataset.priceMin);
          if (!range || !Number.isFinite(min) || !Number.isFinite(max)) return false;
          if (max < range[0] || min > range[1]) return false;
        }

        if (areaValue !== "all") {
          const sqm = Number(card.dataset.landArea || 0);
          if (!sqm) return false;
          if (areaValue === "under150" && sqm >= 150) return false;
          if (areaValue === "150to300" && (sqm < 150 || sqm > 300)) return false;
          if (areaValue === "300to500" && (sqm < 300 || sqm > 500)) return false;
          if (areaValue === "over500" && sqm <= 500) return false;
        }
        return true;
      });
    };

    const sortCards = (items) => {
      const mode = sort?.value || "unit-asc";
      return [...items].sort((a, b) => {
        if (mode === "unit-asc") {
          const aValue = Number(a.dataset.pricePerSqm || Infinity);
          const bValue = Number(b.dataset.pricePerSqm || Infinity);
          return aValue - bValue;
        }
        if (mode === "price-asc") return Number(a.dataset.priceMin || Infinity) - Number(b.dataset.priceMin || Infinity);
        if (mode === "price-desc") return Number(b.dataset.priceMin || 0) - Number(a.dataset.priceMin || 0);
        if (mode === "area-desc") return Number(b.dataset.landArea || 0) - Number(a.dataset.landArea || 0);
        if (mode === "newest") return String(b.dataset.updated || "").localeCompare(String(a.dataset.updated || ""));
        const featured = Number(b.dataset.featured || 0) - Number(a.dataset.featured || 0);
        if (featured) return featured;
        return String(b.dataset.updated || "").localeCompare(String(a.dataset.updated || ""));
      });
    };

    const render = () => {
      const matches = sortCards(currentMatches());
      const visible = matches.slice(0, visibleLimit);
      const visibleSet = new Set(visible);
      cards.forEach((card) => { card.hidden = !visibleSet.has(card); });
      visible.forEach((card, i) => { if (grid.children[i] !== card) grid.insertBefore(card, grid.children[i]); });
      chipButtons.forEach((chip) => {
        const { filterGroup: group, filterValue: value } = chip.dataset;
        if (value === "all") return;
        const count = currentMatches({ [group]: value }).length;
        chip.dataset.count = count;
        chip.classList.toggle("is-empty", !count);
      });
      if (visibleCount) visibleCount.textContent = String(visible.length);
      if (resultCount) resultCount.textContent = String(matches.length);
      if (empty) empty.classList.toggle("is-visible", matches.length === 0);
      if (loadMore) loadMore.hidden = matches.length <= visibleLimit;
      if (clearSearch) clearSearch.hidden = !(search?.value || "").length;
    };

    chipButtons.forEach((button) => {
      button.addEventListener("click", () => {
        activateChip(button.dataset.filterGroup, button.dataset.filterValue);
        visibleLimit = pageSize;
        if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(render);
        else render();
      });
    });
    search?.addEventListener("input", () => { visibleLimit = pageSize; render(); });
    [status, area, sort].filter(Boolean).forEach((control) => {
      control.addEventListener("change", () => { visibleLimit = pageSize; render(); });
    });
    clearSearch?.addEventListener("click", () => {
      if (search) search.value = "";
      render();
      search?.focus();
    });
    advancedToggle?.addEventListener("click", () => {
      const isOpen = advancedToggle.getAttribute("aria-expanded") !== "true";
      advancedToggle.setAttribute("aria-expanded", String(isOpen));
      if (advancedPanel) advancedPanel.hidden = !isOpen;
      advancedToggle.classList.toggle("is-open", isOpen);
    });
    loadMore?.addEventListener("click", () => { visibleLimit += pageSize; render(); });
    reset?.addEventListener("click", () => {
      if (search) search.value = "";
      activateChip("project", "all");
      activateChip("price", "all");
      activateChip("type", "all");
      if (status) status.value = "all";
      if (area) area.value = "all";
      if (sort) sort.value = "unit-asc";
      visibleLimit = pageSize;
      render();
    });
    render();
  }

  // Property gallery: swipe the photos or tap a thumbnail.
  const gallery = document.querySelector("[data-gallery-main]");
  if (gallery) {
    const thumbs = [...document.querySelectorAll("[data-gallery-thumb]")];
    thumbs.forEach((thumb, i) => thumb.addEventListener("click", () => gallery.scrollTo({ left: i * gallery.clientWidth })));
    gallery.addEventListener("scroll", () => {
      const current = Math.round(gallery.scrollLeft / gallery.clientWidth);
      thumbs.forEach((thumb, i) => thumb.setAttribute("aria-current", String(i === current)));
    }, { passive: true });
  }
})();
