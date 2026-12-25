const OPEN = 'parque.info.open'

export function loadInfoOpen(): boolean {
  try {
    return localStorage.getItem(OPEN) === '1'
  } catch {
    return false
  }
}

export function saveInfoOpen(open: boolean) {
  try {
    localStorage.setItem(OPEN, open ? '1' : '0')
  } catch {
    // private window: it starts closed next time
  }
}
