// robots.txt y sitemap.xml del build. Google solo ve las páginas públicas; el resto pide sesión.
const PUBLIC_PATHS = ['/', '/privacidad', '/terminos']
const PRIVATE_PATHS = ['/jugador/', '/partidos', '/rankings', '/votar', '/admin']

/** Dominio de la web: VITE_SITE_URL o, en Vercel, el de producción (también en las previews). */
export function siteUrlFrom(env) {
  if (env.VITE_SITE_URL) return env.VITE_SITE_URL.replace(/\/+$/, '')
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`
  return ''
}

/** Sin dominio (build local) no hay sitemap: sus URL tienen que ser absolutas. */
export function seoFiles(siteUrl) {
  const robots = [
    'User-agent: *',
    ...PRIVATE_PATHS.map((path) => `Disallow: ${path}`),
    ...(siteUrl ? ['', `Sitemap: ${siteUrl}/sitemap.xml`] : []),
    '',
  ].join('\n')
  const sitemap = siteUrl
    ? [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...PUBLIC_PATHS.map((path) => `  <url><loc>${siteUrl}${path}</loc></url>`),
        '</urlset>',
        '',
      ].join('\n')
    : null
  return { robots, sitemap }
}

/** Plugin de Vite: añade los dos archivos a dist/. */
export function seoFilesPlugin(siteUrl) {
  return {
    name: 'seo-files',
    apply: 'build',
    generateBundle() {
      const { robots, sitemap } = seoFiles(siteUrl)
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots })
      if (sitemap) this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap })
    },
  }
}
