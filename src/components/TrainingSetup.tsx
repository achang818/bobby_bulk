import { useState } from 'react'
import { equipmentLabels, equipmentTags } from '../domain/equipment'
import { exercises } from '../domain/exercises'
import type { Gym, TrainingGoal, UserPreferences } from '../domain/models'
import { schedule } from '../domain/workout-structure'
import '../styles/training-setup.css'

type Setup = NonNullable<UserPreferences['setup']>
type Props = {
  preferences: UserPreferences
  gym: Gym
  onSave: (preferences: UserPreferences, gym: Gym) => void
}

const goals: TrainingGoal[] = ['Build muscle', 'Get stronger', 'General fitness', 'Aesthetic physique']
const muscles = [...new Set(exercises.flatMap(e => e.primaryMuscles))].sort()

function toggle<T>(items: T[], item: T) {
  return items.includes(item) ? items.filter(value => value !== item) : [...items, item]
}

export function TrainingSetup(props: Props) {
  const [open, setOpen] = useState(false)
  return <section className="training-setup">
    <button className="setup-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
      {props.preferences.setup ? 'Edit training setup' : 'Personalize your workout'}
      <span aria-hidden="true">{open ? '−' : '+'}</span>
    </button>
    {open && <SetupForm {...props} onClose={() => setOpen(false)} />}
  </section>
}

function SetupForm({ preferences, gym, onSave, onClose }: Props & { onClose: () => void }) {
  const [setup, setSetup] = useState<Setup>(preferences.setup ?? { experience: 'new', days: 3, split: 'auto' })
  const [selected, setSelected] = useState(preferences.goals)
  const [priorities, setPriorities] = useState(preferences.priorities)
  const [equipment, setEquipment] = useState(gym.equipment)
  return <form onSubmit={event => {
    event.preventDefault()
    onSave({ ...preferences, setup, priorities, goals: selected }, { ...gym, equipment })
    onClose()
  }}>
    <fieldset><legend>Training goals</legend>
      {[...new Set([...goals, ...preferences.goals])].map(goal => <button type="button" key={goal}
        aria-pressed={selected.includes(goal)} onClick={() => setSelected(toggle(selected, goal))}>{goal}</button>)}
    </fieldset>
    <div className="setup-row">
      <label>Experience<select value={setup.experience} onChange={e => setSetup({ ...setup, experience: e.target.value as Setup['experience'] })}>
        <option value="new">Beginner</option><option value="regular">Intermediate</option><option value="experienced">Advanced</option>
      </select></label>
      <label>Days per week<select value={setup.days} onChange={e => setSetup({ ...setup, days: Number(e.target.value) })}>
        {[1,2,3,4,5,6,7].map(n => <option key={n}>{n}</option>)}
      </select></label>
    </div>
    <label>Preferred split<select value={setup.split} onChange={e => setSetup({ ...setup, split: e.target.value as Setup['split'] })}>
      <option value="auto">Choose for me</option><option value="full">Full body</option>
      <option value="upper-lower">Upper / Lower</option><option value="push-pull-legs">Push / Pull / Legs</option>
    </select></label>
    <small>Rotation · {schedule(setup).join(' → ')}</small>
    <fieldset><legend>Available at {gym.name}</legend>
      {equipmentTags.filter(tag => tag !== 'bodyweight').map(tag => <button type="button" key={tag}
        aria-pressed={equipment.includes(tag)} onClick={() => setEquipment(toggle(equipment, tag))}>{equipmentLabels[tag]}</button>)}
    </fieldset>
    <details><summary>Muscle priorities (optional)</summary>
      <fieldset><legend>Choose in priority order</legend>
        {[...new Set([...priorities, ...muscles])].map(m => <button type="button" key={m} aria-pressed={priorities.includes(m)}
          onClick={() => setPriorities(toggle(priorities, m))}>{priorities.includes(m) && (priorities.indexOf(m) + 1) + '. '}{m}</button>)}
      </fieldset>
    </details>
    <div className="setup-row"><button className="primary-button">Save setup</button>
      <button className="text-button" type="button" onClick={onClose}>Cancel</button></div>
  </form>
}
