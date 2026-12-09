(() => {
  const config = window.LANDNOW_CONFIG || {};
  const phone = config.hotlineTel || "+84902024519";
  const phoneDisplay = config.hotlineDisplay || "0902 024 519";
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

  // Image fallback: if a third-party listing photo has expired, keep the card usable.
  document.querySelectorAll("img[data-image-fallback]").forEach((img) => {
    img.addEventListener("error", () => {
      const fallback = img.getAttribute("data-image-fallback");
      if (fallback && img.src !== new URL(fallback, location.href).href) {
        img.src = fallback;
      } else {
        img.hidden = true;
      }
    }, { once: true });
  });

  // Homepage search and filters operate on the pre-rendered HTML cards.
  const grid = document.querySelector("[data-property-grid]");
  if (grid) {
    const cards = Array.from(grid.querySelectorAll("[data-property-card]"));
    const search = document.querySelector("#listing-search");
    const project = document.querySelector("#filter-project");
    const type = document.querySelector("#filter-type");
    const price = document.querySelector("#filter-price");
    const status = document.querySelector("#filter-status");
    const sort = document.querySelector("#filter-sort");
    const count = document.querySelector("[data-result-count]");
    const empty = document.querySelector("[data-empty-state]");
    const loadMore = document.querySelector("[data-load-more]");
    const reset = document.querySelector("[data-reset-filters]");
    const pageSize = 12;
    let visibleLimit = pageSize;
    const projectFromUrl = new URLSearchParams(location.search).get("project");
    if (project && projectFromUrl && Array.from(project.options).some((option) => option.value === projectFromUrl)) {
      project.value = projectFromUrl;
    }

    const normalizeSearch = (value) => String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, (letter) => letter === "Đ" ? "D" : "d")
      .toLocaleLowerCase("vi");

    const currentMatches = () => {
      const query = normalizeSearch((search?.value || "").trim());
      const projectValue = project?.value || "all";
      const typeValue = type?.value || "all";
      const priceValue = price?.value || "all";
      const statusValue = status?.value || "all";

      return cards.filter((card) => {
        const text = normalizeSearch(card.dataset.search || "");
        if (query && !text.includes(query)) return false;
        if (projectValue !== "all" && card.dataset.project !== projectValue) return false;
        if (typeValue !== "all" && card.dataset.type !== typeValue) return false;
        if (statusValue === "available" && card.dataset.available !== "1") return false;
        const min = Number(card.dataset.priceMin || 0);
        const max = Number(card.dataset.priceMax || min);
        if (priceValue === "under10" && min > 10) return false;
        if (priceValue === "10to20" && (max < 10 || min > 20)) return false;
        if (priceValue === "20to40" && (max < 20 || min > 40)) return false;
        if (priceValue === "over40" && max < 40) return false;
        return true;
      });
    };

    const sortCards = (items) => {
      const mode = sort?.value || "featured";
      return [...items].sort((a, b) => {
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
      cards.forEach((card) => {
        card.hidden = !visibleSet.has(card);
      });
      visible.forEach((card) => grid.appendChild(card));
      if (count) count.textContent = String(matches.length);
      if (empty) empty.classList.toggle("is-visible", matches.length === 0);
      if (loadMore) loadMore.hidden = matches.length <= visibleLimit;
    };

    [search, project, type, price, status, sort].filter(Boolean).forEach((control) => {
      control.addEventListener(control.tagName === "INPUT" ? "input" : "change", () => {
        visibleLimit = pageSize;
        render();
      });
    });
    if (loadMore) {
      loadMore.addEventListener("click", () => {
        visibleLimit += pageSize;
        render();
      });
    }
    if (reset) {
      reset.addEventListener("click", () => {
        if (search) search.value = "";
        [project, type, price, status].filter(Boolean).forEach((control) => { control.value = "all"; });
        if (sort) sort.value = "featured";
        visibleLimit = pageSize;
        render();
      });
    }
    render();
  }

  // Property gallery: clicking a thumbnail changes the main photograph.
  const mainImage = document.querySelector("[data-gallery-main]");
  if (mainImage) {
    document.querySelectorAll("[data-gallery-thumb]").forEach((button) => {
      button.addEventListener("click", () => {
        const nextSrc = button.getAttribute("data-src");
        if (!nextSrc) return;
        mainImage.src = nextSrc;
        mainImage.alt = button.getAttribute("data-alt") || mainImage.alt;
        document.querySelectorAll("[data-gallery-thumb]").forEach((other) => {
          other.setAttribute("aria-current", String(other === button));
        });
      });
    });
  }
})();
