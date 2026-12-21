
import { Roboto } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/auth-provider';
import { Toaster } from '@/components/design-system/Toast';
import { HorizontalDragScrollProvider } from '@/components/design-system/HorizontalDragScrollProvider';

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-roboto',
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className={roboto.variable} suppressHydrationWarning>
      <head>
        <title>Contagem+</title>
        <meta name="description" content="Sistema de gestão de frequência" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-visual" />
        <meta name="theme-color" content="#0F766E" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Contagem+" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="alternate icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font, @next/next/google-font-display */}
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0&display=block" rel="stylesheet" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.addEventListener('error', function(event) {
                var msg = event && (event.message || (event.error && event.error.message));
                if (msg && /Loading chunk|ChunkLoadError/i.test(msg)) {
                  var lastReload = sessionStorage.getItem('contagem_chunk_reload');
                  var now = Date.now();
                  if (!lastReload || (now - parseInt(lastReload, 10)) > 15000) {
                    sessionStorage.setItem('contagem_chunk_reload', String(now));
                    console.warn('ChunkLoadError detectado, recarregando bundles mais recentes...', msg);
                    window.location.reload();
                  }
                }
              });
              
              if ('serviceWorker' in navigator) {
                if (${process.env.NODE_ENV !== 'production'}) {
                  navigator.serviceWorker.getRegistrations().then(function(regs) {
                    for (var i = 0; i < regs.length; i++) {
                      regs[i].unregister();
                    }
                  });
                } else {
                  window.addEventListener('load', function() {
                    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(
                      function(registration) {
                        if (registration.waiting && navigator.serviceWorker.controller) {
                          window.dispatchEvent(new CustomEvent('contagem:sw-update-available'));
                        }
                        registration.addEventListener('updatefound', function() {
                          var installing = registration.installing;
                          if (!installing) return;
                          installing.addEventListener('statechange', function() {
                            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                              window.dispatchEvent(new CustomEvent('contagem:sw-update-available'));
                            }
                          });
                        });
                      },
                      function(err) {
                        console.warn('ServiceWorker registration failed:', err);
                      }
                    );
                  });
                }
              }
            `,
          }}
        />
      </head>
      <body suppressHydrationWarning className="font-sans text-on-background bg-background antialiased selection:bg-primary selection:text-on-primary">
        <AuthProvider>
          <HorizontalDragScrollProvider />
          {children}
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
