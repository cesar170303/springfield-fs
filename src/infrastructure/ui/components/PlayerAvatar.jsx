/**
 * Foto redonda del jugador o, si no tiene, sus iniciales. Es decorativa (el nombre va al lado): las iniciales se
 * pintan con CSS para que no se lean ni cuenten como texto. `className` cambia el tamaño y el estilo de las iniciales.
 */
export default function PlayerAvatar({ name, photoUrl, className = 'size-8 type-label' }) {
  if (photoUrl) {
    return (
      <img src={photoUrl} alt="" width="32" height="32" className={`${className} shrink-0 rounded-full object-cover`} />
    )
  }
  return (
    <span
      aria-hidden="true"
      data-initials={name.slice(0, 2).toUpperCase()}
      className={`${className} grid shrink-0 place-items-center rounded-full bg-line text-text-muted before:content-[attr(data-initials)]`}
    />
  )
}
