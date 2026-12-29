
import { Roboto } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/auth-provider';
import { Toaster } from '@/components/design-system/Toast';
import { HorizontalDragScrollProvider } from '@/components/design-system/HorizontalDragScrollProvider';
import { DynamicThemeColor } from '@/components/layout/DynamicThemeColor';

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
        <meta name="robots" content="noindex, nofollow" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-visual" />
        <meta name="theme-color" content="#FFFFFF" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Contagem+" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="alternate icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <script
          src="/sw-bootstrap.js"
          data-prod={process.env.NODE_ENV === 'production' ? '1' : '0'}
          defer
        />
      </head>
      <body suppressHydrationWarning className="font-sans text-on-background bg-background antialiased selection:bg-primary selection:text-on-primary">
        <AuthProvider>
          <DynamicThemeColor />
          <HorizontalDragScrollProvider />
          {children}
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
