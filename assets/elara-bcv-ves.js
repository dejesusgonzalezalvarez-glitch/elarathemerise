/* ==========================================================================
   ELARA — Minimalist USD Packs, Gallery & Mobile Sticky ATC (Zero External Calls)
   ========================================================================== */
(function () {
  'use strict';

  function formatUsd(amountUsd) {
    var num = Number(amountUsd);
    if (isNaN(num)) return '';
    return '$' + Math.round(num).toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' USD';
  }

  function initBundles() {
    document.querySelectorAll('[data-elara-bundle-widget]').forEach(function (widget) {
      var cards = widget.querySelectorAll('[data-elara-bundle-option]');
      var addBtn = widget.querySelector('[data-elara-bundle-add]');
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

        // Sync native Shopify product quantity input on PDP
        var pdpContainer = widget.closest('.product__info-container');
        if (pdpContainer) {
          var qtyInput = pdpContainer.querySelector('input[name="quantity"]');
          if (qtyInput) {
            qtyInput.value = String(qty);
            qtyInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }

        // Sync Mobile Sticky ATC Bar
        var stickyPack = document.querySelector('[data-elara-sticky-pack]');
        var stickyPrice = document.querySelector('[data-elara-sticky-price]');
        if (stickyPack) stickyPack.textContent = packName;
        if (stickyPrice && !isNaN(totalUsd)) stickyPrice.textContent = formatUsd(totalUsd);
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
          addBtn.textContent = 'Añadiendo...';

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

    // Mobile Sticky ATC reparented directly to document.body for reliable position:fixed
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

  function initGalleries() {
    document.querySelectorAll('[data-elara-pdp-gallery]').forEach(function (gallery) {
      var mainImg = gallery.querySelector('[data-elara-pdp-main]');
      var thumbs = gallery.querySelectorAll('[data-elara-pdp-thumb]');
      var prev = gallery.querySelector('[data-elara-pdp-prev]');
      var next = gallery.querySelector('[data-elara-pdp-next]');
      if (!mainImg || !thumbs.length) return;

      var idx = 0;

      function show(n) {
        idx = (n + thumbs.length) % thumbs.length;
        var src = thumbs[idx].getAttribute('data-src');
        if (src) mainImg.setAttribute('src', src);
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

  function roundMoneyTextToInteger(text) {
    if (!text) return text;
    // Matches amounts with decimals in Spanish (1.234,56) or US (1,234.56) format, USD or Bs.
    return String(text).replace(/(\d[\d.,]*?)([.,])(\d{2})(?=\s*(?:USD|VES|Bs\.?|\$|€)?(?:\s|$|[·)]))/g, function (_, intPart, sep, decPart) {
      var normalized = intPart.replace(/[.,]/g, '') + '.' + decPart;
      var rounded = Math.round(parseFloat(normalized));
      if (isNaN(rounded)) return intPart;
      var locale = sep === ',' ? 'es-VE' : 'en-US';
      try {
        return rounded.toLocaleString(locale, { maximumFractionDigits: 0 });
      } catch (e) {
        return String(rounded);
      }
    });
  }

  function enforceIntegerPrices() {
    document
      .querySelectorAll(
        '.price-item, .totals__total-value, .cart-item__price-wrapper .price--end, .cart-item__old-price, .cart-item__final-price, .discounts__discount, .elara-bundle-card__now, .elara-bundle-card__compare'
      )
      .forEach(function (el) {
        if (el.children.length > 0) return;
        var curr = el.textContent || '';
        var next = roundMoneyTextToInteger(curr);
        if (next !== curr) el.textContent = next;
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initBundles();
    initGalleries();
    enforceIntegerPrices();

    var debounceTimer = null;
    var cartDrawer = document.querySelector('cart-drawer, main-cart-items, #main-cart-footer');
    if (cartDrawer) {
      var observer = new MutationObserver(function () {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(function () {
          observer.disconnect();
          enforceIntegerPrices();
          observer.observe(cartDrawer, { childList: true, subtree: true });
        }, 180);
      });
      observer.observe(cartDrawer, { childList: true, subtree: true });
    }
  });
})();
