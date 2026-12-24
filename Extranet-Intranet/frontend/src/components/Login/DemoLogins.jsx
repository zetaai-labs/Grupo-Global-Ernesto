import { useEffect, useRef } from 'react'

/**
 * Local development only: /login?as=<key> signs in as a seeded demo account (used by the local
 * role launcher). It shows nothing on the page, and a production build does not contain this file.
 */
const PASSWORD = import.meta.env.VITE_DEMO_PASSWORD || 'Demo@12345'
const DEMO_KEYS = ['admin', 'techadmin', 'hr', 'finance', 'manager', 'employee', 'partner', 'customer', 'supplier', 'investor']

function DemoLogins({ onPick, requested }) {
  const started = useRef(false)

  useEffect(() => {
    if (started.current || !DEMO_KEYS.includes(requested)) return
    started.current = true
    onPick(`${requested}@gmail.com`, PASSWORD)
  }, [requested, onPick])

  return null
}

export default DemoLogins
