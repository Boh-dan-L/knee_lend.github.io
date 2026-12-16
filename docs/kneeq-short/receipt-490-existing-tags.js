
  window.APP_CONFIG = {
    landing_id: "knee-thank-you-590",
    pixel_key: "pixel_knee"
  };
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    landing_id: window.APP_CONFIG.landing_id,
    pixel_key: window.APP_CONFIG.pixel_key
  });

(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-TPZT7VDW');

!function (w, d, t) {
  w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(
var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script")
;n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};


  ttq.load('D3TU13JC77U1STIORTPG');
  ttq.page();
}(window, document, 'ttq');


(function () {
  var params = new URLSearchParams(window.location.search);
  var eventId = params.get("event_id");
  var orderRef = params.get("order_ref");
  var value = parseFloat(params.get("value")) || 0;
  var currency = params.get("currency") || "UAH";

  if (!eventId || !orderRef) return;

  // захист від повторного фаєру при F5
  var dedupKey = "meta_purchase_fired_" + orderRef;
  if (sessionStorage.getItem(dedupKey)) return;
  sessionStorage.setItem(dedupKey, "1");

  // пуш у dataLayer для GTM
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: "meta_purchase",
    landing_id: window.APP_CONFIG?.landing_id || null,
    pixel_key: window.APP_CONFIG?.pixel_key || null,
    purchase: {
      event_id: eventId,
      order_ref: orderRef,
      value: value,
      currency: currency
    }
  });
})();
