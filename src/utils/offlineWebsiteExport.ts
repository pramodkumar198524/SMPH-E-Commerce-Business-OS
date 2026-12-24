import { Order, Product, PublicStoreSettings, ServiceOffering } from '../types/commerce';
import { sanitizeId } from './commerceHelpers';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadOfflineWebsiteHtml(
  settings: PublicStoreSettings,
  products: Product[],
  services: ServiceOffering[],
  liveAppUrl: string,
): void {
  const publishedProducts = products.filter((p) => p.isPublished);
  const activeServices = services.filter((s) => s.isActive);
  const whatsappDigits = settings.whatsappNumber.replace(/\D/g, '');
  const cleanLiveUrl = liveAppUrl.startsWith('http') ? liveAppUrl : `https://${settings.customDomain}`;

  const productCardsHtml = publishedProducts
    .map((p) => {
      const waText = encodeURIComponent(
        `Namaste ${settings.storeName}! I want to order ${p.name} (SKU: ${p.sku}) @ Rs.${p.price}`,
      );
      const waHref = `https://wa.me/${whatsappDigits}?text=${waText}`;
      return `
      <article class="card" data-name="${escapeHtml(p.name.toLowerCase())}">
        <div class="card-body">
          <div class="title">${escapeHtml(p.name)}</div>
          <div class="meta">GST ${p.gstRate}% &bull; ${p.stock > 0 ? `${p.stock} ${escapeHtml(p.unit)} in stock` : 'Out of stock'}</div>
          <div class="price-row">
            <div>
              <span class="price">&#8377;${p.price.toLocaleString('en-IN')}</span>
              ${p.mrp > p.price ? `<span class="mrp">&#8377;${p.mrp.toLocaleString('en-IN')}</span>` : ''}
            </div>
            <a class="btn-wa" href="${waHref}" target="_blank" rel="noopener noreferrer">Order</a>
          </div>
        </div>
      </article>`;
    })
    .join('\n');

  const servicesHtml = activeServices
    .map((s) => {
      const waText = encodeURIComponent(
        `Namaste ${settings.storeName}! I want to book service: ${s.name} (Rs.${s.price})`,
      );
      return `
      <div class="srv-card">
        <div>
          <div class="title">${escapeHtml(s.name)}</div>
          <div class="meta">${s.durationMins} mins &bull; GST ${s.gstRate}%</div>
        </div>
        <div class="srv-right">
          <div class="price">&#8377;${s.price.toLocaleString('en-IN')}</div>
          <a class="btn-wa" href="https://wa.me/${whatsappDigits}?text=${waText}" target="_blank" rel="noopener noreferrer">Book</a>
        </div>
      </div>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(settings.storeName)} — Portable Storefront</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #F9F9F8; color: #1c1917; }
    header { background: #064e3b; color: #fff; padding: 16px 20px; position: sticky; top: 0; z-index: 10; }
    .hdr-inner { max-width: 1120px; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .brand { font-size: 20px; font-weight: 700; }
    .sub { font-size: 12px; color: #a7f3d0; margin-top: 2px; }
    .live-link { background: #fff; color: #064e3b; text-decoration: none; padding: 8px 14px; border-radius: 8px; font-size: 12px; font-weight: 700; }
    main { max-width: 1120px; margin: 0 auto; padding: 20px 14px 48px; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; margin-bottom: 16px; }
    .search { width: 100%; max-width: 340px; padding: 10px 12px; border: 1px solid #d6d3d1; border-radius: 8px; font-size: 14px; background: #fff; }
    .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    @media (min-width: 768px) { .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; } }
    @media (min-width: 1024px) { .grid { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
    .card { background: #fff; border: 1px solid #e7e5e4; border-radius: 12px; display: flex; flex-direction: column; }
    .card-body { padding: 12px; display: flex; flex-direction: column; justify-content: space-between; height: 100%; gap: 8px; }
    .title { font-size: 13px; font-weight: 600; line-height: 1.3; }
    .meta { font-size: 11px; color: #78716c; }
    .price-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-top: 8px; border-top: 1px solid #f5f5f4; }
    .price { font-size: 14px; font-weight: 700; color: #1c1917; }
    .mrp { font-size: 11px; color: #a8a29e; text-decoration: line-through; margin-left: 4px; }
    .btn-wa { display: inline-block; background: #064e3b; color: #fff; text-decoration: none; font-size: 11px; font-weight: 600; padding: 6px 10px; border-radius: 6px; white-space: nowrap; }
    .section-title { font-size: 18px; font-weight: 700; margin: 28px 0 12px; }
    .srv-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
    .srv-card { background: #fff; border: 1px solid #e7e5e4; border-radius: 12px; padding: 14px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .srv-right { text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
    footer { text-align: center; font-size: 12px; color: #78716c; padding: 20px; border-top: 1px solid #e7e5e4; background: #fff; }
  </style>
</head>
<body>
  <header>
    <div class="hdr-inner">
      <div>
        <div class="brand">${escapeHtml(settings.storeName)}</div>
        <div class="sub">${escapeHtml(settings.storeCity)}, ${escapeHtml(settings.storeState)} &bull; GSTIN ${escapeHtml(settings.gstin)} &bull; Works Offline</div>
      </div>
      <a class="live-link" href="${escapeHtml(cleanLiveUrl)}" target="_blank" rel="noopener noreferrer">Open Live App &amp; Checkout</a>
    </div>
  </header>
  <main>
    <div class="toolbar">
      <div>
        <strong>Catalogue (${publishedProducts.length} products)</strong>
        <div class="meta">Tap Order on any product to send your order directly on WhatsApp (${escapeHtml(settings.whatsappNumber)})</div>
      </div>
      <input class="search" type="search" id="q" placeholder="Search products..." oninput="filterCards()" />
    </div>
    <section class="grid" id="grid">
      ${productCardsHtml}
    </section>
    ${activeServices.length > 0 ? `<h2 class="section-title">Bookable Services</h2><section class="srv-list">${servicesHtml}</section>` : ''}
  </main>
  <footer>
    ${escapeHtml(settings.storeName)} &bull; Free delivery above &#8377;${settings.freeShippingAbove} &bull; Live Store: <a href="${escapeHtml(cleanLiveUrl)}">${escapeHtml(cleanLiveUrl)}</a>
  </footer>
  <script>
    function filterCards() {
      var val = (document.getElementById('q').value || '').toLowerCase().trim();
      var cards = document.querySelectorAll('#grid .card');
      for (var i = 0; i < cards.length; i++) {
        var name = cards[i].getAttribute('data-name') || '';
        cards[i].style.display = !val || name.indexOf(val) !== -1 ? 'flex' : 'none';
      }
    }
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const slug = sanitizeId(settings.storeName.toLowerCase()) || 'vyaparbazaar';
  anchor.href = url;
  anchor.download = `${slug}-offline-website.html`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadOfflineDeliveryAppHtml(
  storeName: string,
  storeHubAddress: string,
  orders: Order[],
  deliveryAppUrl: string,
  riderName?: string,
): void {
  const cleanLiveUrl = deliveryAppUrl.startsWith('http')
    ? deliveryAppUrl
    : 'https://vyaparbazaar.in/?app=delivery-boy';
  const activeDeliveries = orders.filter((o) => o.status !== 'cancelled');

  const cardsHtml =
    activeDeliveries.length === 0
      ? '<div class="empty">No active orders loaded in this snapshot. Tap "Open Live Rider App" above to sync live deliveries.</div>'
      : activeDeliveries
          .map((o) => {
            const pickup = o.pickupAddress || storeHubAddress;
            const mapsHref = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
              pickup,
            )}&destination=${encodeURIComponent(
              `${o.address}, ${o.city || ''} ${o.state} ${o.pincode}`,
            )}`;
            const phoneDigits = o.customerPhone.replace(/\D/g, '');
            const waHref = `https://wa.me/${
              phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits
            }?text=${encodeURIComponent(
              `Namaste ${o.customerName}, your delivery ${o.orderNumber} is on the way!`,
            )}`;
            const productSummary = o.items
              .map((i) => `${i.name} x${i.qty}`)
              .join(', ');
            return `
            <article class="card">
              <div class="card-top">
                <div>
                  <div class="mono">${escapeHtml(o.orderNumber)} &bull; ${escapeHtml(
              o.status.replace(/_/g, ' ').toUpperCase(),
            )}${o.pickupSourceName ? ` &bull; ${escapeHtml(o.pickupSourceName)}` : ''}</div>
                  <div class="name">${escapeHtml(o.customerName)}</div>
                </div>
                <div class="cod ${o.balanceDue > 0 ? 'due' : 'paid'}">${
              o.balanceDue > 0
                ? `Collect &#8377;${o.balanceDue.toLocaleString('en-IN')}`
                : 'Prepaid'
            }</div>
              </div>
              <div class="meta"><strong>Items:</strong> ${escapeHtml(productSummary)}</div>
              ${
                o.pickupAddress
                  ? `<div class="meta"><strong>Pickup:</strong> ${escapeHtml(o.pickupAddress)}</div>`
                  : ''
              }
              <div class="meta"><strong>Drop-off:</strong> ${escapeHtml(o.address)}, ${escapeHtml(
              o.city || '',
            )} ${escapeHtml(o.state)} - ${escapeHtml(o.pincode)}</div>
              ${
                o.deliveryOtp
                  ? `<div class="meta"><strong>Delivery OTP:</strong> <span class="mono">${escapeHtml(
                      o.deliveryOtp,
                    )}</span></div>`
                  : ''
              }
              <div class="actions">
                <a class="btn dark" href="tel:${escapeHtml(o.customerPhone)}">Call Customer</a>
                <a class="btn green" href="${waHref}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
                <a class="btn light" href="${mapsHref}" target="_blank" rel="noopener noreferrer">Google Maps Route</a>
                ${
                  o.externalProductUrl
                    ? `<a class="btn light" href="${escapeHtml(
                        o.externalProductUrl,
                      )}" target="_blank" rel="noopener noreferrer">Product Link</a>`
                    : ''
                }
              </div>
            </article>`;
          })
          .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(storeName)} — Delivery Boy Portable App</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #F9F9F8; color: #1c1917; }
    header { background: #064e3b; color: #fff; padding: 16px 20px; position: sticky; top: 0; z-index: 10; }
    .hdr { max-width: 960px; margin: 0 auto; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }
    .title { font-size: 18px; font-weight: 700; }
    .sub { font-size: 12px; color: #a7f3d0; margin-top: 2px; }
    .sync { background: #fff; color: #064e3b; text-decoration: none; font-size: 12px; font-weight: 700; padding: 8px 14px; border-radius: 8px; }
    main { max-width: 960px; margin: 0 auto; padding: 18px 14px 40px; display: flex; flex-direction: column; gap: 12px; }
    .card { background: #fff; border: 1px solid #e7e5e4; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
    .card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; border-bottom: 1px solid #f5f5f4; padding-bottom: 8px; }
    .mono { font-family: monospace; font-size: 11px; font-weight: 700; color: #064e3b; }
    .name { font-size: 15px; font-weight: 700; margin-top: 2px; }
    .cod { font-size: 13px; font-weight: 700; padding: 4px 10px; border-radius: 6px; white-space: nowrap; }
    .cod.due { background: #fef3c7; color: #92400e; }
    .cod.paid { background: #d1fae5; color: #065f46; }
    .meta { font-size: 12px; color: #57534e; line-height: 1.45; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; padding-top: 6px; }
    .btn { text-decoration: none; font-size: 12px; font-weight: 600; padding: 7px 12px; border-radius: 8px; }
    .btn.dark { background: #1c1917; color: #fff; }
    .btn.green { background: #064e3b; color: #fff; }
    .btn.light { background: #f5f5f4; color: #1c1917; border: 1px solid #e7e5e4; }
    .empty { background: #fff; border: 1px solid #e7e5e4; border-radius: 12px; padding: 24px; text-align: center; font-size: 13px; color: #78716c; }
  </style>
</head>
<body>
  <header>
    <div class="hdr">
      <div>
        <div class="title">${escapeHtml(storeName)} &mdash; Delivery Boy App</div>
        <div class="sub">${riderName ? `Rider: ${escapeHtml(riderName)} &bull; ` : ''}Works on Mobile, Tablet &amp; Desktop &bull; Offline Dispatch Snapshot</div>
      </div>
      <a class="sync" href="${escapeHtml(cleanLiveUrl)}" target="_blank" rel="noopener noreferrer">Open Live Rider App</a>
    </div>
  </header>
  <main>
    ${cardsHtml}
  </main>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const slug = sanitizeId(storeName.toLowerCase()) || 'vyaparbazaar';
  anchor.href = url;
  anchor.download = `${slug}-delivery-boy-app.html`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

