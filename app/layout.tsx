import type { Metadata, Viewport } from 'next'
import { Inter, Barlow, Montserrat, Noto_Nastaliq_Urdu } from 'next/font/google'
import { ThemeProvider } from '@/components/providers/ThemeProvider'
import { Toaster } from 'react-hot-toast'
import { Analytics } from '@vercel/analytics/react'
import RegisterServiceWorker from '@/components/pwa/RegisterServiceWorker'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
})

// Ticker symbol names (Chalet-like geometric sans)
const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-ticker',
  display: 'swap',
})

// Urdu (Nastaliq) — used only for Urdu/Arabic-script characters, which Inter
// doesn't have, so English text is unaffected. Not preloaded: most pages have no Urdu.
const urdu = Noto_Nastaliq_Urdu({
  subsets: ['arabic'],
  weight: ['400', '700'],
  variable: '--font-urdu',
  display: 'swap',
  preload: false,
})

export const metadata: Metadata = {
  title: {
    default:  'Stockifyy — Pakistan Stock Market Analytics',
    template: '%s | Stockifyy',
  },
  description:
    'Real-time Pakistan Stock Exchange (PSX) data, charts, ' +
    'and financial analytics powered by Capital Stake.',
  keywords: ['PSX', 'Pakistan Stock Exchange', 'KSE-100', 'stocks', 'heatmap'],
  authors: [{ name: 'Stockifyy' }],
  robots: { index: false, follow: false },
  icons: {
    icon:     [{ url: '/images/google-oauth-logo.ico?v=3', sizes: '32x32', type: 'image/x-icon' }],
    shortcut: '/images/google-oauth-logo.ico?v=3',
    apple:    '/icons/apple-touch-icon.png',
  },
  // Installed app on iPhone (Share → Add to Home Screen): full screen, named Stockifyy
  appleWebApp: { capable: true, title: 'Stockifyy', statusBarStyle: 'black' },
}

// Browser bar and installed-app title bar colour, matching the theme
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)',  color: '#0b1220' },
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
  ],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
    >
      <body className={`${inter.variable} ${barlow.variable} ${montserrat.variable} ${urdu.variable} antialiased`}>
        <ThemeProvider>
          {children}
          <Toaster
            position="bottom-right"
            toastOptions={{
              duration: 3500,
              style: {
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: 500,
              },
              success: {
                iconTheme: { primary: '#FEA500', secondary: '#fff' },
              },
            }}
          />
        </ThemeProvider>
        {/* Vercel Web Analytics — page views only, no cookies or personal data */}
        <Analytics />
        <RegisterServiceWorker />
      </body>
    </html>
  )
}
