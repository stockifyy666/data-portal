'use client'

import { Component, type ReactNode } from 'react'

type Props = { children: ReactNode; symbol: string }
type State = { hasError: boolean }

export class StockDetailErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl border border-[var(--bg-border)] bg-[var(--bg-card)] p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] flex flex-col items-center justify-center py-16 gap-4 text-center">
          <p className="text-base font-medium" style={{ color: 'var(--text-primary)' }}>
            Unable to load {this.props.symbol} data
          </p>
          <p className="text-sm max-w-sm" style={{ color: 'var(--text-muted)' }}>
            This stock may have incomplete or unavailable data from PSX. Try refreshing or check back later.
          </p>
          <button
            onClick={() => this.setState({ hasError: false })}
            className="px-4 py-2 rounded-xl text-sm font-medium"
            style={{ background: '#FEA500', color: '#1f1300' }}>
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
