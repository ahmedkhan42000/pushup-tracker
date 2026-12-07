export function Placeholder({ title, eyebrow, note }: { title: string; eyebrow: string; note: string }) {
  return (
    <section className="screen">
      <header className="screen__head">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
      </header>
      <div className="card card--muted">
        <p>{note}</p>
      </div>
    </section>
  )
}
