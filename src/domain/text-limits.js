// Máximo de caracteres de cada texto que escribe el staff. Son los mismos números que los CHECK de la base de datos
// (migraciones 20261206130000_text_limits y 20261204120000_match_venue): si cambias uno, cambia los dos.
export const TEXT_LIMITS = {
  firstName: 60,
  lastName: 60,
  nickname: 30,
  email: 254,
  opponent: 80,
  venue: 120,
  competitionName: 60,
  seasonName: 20,
}
