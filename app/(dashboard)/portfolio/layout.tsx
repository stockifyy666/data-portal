import { notFound } from 'next/navigation'
import { SHOW_PORTFOLIO } from '@/lib/features'

// Portfolio is hidden in production for now (announced as "coming soon" in WhatsNewToast):
// there /portfolio shows the 404 page. On localhost (`next dev`) it is enabled for testing.
// Switch: SHOW_PORTFOLIO in lib/features.ts.
export default function PortfolioLayout({ children }: { children: React.ReactNode }) {
  if (!SHOW_PORTFOLIO) notFound()
  return <>{children}</>
}
