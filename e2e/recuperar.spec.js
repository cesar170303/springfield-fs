// Recuperar la contraseña contra el Supabase local: el correo se lee en Mailpit, el buzón de pruebas del Docker.
import { execSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

const local = JSON.parse(execSync('npx supabase status -o json', { encoding: 'utf8' }))
const mailbox = local.MAILPIT_URL

/** Código del último correo que ha recibido esa dirección. */
async function readCode(request, email) {
  let id
  await expect(async () => {
    const found = await request.get(`${mailbox}/api/v1/search`, { params: { query: `to:${email}` } })
    id = (await found.json()).messages[0]?.ID
    expect(id).toBeTruthy()
  }).toPass()
  const mail = await (await request.get(`${mailbox}/api/v1/message/${id}`)).json()
  expect(mail.HTML).not.toContain('href') // un enlace fallaría en otro navegador
  return mail.Text.match(/\b\d{6}\b/)[0]
}

test('recuperar la contraseña con el código del correo', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const email = `e2e-olvido-${Date.now()}@example.test`
  const button = (name) => page.getByRole('button', { name })
  const inside = page.getByRole('heading', { name: 'Plantilla' })

  await test.step('crea una cuenta y sale', async () => {
    await page.goto('/')
    await button('¿No tienes cuenta? Regístrate').click()
    await page.getByPlaceholder('Correo').fill(email)
    await page.getByPlaceholder('Contraseña').fill('antigua123')
    await button('Crear cuenta').click()
    await expect(inside).toBeVisible()
    await button('Salir').click()
  })

  await test.step('pide el código', async () => {
    await page.getByPlaceholder('Correo').fill(email)
    await button('¿Has olvidado tu contraseña?').click()
    await button('Enviar código').click()
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()
  })

  const code = await readCode(request, email)

  await test.step('un código malo no vale', async () => {
    await page.getByPlaceholder('Código').fill(code === '000000' ? '111111' : '000000')
    await page.getByPlaceholder('Contraseña nueva').fill('nueva12345')
    await button('Guardar y entrar').click()
    await expect(page.getByRole('alert')).toContainText('El código no es correcto o ha caducado')
  })

  await test.step('repetir la contraseña antigua no entra; una nueva, sí, con el mismo código', async () => {
    await page.getByPlaceholder('Código').fill(code)
    await page.getByPlaceholder('Contraseña nueva').fill('antigua123')
    await button('Guardar y entrar').click()
    await expect(page.getByRole('alert')).toContainText('Esa ya era tu contraseña')
    await page.getByPlaceholder('Contraseña nueva').fill('nueva12345')
    await button('Guardar y entrar').click()
    await expect(inside).toBeVisible()
  })

  await test.step('después se entra con la nueva', async () => {
    await button('Salir').click()
    await page.getByPlaceholder('Correo').fill(email)
    await page.getByPlaceholder('Contraseña').fill('nueva12345')
    await button('Entrar').click()
    await expect(inside).toBeVisible()
  })
})

// La app no tiene esta pantalla, pero cualquiera con la sesión puede llamar a Auth directamente.
test('con una sesión abierta no se cambia la contraseña sin saber la actual', async ({ request }) => {
  const email = `e2e-sesion-${Date.now()}@example.test`
  const apikey = local.PUBLISHABLE_KEY
  const signUp = await request.post(`${local.API_URL}/auth/v1/signup`, {
    headers: { apikey },
    data: { email, password: 'antigua123' },
  })
  const { access_token: token } = await signUp.json()
  const change = async (data) => {
    const headers = { apikey, Authorization: `Bearer ${token}` }
    return (await request.put(`${local.API_URL}/auth/v1/user`, { headers, data })).status()
  }

  expect(await change({ password: 'robada12345' })).toBe(400)
  expect(await change({ password: 'robada12345', current_password: 'inventada123' })).toBe(400)
  expect(await change({ password: 'nueva12345', current_password: 'antigua123' })).toBe(200)
})
