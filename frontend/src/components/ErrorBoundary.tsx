import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  message: string
  retry: string
}

export class ErrorBoundary extends Component<Props, { broken: boolean }> {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  render() {
    if (!this.state.broken) return this.props.children
    return (
      <div className="p-10 text-center">
        <p className="mb-4 font-medium">{this.props.message}</p>
        <button className="bg-brand rounded-lg px-4 py-2.5 text-sm font-semibold text-white" onClick={() => location.reload()}>
          {this.props.retry}
        </button>
      </div>
    )
  }
}
