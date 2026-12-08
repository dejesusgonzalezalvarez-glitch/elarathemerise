/* ==========================================================================
   ELARA VENEZUELA — Live BCV Rate (Bs.), Bundles & Cookie Consent
   ========================================================================== */
(function () {
  'use strict';

  var cfg = window.ELARA_CONFIG || {};
  var CACHE_KEY = 'elara_bcv_rate_v1';
  var CACHE_TTL_MS = 30 * 60 * 1000;
  var fallbackRate = parseFloat(cfg.bcvFallbackRate) || 52.0;
  var currentRate = fallbackRate;

  function formatUsd(amountUsd) {
    try {
      return '$' + Math.round(Number(amountUsd)).toLocaleString('es-VE', { maximumFractionDigits: 0 });
    } catch (e) {
      return '$' + Math.round(Number(amountUsd));
    }
  }

  function formatBs(amountBs) {
    try {
      return 'Bs. ' + Math.round(Number(amountBs)).toLocaleString('es-VE', { maximumFractionDigits: 0 });
    } catch (e) {
      return 'Bs. ' + Math.round(Number(amountBs));
    }
  }

  function formatDualPrice(usd, rate) {
    return formatUsd(usd) + ' · ' + formatBs(usd * rate);
  }

  function parseShopifyNumber(txt) {
    var clean = String(txt || '').replace(/[^\d.,]/g, '');
    if (!clean) return NaN;
    if (/,\d{2}$/.test(clean)) {
      // Spanish decimal comma (e.g. 29,90 or 1.299,50)
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else if (/\.\d{2}$/.test(clean)) {
      // US decimal dot (e.g. 29.90 or 1,299.50)
      clean = clean.replace(/,/g, '');
    } else {
      clean = clean.replace(/[.,]/g, '');
    }
    return parseFloat(clean);
  }

  function renderAllPrices(rate) {
    currentRate = rate;
    window.ELARA_BCV_RATE = rate;

    document.querySelectorAll('[data-elara-bcv-display]').forEach(function (el) {
      var nextTxt = 'Tasa BCV: Bs. ' + rate.toFixed(2);
      if (el.textContent !== nextTxt) el.textContent = nextTxt;
    });

    if (!cfg.bcvEnabled) return;

    // 1. Explicit USD elements in custom Elara sections & bundles
    document.querySelectorAll('[data-elara-usd]').forEach(function (el) {
      var usd = parseFloat(el.getAttribute('data-elara-usd'));
      if (isNaN(usd)) return;
      var prefix = el.getAttribute('data-elara-prefix') || '';
      var suffix = el.getAttribute('data-elara-suffix') || '';
      var out = prefix + formatDualPrice(usd, rate) + suffix;
      if (el.textContent !== out) el.textContent = out;
    });

    // 2. Native Shopify price elements (handles both dot and comma decimals)
    if (cfg.shopCurrency && cfg.shopCurrency.toUpperCase() === 'VES') return;

    document
      .querySelectorAll(
        '.price-item--regular, .price-item--sale, .totals__total-value, .cart-item__price-wrapper .price--end'
      )
      .forEach(function (el) {
        if (el.getAttribute('data-elara-usd')) return;
        var raw = el.getAttribute('data-elara-orig-usd');
        if (!raw) {
          var txt = (el.textContent || '').trim();
          if (!txt || /Bs\./i.test(txt) || /VES/i.test(txt)) return;
          var parsed = parseShopifyNumber(txt);
          if (isNaN(parsed) || parsed <= 0) return;
          raw = String(parsed);
          el.setAttribute('data-elara-orig-usd', raw);
        }
        var usdVal = parseFloat(raw);
        if (isNaN(usdVal) || usdVal <= 0) return;
        var nextOut = formatDualPrice(usdVal, rate);
        if (el.textContent !== nextOut) el.textContent = nextOut;
      });
  }

  function fetchBcvRate() {
    if (!cfg.bcvEnabled) return;

    try {
      var cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && cached.rate && Date.now() - cached.ts < CACHE_TTL_MS) {
        renderAllPrices(cached.rate);
        return;
      }
    } catch (e) {}

    renderAllPrices(fallbackRate);

    fetch('https://ve.dolarapi.com/v1/dolares/oficial')
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        var live = data && (parseFloat(data.promedio) || parseFloat(data.venta));
        if (live && live > 1) {
          try {
            sessionStorage.setItem(CACHE_KEY, JSON.stringify({ rate: live, ts: Date.now() }));
          } catch (e) {}
          renderAllPrices(live);
        }
      })
      .catch(function () {
        renderAllPrices(fallbackRate);
      });
  }

  function buildWhatsAppUrl(message) {
    var phone = String(cfg.whatsappPhone || '').replace(/[^\d]/g, '');
    var encoded = encodeURIComponent(message);
    if (phone.length >= 10) {
      return 'https://wa.me/' + phone + '?text=' + encoded;
    }
    return 'https://wa.me/?text=' + encoded;
  }

  // Interactive Bundle Selectors (Home & PDP)
  function initBundles() {
    document.querySelectorAll('[data-elara-bundle-widget]').forEach(function (widget) {
      var cards = widget.querySelectorAll('[data-elara-bundle-option]');
      var addBtn = widget.querySelector('[data-elara-bundle-add]');
      var waBtn = widget.querySelector('[data-elara-bundle-wa]');
      var callout = widget.querySelector('[data-elara-shipping-callout]');
      var productTitle = widget.getAttribute('data-product-title') || 'Masajeador Facial Elara';
      var variantId = widget.getAttribute('data-variant-id') || '';

      function getSelected() {
        return widget.querySelector('[data-elara-bundle-option].is-selected') || cards[0];
      }

      function syncSelection(card) {
        cards.forEach(function (c) {
          c.classList.remove('is-selected');
          c.setAttribute('aria-pressed', 'false');
        });
        card.classList.add('is-selected');
        card.setAttribute('aria-pressed', 'true');

        var qty = parseInt(card.getAttribute('data-qty') || '1', 10);
        var packName = card.getAttribute('data-pack-name') || 'Pack';
        var totalUsd = parseFloat(card.getAttribute('data-total-usd') || '0');
        var freeShip = card.getAttribute('data-free-shipping') === 'true';

        // If inside a Shopify product page, sync native quantity input
        var pdpForm = widget.closest('.product__info-container');
        if (pdpForm) {
          var qtyInput = pdpForm.querySelector('input[name="quantity"]');
          if (qtyInput) {
            qtyInput.value = String(qty);
            qtyInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }

        if (callout) {
          callout.textContent = freeShip
            ? 'Envío GRATIS incluido a agencia MRW / Zoom.'
            : 'Sugerencia: elige el combo de 2 o 3 unidades para envío GRATIS y hasta 25% de descuento.';
        }

        if (waBtn) {
          var totalDual = formatDualPrice(totalUsd, currentRate);
          var msg =
            'Hola Elara, quiero pedir: ' +
            productTitle +
            ' — ' +
            packName +
            ' (' +
            qty +
            ' unid.). Total hoy: ' +
            totalDual +
            '. Mi ciudad / agencia MRW o Zoom es: ';
          waBtn.setAttribute('href', buildWhatsAppUrl(msg));
        }
      }

      cards.forEach(function (card) {
        card.addEventListener('click', function () {
          syncSelection(card);
        });
      });

      if (addBtn) {
        addBtn.addEventListener('click', function () {
          var sel = getSelected();
          var qty = parseInt(sel.getAttribute('data-qty') || '1', 10);
          var packName = sel.getAttribute('data-pack-name') || '';

          if (!variantId) {
            window.location.href = '/collections/all';
            return;
          }

          var origText = addBtn.textContent;
          addBtn.disabled = true;
          addBtn.textContent = 'Agregando al carrito...';

          fetch((window.routes && window.routes.cart_add_url ? window.routes.cart_add_url : '/cart/add') + '.js', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              items: [
                {
                  id: parseInt(variantId, 10),
                  quantity: qty,
                  properties: { Pack: packName },
                },
              ],
            }),
          })
            .then(function (res) {
              if (!res.ok) throw new Error('cart_error');
              window.location.href = (window.routes && window.routes.cart_url) || '/cart';
            })
            .catch(function () {
              window.location.href = '/collections/all';
            })
            .finally(function () {
              addBtn.disabled = false;
              addBtn.textContent = origText;
            });
        });
      }

      var initial = getSelected();
      if (initial) syncSelection(initial);
    });

    // Standalone WhatsApp product buttons
    document.querySelectorAll('[data-elara-pdp-wa]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var title = btn.getAttribute('data-product-title') || document.title;
        var form = btn.closest('.product__info-container');
        var qty = 1;
        if (form) {
          var q = form.querySelector('input[name="quantity"]');
          if (q && parseInt(q.value, 10) > 0) qty = parseInt(q.value, 10);
        }
        var msg =
          'Hola Elara, quiero comprar por WhatsApp: ' +
          title +
          ' (Cantidad: ' +
          qty +
          '). ¿Me confirmas el total en Bs. a tasa BCV y datos de Pago Móvil? Mi ciudad es: ';
        window.open(buildWhatsAppUrl(msg), '_blank', 'noopener');
      });
    });
  }

  // Clean non-blocking Cookie Banner
  function initCookies() {
    var banner = document.getElementById('ElaraCookieBanner');
    if (!banner) return;
    var STORAGE_KEY = 'elara_cookie_consent_v1';
    try {
      if (localStorage.getItem(STORAGE_KEY)) return;
    } catch (e) {}

    banner.hidden = false;

    banner.querySelectorAll('[data-cookie-choice]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var choice = btn.getAttribute('data-cookie-choice');
        try {
          localStorage.setItem(STORAGE_KEY, choice);
        } catch (e) {}
        banner.hidden = true;
      });
    });
  }

  // Hero Carousel + Bundle Mini-Gallery
  function initCarouselAndGallery() {
    document.querySelectorAll('[data-elara-carousel]').forEach(function (root) {
      var slides = root.querySelectorAll('[data-elara-slide]');
      var dots = root.querySelectorAll('[data-elara-dot]');
      var prev = root.querySelector('[data-elara-prev]');
      var next = root.querySelector('[data-elara-next]');
      if (slides.length < 2) return;

      var idx = 0;
      var timer = null;

      function goTo(n) {
        idx = (n + slides.length) % slides.length;
        slides.forEach(function (s, i) {
          s.classList.toggle('is-active', i === idx);
        });
        dots.forEach(function (d, i) {
          d.classList.toggle('is-active', i === idx);
        });
      }

      function restartAuto() {
        if (timer) clearInterval(timer);
        timer = setInterval(function () {
          goTo(idx + 1);
        }, 6500);
      }

      if (prev) {
        prev.addEventListener('click', function () {
          goTo(idx - 1);
          restartAuto();
        });
      }
      if (next) {
        next.addEventListener('click', function () {
          goTo(idx + 1);
          restartAuto();
        });
      }
      dots.forEach(function (d, i) {
        d.addEventListener('click', function () {
          goTo(i);
          restartAuto();
        });
      });

      restartAuto();
    });

    document.querySelectorAll('[data-elara-thumb]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wrap = btn.closest('.elara-bundle-media');
        if (!wrap) return;
        var mainImg = wrap.querySelector('[data-elara-gallery-main], .elara-bundle-main-img');
        var src = btn.getAttribute('data-elara-thumb');
        if (mainImg && src) mainImg.setAttribute('src', src);
        wrap.querySelectorAll('[data-elara-thumb]').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
      });
    });
    document.querySelectorAll('[data-elara-pdp-gallery]').forEach(function (gallery) {
      var mainImg = gallery.querySelector('[data-elara-pdp-main]');
      var captionEl = gallery.querySelector('[data-elara-pdp-caption]');
      var counterEl = gallery.querySelector('[data-elara-pdp-counter]');
      var thumbs = gallery.querySelectorAll('[data-elara-pdp-thumb]');
      var prev = gallery.querySelector('[data-elara-pdp-prev]');
      var next = gallery.querySelector('[data-elara-pdp-next]');
      if (!mainImg || !thumbs.length) return;

      var idx = 0;

      function show(n) {
        idx = (n + thumbs.length) % thumbs.length;
        var active = thumbs[idx];
        var src = active.getAttribute('data-src');
        var cap = active.getAttribute('data-caption') || '';
        if (src) mainImg.setAttribute('src', src);
        if (captionEl) captionEl.textContent = cap;
        if (counterEl) counterEl.textContent = idx + 1 + ' / ' + thumbs.length;
        thumbs.forEach(function (t, i) {
          t.classList.toggle('is-active', i === idx);
        });
      }

      thumbs.forEach(function (t, i) {
        t.addEventListener('click', function () {
          show(i);
        });
      });
      if (prev) prev.addEventListener('click', function () { show(idx - 1); });
      if (next) next.addEventListener('click', function () { show(idx + 1); });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    fetchBcvRate();
    initBundles();
    initCookies();
    initCarouselAndGallery();

    // Re-apply Bs. conversion only on cart/variant updates with safe debounce (zero CPU loop)
    var debounceTimer = null;
    var cartDrawer = document.querySelector('cart-drawer');
    if (cartDrawer && cfg.bcvEnabled) {
      var observer = new MutationObserver(function () {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(function () {
          observer.disconnect();
          renderAllPrices(currentRate);
          observer.observe(cartDrawer, { childList: true, subtree: true });
        }, 200);
      });
      observer.observe(cartDrawer, { childList: true, subtree: true });
    }
  });
})();
