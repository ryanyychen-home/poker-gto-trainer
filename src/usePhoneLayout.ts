import { useSyncExternalStore } from 'react'

const phoneQuery = '(max-width: 760px)'
function subscribe(change: () => void) {
  const query = window.matchMedia(phoneQuery)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}
export function usePhoneLayout() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(phoneQuery).matches, () => false)
}
