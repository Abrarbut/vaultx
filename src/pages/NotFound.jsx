import { Link } from "react-router-dom"

export default function NotFound() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <Link to="/" className="underline">Back to Overview</Link>
    </div>
  )
}
