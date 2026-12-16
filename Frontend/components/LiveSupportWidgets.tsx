'use client';

import React, { useEffect } from 'react';
import Script from 'next/script';
import { usePathname } from 'next/navigation';

export default function LiveSupportWidgets() {
  const pathname = usePathname();
  const isAdminRoute = pathname ? pathname.startsWith('/admin') : false;

  // Smartsupp Live Chat Key
  const rawSmartsuppKey =
    process.env.NEXT_PUBLIC_SMARTSUPP_KEY?.trim() || '2abb64a1ce770861bb747258d40d2a7444d4f148';
  const hasValidSmartsuppKey = Boolean(
    rawSmartsuppKey &&
      rawSmartsuppKey.length > 5 &&
      !rawSmartsuppKey.toLowerCase().includes('placeholder') &&
      !rawSmartsuppKey.toLowerCase().includes('your_')
  );

  // Sync Smartsupp visibility on route changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (hasValidSmartsuppKey) {
      (window as any)._smartsupp = (window as any)._smartsupp || {};
      (window as any)._smartsupp.key = rawSmartsuppKey;
    }

    if ((window as any).smartsupp) {
      try {
        if (isAdminRoute) {
          (window as any).smartsupp('chat:hide');
        } else {
          (window as any).smartsupp('chat:show');
        }
      } catch {
        // Silently catch if chat API is not fully loaded yet
      }
    }
  }, [rawSmartsuppKey, hasValidSmartsuppKey, isAdminRoute]);

  // Do not render customer support widgets on Admin routes
  if (isAdminRoute) {
    return (
      <style jsx global>{`
        #smartsupp-widget-container,
        #chat-application,
        iframe[title*="Smartsupp"],
        iframe[title*="smartsupp"] {
          display: none !important;
          visibility: hidden !important;
        }
      `}</style>
    );
  }

  return (
    <>
      {hasValidSmartsuppKey && (
        <Script
          id="smartsupp-loader"
          strategy="lazyOnload"
          dangerouslySetInnerHTML={{
            __html: `
              window._smartsupp = window._smartsupp || {};
              window._smartsupp.key = '${rawSmartsuppKey}';
              window.smartsupp || (function(d) {
                var s, c, o = smartsupp = function(){ o._.push(arguments) };
                o._ = [];
                s = d.getElementsByTagName('script')[0];
                c = d.createElement('script');
                c.type = 'text/javascript';
                c.charset = 'utf-8';
                c.async = true;
                c.src = 'https://www.smartsuppchat.com/loader.js?';
                s.parentNode.insertBefore(c, s);
              })(document);
            `,
          }}
        />
      )}

      {/* Global CSS ensuring Smartsupp sits at bottom-right cleanly */}
      <style jsx global>{`
        #smartsupp-widget-container,
        #chat-application {
          bottom: 16px !important;
          right: 16px !important;
          z-index: 9999999 !important;
        }
        @media (min-width: 640px) {
          #smartsupp-widget-container,
          #chat-application {
            bottom: 20px !important;
            right: 20px !important;
          }
        }
      `}</style>
    </>
  );
}
