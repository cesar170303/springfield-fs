/**
 * Temporada y competición en chips de un toque (Plantilla y Rankings). Recibe lo que devuelve useSeasonFilters. Con
 * `allSeasonsLabel`, el primer chip de temporada es «todas» (id null: el histórico de los rankings).
 */
export default function SeasonChips({ filters, seasonId, competitionId, setSeason, setCompetition, allSeasonsLabel }) {
  if (!filters?.seasons.length) return null
  const seasons = allSeasonsLabel ? [{ id: null, name: allSeasonsLabel }, ...filters.seasons] : filters.seasons
  return (
    // Más hueco entre las dos filas que entre los chips, para que se lean como dos grupos.
    <div className="flex flex-col gap-4 md:flex-row md:gap-10">
      <Chips label="Temporada" options={seasons} selected={seasonId} onSelect={setSeason} />
      <Chips
        label="Competición"
        options={[{ id: null, name: 'Todas' }, ...filters.competitions]}
        selected={competitionId}
        onSelect={setCompetition}
      />
    </div>
  )
}

/** Una fila de chips. En el móvil se desliza de lado si no cabe (sin mover la página). */
function Chips({ label, options, selected, onSelect }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0"
    >
      {options.map((o) => (
        <button
          key={o.id ?? 'all'}
          type="button"
          aria-pressed={o.id === selected}
          onClick={() => onSelect(o.id)}
          className={`min-h-11 shrink-0 rounded-full border px-4 type-small font-semibold whitespace-nowrap ${o.id === selected ? 'border-accent bg-accent text-on-accent' : 'border-border'}`}
        >
          {o.name}
        </button>
      ))}
    </div>
  )
}
