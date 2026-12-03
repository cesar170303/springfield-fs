import { describe, expect, it, vi } from 'vitest'
import { createSupabasePushRepository } from './push-repository'

const subscription = { endpoint: 'https://push.example.com/1', p256dh: 'k', auth: 'a' }

function setup({ rpcResult = { error: null }, deleteResult = { error: null } } = {}) {
  const eq = vi.fn().mockResolvedValue(deleteResult)
  const remove = vi.fn(() => ({ eq }))
  const client = { rpc: vi.fn().mockResolvedValue(rpcResult), from: vi.fn(() => ({ delete: remove })) }
  return { client, eq, repository: createSupabasePushRepository(client) }
}

describe('repositorio de avisos push de Supabase', () => {
  it('guarda la suscripción con save_push_subscription (la cuenta la pone la base de datos)', async () => {
    const { repository, client } = setup()

    await repository.save(subscription)

    expect(client.rpc).toHaveBeenCalledWith('save_push_subscription', {
      p_endpoint: subscription.endpoint,
      p_p256dh: 'k',
      p_auth: 'a',
    })
  })

  it('si guardar falla, lanza un error legible', async () => {
    const { repository } = setup({ rpcResult: { error: { code: '22023', message: 'Suscripción push no válida' } } })

    await expect(repository.save(subscription)).rejects.toThrow('No se han podido guardar los avisos.')
  })

  it('borra la suscripción de este dispositivo por su endpoint', async () => {
    const { repository, client, eq } = setup()

    await repository.remove(subscription.endpoint)

    expect(client.from).toHaveBeenCalledWith('push_subscriptions')
    expect(eq).toHaveBeenCalledWith('endpoint', subscription.endpoint)
  })

  it('si borrar falla, lanza un error legible', async () => {
    const { repository } = setup({ deleteResult: { error: { code: '08000', message: 'sin red' } } })

    await expect(repository.remove(subscription.endpoint)).rejects.toThrow('No se han podido quitar los avisos.')
  })
})
