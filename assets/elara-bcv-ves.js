/* ==========================================================================
   ELARA — Fluid UX: Instant Pack Sync, No-Reload Cart Drawer, Smart Sticky ATC
   ========================================================================== */
(function () {
  'use strict';

  function formatUsd(amountUsd) {
    var num = Number(amountUsd);
    if (isNaN(num)) return '';
    return '$' + Math.round(num).toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' USD';
  }

  function formatUsdShort(amountUsd) {
    var num = Number(amountUsd);
    if (isNaN(num)) return '';
    return '$' + Math.round(num).toLocaleString('en-US', { maximumFractionDigits: 0 });
  }

  function showToast(message) {
    var toast = document.getElementById('ElaraToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'ElaraToast';
      toast.className = 'elara-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 2800);
  }

  function openCartDrawerFromResponse(responseData) {
    var cartDrawer = document.querySelector('cart-drawer');
    if (cartDrawer && typeof cartDrawer.renderContents === 'function' && responseData && responseData.sections) {
      cartDrawer.classList.remove('is-empty');
      cartDrawer.renderContents(responseData);
      setTimeout(enforceIntegerPrices, 120);
      return true;
    }
    return false;
  }

  function initBundles() {
    document.querySelectorAll('[data-elara-bundle-widget]').forEach(function (widget) {
      var cards = widget.querySelectorAll('[data-elara-bundle-option]');
      var addBtn = widget.querySelector('[data-elara-bundle-add]');
      var feedback = widget.querySelector('[data-elara-feedback]');
      var variantId = widget.getAttribute('data-variant-id') || '';

      function getSelected() {
        return widget.querySelector('[data-elara-bundle-option].is-selected') || cards[0];
      }

      function setFeedback(text, type) {
        if (!feedback) return;
        feedback.textContent = text || '';
        feedback.className = 'elara-feedback' + (type ? ' elara-feedback--' + type : '');
      }

      function syncSelection(card) {
        cards.forEach(function (c) {
          c.classList.remove('is-selected');
          c.setAttribute('aria-checked', 'false');
        });
        card.classList.add('is-selected');
        card.setAttribute('aria-checked', 'true');

        var qty = parseInt(card.getAttribute('data-qty') || '1', 10);
        var packName = card.getAttribute('data-pack-name') || '1 Unidad';
        var totalUsd = parseFloat(card.getAttribute('data-total-usd') || '0');

        // Sync native Shopify product quantity & main PDP price display
        var pdpContainer = widget.closest('.product__info-container');
        if (pdpContainer) {
          var qtyInput = pdpContainer.querySelector('input[name="quantity"]');
          if (qtyInput) {
            qtyInput.value = String(qty);
            qtyInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
          var mainPrice = pdpContainer.querySelector('.price .price-item--regular');
          if (mainPrice && !isNaN(totalUsd) && totalUsd > 0) {
            mainPrice.textContent = formatUsdShort(totalUsd);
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
          setFeedback('', '');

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
                sections: 'cart-drawer,cart-icon-bubble',
                sections_url: window.location.pathname,
              }),
            }
          )
            .then(function (res) {
              return res.json().then(function (data) {
                if (!res.ok) throw new Error(data.description || 'No pudimos añadir el producto.');
                return data;
              });
            })
            .then(function (data) {
              showToast('Añadido al carrito · ' + packName);
              var opened = openCartDrawerFromResponse(data);
              if (!opened) {
                setFeedback('Producto añadido al carrito.', 'ok');
                window.location.href = (window.routes && window.routes.cart_url) || '/cart';
              }
            })
            .catch(function (err) {
              setFeedback(err && err.message ? err.message : 'No pudimos añadir el producto. Intenta nuevamente.', 'error');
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

    // Smart Mobile Sticky ATC: reparent to body and show ONLY when primary Buy button scrolls out of view
    var stickyBar = document.querySelector('.elara-sticky-atc');
    var stickyBtn = document.querySelector('[data-elara-sticky-submit]');
    var nativeSubmit = document.querySelector('product-form button[type="submit"]');
    if (stickyBar && stickyBtn) {
      if (stickyBar.parentNode !== document.body) {
        document.body.appendChild(stickyBar);
      }
      document.body.classList.add('elara-has-sticky-atc');

      if (nativeSubmit && 'IntersectionObserver' in window) {
        var io = new IntersectionObserver(
          function (entries) {
            var isVisible = entries[0] && entries[0].isIntersecting;
            stickyBar.classList.toggle('is-visible', !isVisible);
          },
          { threshold: 0.1 }
        );
        io.observe(nativeSubmit);
      } else {
        stickyBar.classList.add('is-visible');
      }

      stickyBtn.addEventListener('click', function () {
        if (nativeSubmit && !nativeSubmit.disabled) {
          var orig = stickyBtn.textContent;
          stickyBtn.disabled = true;
          stickyBtn.textContent = 'Añadiendo...';
          nativeSubmit.click();
          setTimeout(function () {
            stickyBtn.disabled = false;
            stickyBtn.textContent = orig;
          }, 1200);
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  }

  function initGalleries() {
    document.querySelectorAll('[data-elara-pdp-gallery]').forEach(function (gallery) {
      var track = gallery.querySelector('[data-elara-pdp-track]');
      var slides = gallery.querySelectorAll('.elara-pdp-carousel__slide');
      var thumbs = gallery.querySelectorAll('[data-elara-pdp-thumb]');
      var prev = gallery.querySelector('[data-elara-pdp-prev]');
      var next = gallery.querySelector('[data-elara-pdp-next]');
      if (!track || !slides.length) return;

      var idx = 0;

      function setActiveThumb(n) {
        idx = n;
        thumbs.forEach(function (t, i) {
          var active = i === idx;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-current', active ? 'true' : 'false');
        });
      }

      function scrollToSlide(n) {
        var target = (n + slides.length) % slides.length;
        var slide = slides[target];
        if (slide) {
          track.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' });
        }
        setActiveThumb(target);
      }

      thumbs.forEach(function (t, i) {
        t.addEventListener('click', function () {
          scrollToSlide(i);
        });
      });

      if (prev) prev.addEventListener('click', function () { scrollToSlide(idx - 1); });
      if (next) next.addEventListener('click', function () { scrollToSlide(idx + 1); });

      var scrollTimer = null;
      track.addEventListener(
        'scroll',
        function () {
          if (scrollTimer) clearTimeout(scrollTimer);
          scrollTimer = setTimeout(function () {
            var scrollLeft = track.scrollLeft;
            var closest = 0;
            var minDist = Infinity;
            slides.forEach(function (s, i) {
              var d = Math.abs(s.offsetLeft - scrollLeft);
              if (d < minDist) {
                minDist = d;
                closest = i;
              }
            });
            setActiveThumb(closest);
          }, 80);
        },
        { passive: true }
      );
    });
  }

  function roundMoneyTextToInteger(text) {
    if (!text) return text;
    return String(text).replace(
      /(\d[\d.,]*?)([.,])(\d{2})(?=\s*(?:USD|VES|Bs\.?|\$|€)?(?:\s|$|[·)]))/g,
      function (_, intPart, sep, decPart) {
        var normalized = intPart.replace(/[.,]/g, '') + '.' + decPart;
        var rounded = Math.round(parseFloat(normalized));
        if (isNaN(rounded)) return intPart;
        var locale = sep === ',' ? 'es-VE' : 'en-US';
        try {
          return rounded.toLocaleString(locale, { maximumFractionDigits: 0 });
        } catch (e) {
          return String(rounded);
        }
      }
    );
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
