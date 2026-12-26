// Public configuration only. Set to the exact HTTPS Render service origin after deployment.
// Empty means same-origin on a Node-hosted frontend; GitHub Pages requires an explicit value.
// Pages uses Render; Local and Node-hosted frontends retain same-origin requests.
globalThis.CRM_PUBLIC_CONFIG=Object.freeze({
  // Same-origin PNG, SVG or WebP; blank keeps the temporary F mark.
  brandLogoUrl:'',
  apiBaseUrl:globalThis.location?.hostname==='mphbc.github.io'?'https://future-ak-one.onrender.com':''
});
