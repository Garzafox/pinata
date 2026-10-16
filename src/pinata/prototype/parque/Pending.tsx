// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// The park's and the garden's loading line while their code downloads (the route's pendingComponent), until the park's
// own Loading or the garden's scene takes over. It imports nothing from three, so it ships in the route's small chunk
// and shows within a round trip on a phone, not after the ~780 modules of the scene have arrived.
import { useEffect, useState } from 'react'
import s from './Park.module.css'

export function Pending({ what }: { what: string }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setSeconds((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <p className={s.loading}>
      Cargando {what}… código · {seconds} s
    </p>
  )
}
