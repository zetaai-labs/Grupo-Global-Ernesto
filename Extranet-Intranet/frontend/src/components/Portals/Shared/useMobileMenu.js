import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * On a phone the side menu is a drawer opened from the top bar (Portal.css, up to 760px; wider screens always
 * show it). It closes after choosing a page, with Escape, or with a tap outside.
 */
export default function useMobileMenu() {
  const { pathname } = useLocation()
  // The page it was opened on: going anywhere else closes it without an extra render.
  const [openedOn, setOpenedOn] = useState(null)
  const open = openedOn === pathname

  const show = useCallback(() => setOpenedOn(pathname), [pathname])
  const close = useCallback(() => setOpenedOn(null), [])

  useEffect(() => {
    if (!open) return undefined
    const button = document.querySelector('.menu-button')
    document.querySelector('.portal-sidebar .sidebar-link')?.focus({ preventScroll: true })
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      close()
      button?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  return { open, show, close }
}
