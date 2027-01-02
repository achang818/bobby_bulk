import { useEffect, useRef } from 'react'
import type { LoggedSet, WeightUnit } from '../domain/models'

type Props = {
  set: LoggedSet
  label: string
  unit: WeightUnit
  onSave: (set: LoggedSet) => void
  onClose: () => void
}

export function EditLoggedSet({ set, label, unit, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  return <dialog className="edit-logged-set" ref={dialog} aria-labelledby="edit-set-title"
    onCancel={onClose} onKeyDown={event => event.stopPropagation()}>
    <form onSubmit={event => {
      event.preventDefault()
      const values = new FormData(event.currentTarget)
      const edited = { ...set, weight: Number(values.get('weight')), reps: Number(values.get('reps')) }
      for (const field of ['rir', 'rpe'] as const) {
        const value = values.get(field)
        if (value === '') delete edited[field]
        else edited[field] = Number(value)
      }
      onSave(edited)
      onClose()
    }}>
      <h2 id="edit-set-title">Edit set</h2>
      <p>{label}</p>
      <div className="edit-set-fields">
        <label>Weight ({unit})<input name="weight" type="number" inputMode="decimal" min="0" step="any" required defaultValue={set.weight}/></label>
        <label>Reps<input name="reps" type="number" inputMode="numeric" min="1" required defaultValue={set.reps}/></label>
        <label>RIR<input name="rir" type="number" inputMode="decimal" min="0" max="5" step="any" placeholder="Optional" defaultValue={set.rir}/></label>
        <label>RPE<input name="rpe" type="number" inputMode="decimal" min="1" max="10" step="any" placeholder="Optional" defaultValue={set.rpe}/></label>
        <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
        <button type="submit" className="primary-button">Save set</button>
      </div>
    </form>
  </dialog>
}
