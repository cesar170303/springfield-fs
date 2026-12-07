import { describe, expect, it } from 'vitest'
import { seoFiles, siteUrlFrom } from './seo-files.mjs'

describe('seoFiles', () => {
  it('robots.txt deja las páginas públicas, cierra las que piden sesión y apunta al sitemap', () => {
    const { robots } = seoFiles('https://springfield.example')

    expect(robots).toContain('User-agent: *')
    for (const path of ['/jugador/', '/partidos', '/rankings', '/votar', '/admin']) {
      expect(robots).toContain(`Disallow: ${path}`)
    }
    expect(robots).not.toMatch(/^Disallow: \/$/m)
    expect(robots).toContain('Sitemap: https://springfield.example/sitemap.xml')
  })

  it('el sitemap lista solo el inicio, la privacidad y los términos', () => {
    const { sitemap } = seoFiles('https://springfield.example')

    const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])
    expect(urls).toEqual([
      'https://springfield.example/',
      'https://springfield.example/privacidad',
      'https://springfield.example/terminos',
    ])
    expect(sitemap).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/)
  })

  it('sin dominio (build local) no hay sitemap ni línea Sitemap', () => {
    const { robots, sitemap } = seoFiles('')

    expect(sitemap).toBeNull()
    expect(robots).not.toContain('Sitemap:')
  })
})

describe('siteUrlFrom', () => {
  it('prefiere VITE_SITE_URL, si no usa el dominio de producción de Vercel y si no, vacío', () => {
    expect(siteUrlFrom({ VITE_SITE_URL: 'https://a.es/', VERCEL_PROJECT_PRODUCTION_URL: 'b.app' })).toBe('https://a.es')
    expect(siteUrlFrom({ VERCEL_PROJECT_PRODUCTION_URL: 'b.vercel.app' })).toBe('https://b.vercel.app')
    expect(siteUrlFrom({})).toBe('')
  })
})
