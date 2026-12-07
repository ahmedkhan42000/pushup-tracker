/** Big number with − / + buttons and an editable field. */
export function NumberPicker({
  value,
  onChange,
  step = 1,
  min = 1,
  max = 9999,
  unit,
}: {
  value: number
  onChange: (n: number) => void
  step?: number
  min?: number
  max?: number
  unit?: string
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)))
  return (
    <div className="picker">
      <button type="button" className="picker__btn" aria-label={`Minus ${step}`} onClick={() => onChange(clamp(value - step))}>
        −
      </button>
      <label className="picker__field">
        <input
          type="number"
          inputMode="numeric"
          pattern="[0-9]*"
          value={Number.isNaN(value) ? '' : value}
          onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
          onBlur={() => onChange(clamp(Number.isNaN(value) ? min : value))}
          onFocus={(e) => e.target.select()}
        />
        {unit && <span>{unit}</span>}
      </label>
      <button type="button" className="picker__btn" aria-label={`Plus ${step}`} onClick={() => onChange(clamp((Number.isNaN(value) ? 0 : value) + step))}>
        +
      </button>
    </div>
  )
}
