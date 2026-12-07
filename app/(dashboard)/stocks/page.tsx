import StockBrowser from '@/components/market/StockBrowser'
import { serif } from '@/lib/ui/editorial'

export const metadata = {
  title: 'Stocks — All PSX Securities',
}

export default function StocksPage() {
  return (
    <div className="space-y-6 animate-data">
      <div>
        <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-[1.1] tracking-[-0.01em] font-normal text-[var(--text-primary)]`}>
          Stocks
        </h1>
        <p className="text-sm mt-2 text-[var(--text-secondary)]">
          Every security listed on the Pakistan Stock Exchange
        </p>
      </div>
      <StockBrowser />
    </div>
  )
}
