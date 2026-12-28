// Recorrido completo de la app contra el Supabase local: el staff crea un partido, lo convoca, apunta los goles y lo
// termina; después un jugador entra y vota a sus compañeros. Navegador real → React → Auth, RLS, RPC y triggers.
import { expect, test } from '@playwright/test'
import { ADMIN, PLAYER } from './accounts.js'

/** AAAA-MM-DD de ayer en hora local: un partido de ayer ya admite resultado y su votación sigue abierta. */
function yesterday() {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function signIn(page, { email, password }) {
  await page.goto('/')
  await page.getByPlaceholder('Correo').fill(email)
  await page.getByPlaceholder('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Plantilla' })).toBeVisible()
}

const nav = (page, name) => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name })

test('del alta del partido a la votación de un jugador', async ({ page }) => {
  const opponent = `E2E ${Date.now()}`

  await test.step('un login con contraseña mala se rechaza', async () => {
    await page.goto('/')
    await page.getByPlaceholder('Correo').fill(ADMIN.email)
    await page.getByPlaceholder('Contraseña').fill('mala-contraseña')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
  })

  await test.step('el staff entra y recorre las pantallas de consulta', async () => {
    await signIn(page, ADMIN)
    await page.locator('a[href^="/jugador/"]').first().click()
    await expect(page.getByRole('link', { name: 'Volver a la plantilla' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    await nav(page, 'Partidos').click()
    await expect(page.getByRole('heading', { name: 'Calendario y resultados' })).toBeVisible()
    await expect(page.getByText('Inter Arganda').first()).toBeVisible()

    await nav(page, 'Rankings').click()
    await expect(page.getByRole('heading', { name: 'Rankings' })).toBeVisible()
  })

  await test.step('crea un partido de ayer con resultado 2-1', async () => {
    await nav(page, 'Admin').click()
    await expect(page.getByRole('heading', { name: 'Panel' })).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Secciones del panel' })
      .getByRole('link', { name: /Partidos/ })
      .click()
    await page.getByRole('link', { name: 'Nuevo partido' }).click()

    await page.getByLabel('Rival').fill(opponent)
    await page.getByLabel('Fecha').fill(yesterday())
    await page.getByLabel('Goles a favor').fill('2')
    await page.getByLabel('Goles en contra').fill('1')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('heading', { name: opponent })).toBeVisible()
    await expect(page.getByText('Partido creado.')).toBeVisible()
  })

  await test.step('convoca a Álvaro, Dani y Navi con sus minutos', async () => {
    const squad = page.getByRole('region', { name: 'Convocatoria' })
    for (const [name, minutes] of [
      ['Álvaro', '40'],
      ['Dani', '30'],
      ['Navi', '30'],
    ]) {
      await squad.getByRole('checkbox', { name }).check()
      await squad.getByLabel(`Minutos de ${name}`).fill(minutes)
    }
    await squad.getByRole('button', { name: 'Guardar convocatoria' }).click()
    await expect(page.getByText('Convocatoria guardada.')).toBeVisible()
    await page.getByRole('link', { name: new RegExp(opponent) }).click()
  })

  await test.step('apunta los dos goles', async () => {
    const goals = page.getByRole('region', { name: 'Goles' })
    await goals.getByRole('button', { name: '+ Gol' }).click()
    await goals.getByRole('group', { name: '¿Quién marcó?' }).getByRole('button', { name: 'Navi' }).click()
    await goals.getByRole('group', { name: '¿Asistencia?' }).getByRole('button', { name: 'Dani' }).click()
    await expect(goals.getByText('Gol añadido.')).toBeVisible()

    await goals.getByRole('button', { name: '+ Gol' }).click()
    await goals.getByRole('group', { name: '¿Quién marcó?' }).getByRole('button', { name: 'Dani' }).click()
    await goals.getByRole('group', { name: '¿Asistencia?' }).getByRole('button', { name: 'Sin asistencia' }).click()
    await expect(goals.getByText('2 de 2 con goleador')).toBeVisible()
  })

  await test.step('termina el partido y abre la votación', async () => {
    await page.getByRole('button', { name: 'Terminar y abrir la votación' }).click()
    await page.getByRole('button', { name: 'Sí, terminar' }).click()
    await expect(page.getByText(/Partido terminado\. La votación está abierta/)).toBeVisible()
  })

  await test.step('el staff sale', async () => {
    await page.getByRole('button', { name: 'Salir' }).click()
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  })

  await test.step('Navi entra, ve el aviso y vota a sus dos compañeros', async () => {
    await signIn(page, PLAYER)
    await expect(nav(page, 'Votar (tienes votos pendientes)')).toBeVisible()
    await expect(nav(page, 'Admin')).toHaveCount(0) // un jugador no ve el panel

    await nav(page, 'Votar (tienes votos pendientes)').click()
    await expect(page.getByText(opponent)).toBeVisible()
    await page.getByRole('button', { name: 'Empezar' }).click()

    // En un móvil, deslizar la tarjeta sin nota no ensancha la página: si lo hiciera, el navegador alejaría el zoom.
    const desktop = page.viewportSize()
    await page.setViewportSize({ width: 390, height: 844 })
    const photo = await page.getByRole('article').boundingBox()
    await page.mouse.move(photo.x + 60, photo.y + 90)
    await page.mouse.down()
    await page.mouse.move(photo.x + 320, photo.y + 90, { steps: 10 })
    await expect(page.getByText('Votar —')).toHaveCSS('opacity', '1') // la tarjeta sí se ha movido
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await page.mouse.up()
    // El aviso sale encima de la tarjeta: se lee sin bajar por la página.
    const notice = page.getByText('Elige una nota con la barra antes de votar.')
    await expect(notice).toBeVisible()
    const box = await notice.boundingBox()
    expect(box.y).toBeGreaterThan(0)
    expect(box.y + box.height).toBeLessThan(844 / 2)
    await page.setViewportSize(desktop)

    for (const [i, score] of ['7', '8.5'].entries()) {
      // Espera a la tarjeta siguiente: la anterior tarda en salir con su animación.
      await expect(page.getByText(`${i + 1} de 2`, { exact: true })).toBeVisible()
      const card = page.getByRole('article')
      await expect(card).toContainText(opponent)
      await card.getByLabel('Tu nota').fill(score)
      await card.getByRole('button', { name: `Aceptar un ${score.replace('.', ',')}` }).click()
    }
    // La última nota se puede deshacer 5 s; después se envía y llega el final.
    await expect(page.getByRole('heading', { name: 'Has votado a todos' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('8,5')).toBeVisible()
  })

  await test.step('ya no le quedan votos pendientes', async () => {
    await page.reload()
    await expect(page.getByText('No tienes votaciones pendientes.')).toBeVisible()
    await expect(nav(page, 'Votar')).toBeVisible()
    await expect(nav(page, 'Votar (tienes votos pendientes)')).toHaveCount(0)
  })
})
