import { readableError } from './errors'

/** @returns {import('../../application/ports/push').PushRepository} */
export function createSupabasePushRepository(client) {
  return {
    // RPC y no insert: si otra cuenta usó antes este dispositivo, la fila pasa a la actual (migración 20261203120000).
    async save({ endpoint, p256dh, auth }) {
      const { error } = await client.rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth })
      if (error) throw readableError(error, 'No se han podido guardar los avisos.')
    },

    // Sin pedir la fila de vuelta: si ya no estaba (la Edge Function borra las caducadas), no es un error.
    async remove(endpoint) {
      const { error } = await client.from('push_subscriptions').delete().eq('endpoint', endpoint)
      if (error) throw readableError(error, 'No se han podido quitar los avisos.')
    },
  }
}
