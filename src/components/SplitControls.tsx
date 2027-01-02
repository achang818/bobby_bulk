import type { TodaysContext, WorkoutTemplate } from '../domain/models'
import type { splitDay } from '../domain/split-day'

type Props = {
  plans: WorkoutTemplate[]
  rotation: WorkoutTemplate[]
  selection: ReturnType<typeof splitDay>
  context: TodaysContext
  onChange: (context: TodaysContext) => void
  onOrder: (ids: string[]) => void
}

export function SplitControls({ plans, rotation, selection, context, onChange, onOrder }: Props) {
  if (!plans.length) return null
  const ids = rotation.map(plan => plan.id)
  const { day, next, mode } = selection
  function moveUp(index: number) {
    const order = [...ids]
    order.splice(index - 1, 0, ...order.splice(index, 1))
    onOrder(order)
  }
  return <section className="split-controls" aria-label="Workout selection">
    {day && <>
      <div className="split-modes">
        {(['follow', 'guided', 'freestyle'] as const).map((value, index) =>
          <button key={value} aria-pressed={mode === value} onClick={() => onChange({ ...context, workoutMode: value })}>
            {['Follow my split', 'Recommended', 'Freestyle'][index]}
          </button>)}
      </div>
      {mode !== 'freestyle' && <div className="split-choice">
        <label>Today <select value={day.id} onChange={e => onChange({ ...context, splitDayId: e.target.value })}>
          {rotation.map(plan => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
        </select></label>
        {next && <span>Next · {next.name}</span>}
        {context.splitDayId && <button className="text-button" onClick={() => onChange({ ...context, splitDayId: undefined })}>Use automatic order</button>}
      </div>}
    </>}
    {selection.last?.id.startsWith('hevy-') && selection.previousDay && <p className="brief-note">
      {selection.last.title} counted as {selection.previousDay.name}. Change this in History.
    </p>}
    <details>
      <summary>{day ? 'Edit rotation' : 'Choose plans for your split'}</summary>
      <p className="brief-note">Finish a split workout to advance. Freestyle sessions leave your place unchanged.</p>
      {[...rotation, ...plans.filter(p => !ids.includes(p.id))].map((plan, i) =>
        <div key={plan.id} className="rotation-item">
          <label><input type="checkbox" checked={ids.includes(plan.id)}
            onChange={e => onOrder(e.target.checked ? [...ids, plan.id] : ids.filter(id => id !== plan.id))}/>{plan.name}</label>
          {i > 0 && i < ids.length && <button className="text-button" aria-label={'Move up ' + plan.name} onClick={() => moveUp(i)}>↑ Move up</button>}
        </div>)}
    </details>
  </section>
}
