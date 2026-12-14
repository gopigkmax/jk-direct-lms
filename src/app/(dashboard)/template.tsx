/** Each section eases in as you switch to it, instead of snapping into place. */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>
}
