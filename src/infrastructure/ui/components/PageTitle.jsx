import { useRef } from 'react'
import { gsap, SplitText, useMotion } from '../motion'

/**
 * Titular de cada pantalla: entra letra a letra (docs/SPEC.md §11), igual en todas.
 * La key vuelve a crear el <h1> si cambia el texto: SplitText ha partido el viejo y React no debe tocar esas letras.
 */
export default function PageTitle({ children, className = '' }) {
  const ref = useRef(null)
  useMotion(() => {
    // También en palabras: así el titular solo salta de línea entre palabras, nunca a mitad de una.
    const title = SplitText.create(ref.current, { type: 'words,chars' })
    gsap.from(title.chars, { yPercent: 60, autoAlpha: 0, duration: 0.8, ease: 'power4.out', stagger: 0.075 })
  }, ref)
  return (
    <h1 key={String(children)} ref={ref} className={`type-display ${className}`}>
      {children}
    </h1>
  )
}
