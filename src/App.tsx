import { useEffect, useState } from 'react'
import { TabBar, type Tab } from './components/TabBar'
import { Placeholder } from './screens/Placeholder'
import { Today } from './screens/Today'

const VALID: Tab[] = ['today', 'gym', 'stats', 'settings']

function tabFromHash(): Tab {
  const h = location.hash.slice(1) as Tab
  return VALID.includes(h) ? h : 'today'
}

export default function App() {
  const [tab, setTab] = useState<Tab>(tabFromHash)

  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = (t: Tab) => {
    history.replaceState(null, '', `#${t}`)
    setTab(t)
    window.scrollTo(0, 0)
  }

  return (
    <div className="app">
      <main className="app__main">
        {tab === 'today' && <Today onGo={go} />}
        {tab === 'gym' && (
          <Placeholder eyebrow="Workouts" title="Gym" note="Gym sessions, exercises and templates arrive in step 3." />
        )}
        {tab === 'stats' && (
          <Placeholder eyebrow="Progress" title="Stats" note="Streaks, heatmap, charts and records arrive in step 4." />
        )}
        {tab === 'settings' && (
          <Placeholder eyebrow="Preferences" title="Settings" note="Daily target, reminders and backup arrive in later steps." />
        )}
      </main>
      <TabBar active={tab} onChange={go} />
    </div>
  )
}
