/** First-paint fallback if the main stylesheet is late or 404s (Twitter in-app, 404.html). */
export const CRITICAL_CSS = `
html,body{background:#000000;color:#ffffff;margin:0}
body{min-height:100%;display:flex;flex-direction:column}
@layer base{a{color:#ffffff;text-decoration:none}}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.sr-only:focus,.sr-only:focus-visible{position:absolute;width:auto;height:auto;margin:0;overflow:visible;clip:auto;white-space:nowrap;left:1rem;top:1rem;z-index:100;border-radius:999px;background:var(--accent,#a9a9b4);color:var(--accent-ink,#000);padding:.5rem .75rem}
header.header-bar{position:fixed;top:0;left:0;right:0;z-index:50;background:linear-gradient(to bottom,rgb(0 0 0/0) 0%,rgb(0 0 0/0) 25%,rgb(0 0 0/.35) 50%,rgb(0 0 0/.75) 72%,rgb(0 0 0/.95) 88%,#000 100%) 0 0/100% 100% no-repeat,url("/header-bg.jpg") center/cover no-repeat,#000;overflow:visible}
@media (max-width:767px){header.header-bar{background-size:100% 100%,1672px 320px}}
header.header-bar .header-primary{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:.25rem;max-width:80rem;margin-inline:auto;padding:.5rem .75rem}
header.header-bar .header-primary>:last-child{display:flex;align-items:center;justify-content:flex-end;min-width:0}
.site-logo-link{display:inline-flex;align-items:center;flex-shrink:0}
footer .site-logo-mark{max-height:58px;height:58px;width:auto;object-fit:contain}
header.header-bar .site-logo-mark{height:var(--logo-max,64px);width:auto;object-fit:contain}
.header-spacer{height:calc(env(safe-area-inset-top) + var(--logo-max,64px) + 2*var(--header-pad,6px) + var(--header-nav-h,48px) + 1px)}
header.header-bar>[aria-hidden="true"],
.search-panel-closed{display:none!important}
header.header-bar [role="menu"]:not([data-open="true"]){opacity:0;pointer-events:none;visibility:hidden}
header.header-bar svg,footer svg{width:16px;height:16px;max-width:16px;max-height:16px}
header.header-bar nav.header-nav-wrap{display:block;width:100%;text-align:center;overflow:visible}
header.header-bar .header-nav{display:inline-flex;flex-wrap:nowrap;justify-content:center;width:max-content;max-width:100%;margin-inline:auto;vertical-align:top;overflow:visible;text-align:left}
`.replace(/\s+/g, " ").trim();
