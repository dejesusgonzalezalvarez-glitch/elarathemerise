/* ==========================================================================
   ELARA VENEZUELA — Live Official BCV Rate (with Date), Bundles, Gallery & Sticky ATC
   ========================================================================== */
(function () {
  'use strict';

  var cfg = window.ELARA_CONFIG || {};
  var CACHE_KEY = 'elara_bcv_rate_v2';
  var CACHE_TTL_MS = 30 * 60 * 1000;
  var manualRate = parseFloat(cfg.bcvFallbackRate);
  var currentRate = !isNaN(manualRate) && manualRate > 1 ? manualRate : null;
  var currentDateLabel = '';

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
    if (!rate || rate <= 1) return formatUsd(usd);
    return formatUsd(usd) + ' · ' + formatBs(usd * rate);
  }

  function formatApiDate(isoStr) {
    if (!isoStr) return '';
    try {
      var d = new Date(isoStr);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch (e) {
      return '';
    }
  }

  function parseShopifyNumber(txt) {
    var clean = String(txt || '').replace(/[^\d.,]/g, '');
    if (!clean) return NaN;
    if (/,\d{2}$/.test(clean)) {
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else if (/\.\d{2}$/.test(clean)) {
      clean = clean.replace(/,/g, '');
    } else {
      clean = clean.replace(/[.,]/g, '');
    }
    return parseFloat(clean);
  }

  function renderAllPrices(rate, dateLabel) {
    currentRate = rate;
    if (dateLabel) currentDateLabel = dateLabel;
    window.ELARA_BCV_RATE = rate;

    var rateText = rate
      ? 'Tasa oficial BCV: Bs. ' +
        Math.round(rate).toLocaleString('es-VE', { maximumFractionDigits: 0 }) +
        (currentDateLabel ? ' · ' + currentDateLabel : '')
      : 'Precios en USD · Consulta equivalencia en Bs. a tasa BCV del día';

    document.querySelectorAll('[data-elara-bcv-display]').forEach(function (el) {
      if (el.textContent !== rateText) el.textContent = rateText;
    });

    // 1. Explicit USD elements in custom Elara sections & bundles
    document.querySelectorAll('[data-elara-usd]').forEach(function (el) {
      var usd = parseFloat(el.getAttribute('data-elara-usd'));
      if (isNaN(usd)) return;
      var prefix = el.getAttribute('data-elara-prefix') || '';
      var suffix = el.getAttribute('data-elara-suffix') || '';
      var out = prefix + formatDualPrice(usd, cfg.bcvEnabled ? rate : null) + suffix;
      if (el.textContent !== out) el.textContent = out;
    });

    if (!cfg.bcvEnabled || !rate) return;
    if (cfg.shopCurrency && cfg.shopCurrency.toUpperCase() === 'VES') return;

    // 2. Native Shopify price elements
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

    // Refresh sticky mobile price if present
    document.querySelectorAll('[data-elara-sticky-price][data-usd]').forEach(function (el) {
      var u = parseFloat(el.getAttribute('data-usd'));
      if (!isNaN(u)) {
        var next = formatDualPrice(u, rate);
        if (el.textContent !== next) el.textContent = next;
      }
    });
  }

  function fetchBcvRate() {
    if (!cfg.bcvEnabled) {
      renderAllPrices(null, '');
      return;
    }

    try {
      var cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && cached.rate && Date.now() - cached.ts < CACHE_TTL_MS) {
        renderAllPrices(cached.rate, cached.dateLabel || '');
        return;
      }
    } catch (e) {}

    if (currentRate) renderAllPrices(currentRate, '');

    fetch('https://ve.dolarapi.com/v1/dolares/oficial')
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        var live = data && (parseFloat(data.promedio) || parseFloat(data.venta));
        var dLabel = data ? formatApiDate(data.fechaActualizacion) : '';
        if (live && live > 1) {
          try {
            sessionStorage.setItem(
              CACHE_KEY,
              JSON.stringify({ rate: live, dateLabel: dLabel, ts: Date.now() })
            );
          } catch (e) {}
          renderAllPrices(live, dLabel);
        } else {
          renderAllPrices(currentRate, '');
        }
      })
      .catch(function () {
        renderAllPrices(currentRate, '');
      });
  }

  function hasValidWhatsApp() {
    var phone = String(cfg.whatsappPhone || '').replace(/[^\d]/g, '');
    return phone.length >= 10;
  }

  function buildWhatsAppUrl(message) {
    var phone = String(cfg.whatsappPhone || '').replace(/[^\d]/g, '');
    if (phone.length < 10) return '/pages/contact';
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message);
  }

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
        var packName = card.getAttribute('data-pack-name') || '1 Unidad';
        var totalUsd = parseFloat(card.getAttribute('data-total-usd') || '0');
        var freeShip = card.getAttribute('data-free-shipping') === 'true';

        // Sync native Shopify product quantity input (if on PDP)
        var pdpContainer = widget.closest('.product__info-container');
        if (pdpContainer) {
          var qtyInput = pdpContainer.querySelector('input[name="quantity"]');
          if (qtyInput) {
            qtyInput.value = String(qty);
            qtyInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }

        // Sync Mobile Sticky ATC Bar if present
        var stickyPack = document.querySelector('[data-elara-sticky-pack]');
        var stickyPrice = document.querySelector('[data-elara-sticky-price]');
        if (stickyPack) stickyPack.textContent = packName;
        if (stickyPrice) {
          stickyPrice.setAttribute('data-usd', String(totalUsd));
          stickyPrice.textContent = formatDualPrice(totalUsd, currentRate);
        }

        if (callout) {
          callout.textContent = freeShip
            ? 'Envío nacional incluido por MRW o Zoom al elegir este pack.'
            : 'Envío nacional por MRW o Zoom (cobro en destino en 1 unidad).';
        }

        if (waBtn && hasValidWhatsApp()) {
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
        card.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            syncSelection(card);
          }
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
          addBtn.textContent = 'Añadiendo al carrito...';

          fetch(
            (window.routes && window.routes.cart_add_url ? window.routes.cart_add_url : '/cart/add') +
              '.js',
            {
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
            }
          )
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

    // Mobile Sticky ATC trigger — reparent to document.body so ancestor transforms never break position:fixed
    var stickyBar = document.querySelector('.elara-sticky-atc');
    var stickyBtn = document.querySelector('[data-elara-sticky-submit]');
    if (stickyBar && stickyBtn) {
      if (stickyBar.parentNode !== document.body) {
        document.body.appendChild(stickyBar);
      }
      document.body.classList.add('elara-has-sticky-atc');
      stickyBtn.addEventListener('click', function () {
        var nativeSubmit = document.querySelector('product-form button[type="submit"]');
        if (nativeSubmit && !nativeSubmit.disabled) {
          nativeSubmit.click();
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  }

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

  function initGalleries() {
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
    initGalleries();

    // Safe debounced observer only on cart-drawer
    var debounceTimer = null;
    var cartDrawer = document.querySelector('cart-drawer');
    if (cartDrawer && cfg.bcvEnabled) {
      var observer = new MutationObserver(function () {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(function () {
          observer.disconnect();
          renderAllPrices(currentRate, currentDateLabel);
          observer.observe(cartDrawer, { childList: true, subtree: true });
        }, 220);
      });
      observer.observe(cartDrawer, { childList: true, subtree: true });
    }
  });
})();
