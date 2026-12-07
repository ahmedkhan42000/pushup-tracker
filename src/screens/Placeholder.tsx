export function Placeholder({ title, eyebrow, note }: { title: string; eyebrow: string; note: string }) {
  return (
    <section className="screen">
      <header className="page-head">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
      </header>
      <div className="card">
        <p className="empty">{note}</p>
      </div>
    </section>
  )
}
