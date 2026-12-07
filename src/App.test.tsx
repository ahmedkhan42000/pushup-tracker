import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { db } from './db'

function ringValue() {
  return document.querySelector('.ring__value')?.textContent
}

beforeEach(() => {
  history.replaceState(null, '', '/#today')
})

describe('Today page', () => {
  it('starts at 0 of the default target', async () => {
    render(<App />)
    await waitFor(() => expect(document.querySelector('.today__left')?.textContent).toBe('100 to go · target 100'))
    expect(ringValue()).toBe('0')
  })

  it('quick-add buttons log sets and update the ring and list', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: '+10' }))
    await user.click(screen.getByRole('button', { name: '+20' }))
    await waitFor(() => expect(ringValue()).toBe('30'))
    expect(screen.getByText(/70/, { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete set of 20' })).toBeInTheDocument()
    expect(await db.pushupSets.count()).toBe(2)
  })

  it('undo removes the last set', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: '+5' }))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(ringValue()).toBe('0'))
    expect(await db.pushupSets.count()).toBe(0)
  })

  it('custom amount via the add sheet', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /Add pushups/ }))
    const sheet = screen.getByRole('dialog', { name: 'Add pushups' })
    const input = within(sheet).getByRole('spinbutton')
    await user.clear(input)
    await user.type(input, '37')
    await user.click(within(sheet).getByRole('button', { name: 'Save set' }))
    await waitFor(() => expect(ringValue()).toBe('37'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('cannot save an empty or zero amount', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /Add pushups/ }))
    const sheet = screen.getByRole('dialog', { name: 'Add pushups' })
    await user.clear(within(sheet).getByRole('spinbutton'))
    expect(within(sheet).getByRole('button', { name: 'Save set' })).toBeDisabled()
  })

  it('Escape closes the sheet without saving', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /Add pushups/ }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await db.pushupSets.count()).toBe(0)
  })

  it('hitting the target updates the message and streak', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Edit target' }))
    const sheet = screen.getByRole('dialog', { name: 'Daily target' })
    await user.click(within(sheet).getByRole('button', { name: '50' }))
    await user.click(within(sheet).getByRole('button', { name: 'Save target' }))
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: '+20' }))
    expect(await screen.findByText('Target hit!')).toBeInTheDocument()
    expect(screen.getByText(/\+10 extra/)).toBeInTheDocument()
    const streak = screen.getByText('Streak', { selector: 'dt' }).nextElementSibling
    expect(streak?.textContent).toBe('1day')
  })

  it('has no settings/sun icon in the top card', async () => {
    render(<App />)
    await screen.findByText(/to go/)
    expect(within(document.querySelector('.hero')!).queryByRole('button')).toBeNull()
  })
})

describe('navigation', () => {
  it('every tab opens its page', async () => {
    const user = userEvent.setup()
    render(<App />)
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const [tab, heading] of [
      ['Gym', 'Gym'],
      ['Stats', 'Stats'],
      ['Settings', 'Settings'],
      ['Today', /Good (morning|afternoon|evening)/],
    ] as const) {
      await user.click(within(nav).getByRole('button', { name: tab }))
      expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
      expect(within(nav).getByRole('button', { name: tab })).toHaveAttribute('aria-current', 'page')
    }
  })
})

describe('Gym page', () => {
  it('full workout: start, pick exercise, log sets, finish, see history', async () => {
    const user = userEvent.setup()
    history.replaceState(null, '', '/#gym')
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /Start workout/ }))
    await user.click(await screen.findByRole('button', { name: /Add exercise/ }))

    const sheet = screen.getByRole('dialog', { name: 'Add exercise' })
    await user.type(within(sheet).getByRole('searchbox'), 'bench')
    await user.click(within(sheet).getByRole('button', { name: /Bench Press/ }))

    const weight = await screen.findByPlaceholderText('Body')
    await user.type(weight, '60')
    await user.click(screen.getByRole('button', { name: 'Add set' }))
    await user.clear(weight)
    await user.type(weight, '62.5')
    await user.click(screen.getByRole('button', { name: 'Add set' }))
    expect(await screen.findByText('62.5 kg')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Finish workout' }))
    expect(await screen.findByText('2 sets')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Start workout/ })).toBeInTheDocument()
  })

  it('can create a custom exercise from the search box', async () => {
    const user = userEvent.setup()
    history.replaceState(null, '', '/#gym')
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /Start workout/ }))
    await user.click(await screen.findByRole('button', { name: /Add exercise/ }))
    const sheet = screen.getByRole('dialog', { name: 'Add exercise' })
    await user.type(within(sheet).getByRole('searchbox'), 'Farmer Walk')
    await user.click(within(sheet).getByRole('button', { name: /Create “Farmer Walk”/ }))
    expect(await screen.findByRole('heading', { name: 'Farmer Walk' })).toBeInTheDocument()
  })

  it('saving and starting a template', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'prompt').mockReturnValue('Push day')
    history.replaceState(null, '', '/#gym')
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /Start workout/ }))
    await user.click(await screen.findByRole('button', { name: /Add exercise/ }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Squat/ }))
    await user.click(await screen.findByRole('button', { name: 'Save as template' }))
    await user.click(screen.getByRole('button', { name: 'Add set' }))
    await user.click(screen.getByRole('button', { name: 'Finish workout' }))

    expect(await screen.findByText('Push day')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(await screen.findByRole('heading', { name: 'Squat' })).toBeInTheDocument()
  })
})

describe('Stats page', () => {
  it('shows totals and the streak from logged data', async () => {
    const { addPushups } = await import('./actions')
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    await addPushups(100, yesterday)
    await addPushups(100)
    history.replaceState(null, '', '/#stats')
    render(<App />)
    const pill = await screen.findByText('all time')
    await waitFor(() => expect(pill.previousElementSibling?.textContent).toBe('200'))
    expect(screen.getByText('streak').previousElementSibling?.textContent).toBe('2')
  })

  it('range switch changes the chart', async () => {
    const user = userEvent.setup()
    history.replaceState(null, '', '/#stats')
    render(<App />)
    await user.click(await screen.findByRole('tab', { name: 'Year' }))
    expect(await screen.findByText(/in the last 12 months/)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Year' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('Settings page', () => {
  it('stepper changes the daily target', async () => {
    const user = userEvent.setup()
    history.replaceState(null, '', '/#settings')
    render(<App />)
    const plus = await screen.findAllByRole('button', { name: 'Plus 5' })
    await user.click(plus[0])
    await waitFor(async () => expect((await db.settings.get('main'))?.dailyTarget).toBe(105))
  })

  it('reminder times can be added and removed', async () => {
    const user = userEvent.setup()
    history.replaceState(null, '', '/#settings')
    render(<App />)
    await user.click(await screen.findByRole('button', { name: '+ Add time' }))
    await waitFor(async () => expect((await db.settings.get('main'))?.reminderTimes).toHaveLength(4))
    await user.click(screen.getByRole('button', { name: 'Remove reminder at 12:00' }))
    await waitFor(async () => expect((await db.settings.get('main'))?.reminderTimes).toEqual(['17:00', '20:00', '21:00']))
  })

  it('clear history asks first and does nothing if cancelled', async () => {
    const user = userEvent.setup()
    const { addPushups } = await import('./actions')
    await addPushups(10)
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    history.replaceState(null, '', '/#settings')
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Delete all pushups and workouts' }))
    expect(confirmSpy).toHaveBeenCalled()
    expect(await db.pushupSets.count()).toBe(1)
  })
})

describe('safety of user text', () => {
  it('renders HTML in exercise names as plain text (no script injection)', async () => {
    const { addCustomExercise, startGymSession } = await import('./actions')
    const id = await addCustomExercise('<img src=x onerror="window.__xss=1">', 'other')
    await startGymSession([id])
    history.replaceState(null, '', '/#gym')
    render(<App />)
    expect(await screen.findByRole('heading', { name: '<img src=x onerror="window.__xss=1">' })).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined()
  })
})
