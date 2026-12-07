import { useEffect, useState } from 'react'
import { TabBar, type Tab } from './components/TabBar'
import { Gym } from './screens/Gym'
import { Settings } from './screens/Settings'
import { Stats } from './screens/Stats'
import { Today } from './screens/Today'
import { CloudSync } from './sync'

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
        {tab === 'gym' && <Gym />}
        {tab === 'stats' && <Stats />}
        {tab === 'settings' && <Settings />}
      </main>
      <TabBar active={tab} onChange={go} />
      <CloudSync />
    </div>
  )
}
