import { useRef, useState, type ReactNode } from 'react'
import { exercises } from '../domain/exercises'
import type { OrderChange } from '../domain/session-editing'

type Props = {
  ids: string[]
  hasSets: boolean
  onEdit: () => void
  onChange: (change: OrderChange) => void
  children: ReactNode
}

export function LoggerExercises({ ids, hasSets, onEdit, onChange, children }: Props) {
  const [editing, setEditing] = useState(false)
  const [message, setMessage] = useState('')
  const toggle = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLOListElement>(null)

  function done() {
    setEditing(false)
    setMessage('')
    toggle.current?.focus()
  }

  function move(index: number, step: -1 | 1, name: string) {
    onChange({ index, step })
    const next = index + step
    setMessage(name + ' moved to position ' + (next + 1) + ' of ' + ids.length)
    requestAnimationFrame(() => {
      const row = list.current?.children[next]
      row?.scrollIntoView({ block: 'nearest' })
      const direction = next === 0 || next === ids.length - 1 ? -step : step
      row?.querySelector<HTMLButtonElement>(direction === -1 ? '.move-up' : '.move-down')?.focus({ preventScroll: true })
    })
  }

  return <>
    {ids.length > 1 && <div className="logger-toolbar">
      <small>{editing ? 'This workout only' : ids.length + ' movements'}</small>
      <button ref={toggle} type="button" className="secondary-button" aria-expanded={editing}
        onClick={() => { if (editing) done(); else { onEdit(); setEditing(true) } }}>
        {editing ? 'Done' : 'Reorder'}
      </button>
    </div>}
    {editing ? <>
      {hasSets && <button type="button" className="text-button logged-order" onClick={() => {
        onChange('logged')
        setMessage('Started exercises moved to the top in first-set order.')
      }}>Use logged order</button>}
      <span role="status" className="sr-only">{message}</span>
      <ol className="logger-order" ref={list} aria-label="Exercise order">
        {ids.map((id, index) => {
          const name = exercises.find(exercise => exercise.id === id)?.name ?? id
          return <li key={id}>
            <span className="logger-exercise-number">{String(index + 1).padStart(2, '0')}</span>
            <strong>{name}</strong>
            <button type="button" className="move-up" aria-label={'Move ' + name + ' up'} disabled={index === 0}
              onClick={() => move(index, -1, name)}>↑</button>
            <button type="button" className="move-down" aria-label={'Move ' + name + ' down'} disabled={index === ids.length - 1}
              onClick={() => move(index, 1, name)}>↓</button>
          </li>
        })}
      </ol>
      {ids.length > 5 && <button type="button" className="secondary-button full" onClick={done}>Done reordering</button>}
    </> : children}
  </>
}
