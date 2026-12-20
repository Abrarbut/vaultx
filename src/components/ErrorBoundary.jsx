import { Component } from "react"
import { Button } from "@/components/ui/button"

export default class ErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err) {
    // Never log in production: errors can contain decrypted values
    if (import.meta.env.DEV) console.error(err)
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="flex h-screen flex-col items-center justify-center gap-3 p-4 text-center">
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">Your data is safe. Reload to continue.</p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </div>
    )
  }
}
