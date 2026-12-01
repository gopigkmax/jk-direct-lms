/**
 * Smart Topics is the app's signature feature, so every screen inside it (the programme list, a
 * programme, a day, an exam) lives on its own "game world" stage: dark, animated, with its own type.
 * It is the same for students and directors; see .st-stage in globals.css for how the light cards,
 * forms and buttons keep their own colours on top of it.
 */
export default function SmartTopicsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="st-stage min-h-[calc(100vh-7rem)]">
      <span className="st-orb st-orb-a" aria-hidden />
      <span className="st-orb st-orb-b" aria-hidden />
      {children}
    </div>
  )
}
