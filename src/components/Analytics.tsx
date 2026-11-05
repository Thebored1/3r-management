import type { AnalyticsConfig } from "@/lib/analytics";

// ============================================================
// Emits the analytics snippet for the configured provider.
//
// A server component: the tags are rendered into the initial
// HTML with the request nonce, so they satisfy the nonce-based
// script-src. strict-dynamic then trusts whatever the loader
// pulls in, which is how gtag.js and GTM work at all under this
// policy — see src/lib/analytics.ts for the CSP host side.
//
// Every <script> carries the nonce. An unsigned one is dropped
// by the browser before it runs, which would look like analytics
// silently not firing.
// ============================================================

export function Analytics({
  config,
  nonce,
}: {
  config: AnalyticsConfig;
  nonce?: string;
}) {
  if (config.provider === "none") return null;

  if (config.provider === "plausible") {
    return (
      <script
        defer
        data-domain={config.id}
        src="https://plausible.io/js/script.js"
        nonce={nonce}
      />
    );
  }

  if (config.provider === "gtm") {
    return (
      <script
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html:
            `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});` +
            `var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;` +
            `j.src='https://www.googletagmanager.com/gtm.js?id='+i;` +
            // The nonce is threaded onto the script GTM injects so it, too,
            // satisfies script-src — strict-dynamic covers the chain after it.
            `j.setAttribute('nonce','${nonce ?? ""}');` +
            `f.parentNode.insertBefore(j,f);` +
            `})(window,document,'script','dataLayer','${config.id}');`,
        }}
      />
    );
  }

  // ga4
  return (
    <>
      <script src={`https://www.googletagmanager.com/gtag/js?id=${config.id}`} nonce={nonce} async />
      <script
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html:
            `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}` +
            `gtag('js',new Date());gtag('config','${config.id}');`,
        }}
      />
    </>
  );
}
