import { BaseSeeder } from '@adonisjs/lucid/seeders'
import User from '#models/user'
import { APPROVAL_STATUSES, USER_ROLES } from '#models/user'
import Vehicle from '#models/vehicle'
import env from '#start/env'

/**
 * Guard de seguridad: el seeder demo NUNCA corre en producción.
 * Exportado para poder testearlo sin tocar la BD.
 */
export function assertDemoSeederAllowed(nodeEnv: string | undefined) {
  if (nodeEnv === 'production') {
    throw new Error(
      'demo_user_seeder bloqueado en producción: nunca se crean credenciales demo en NODE_ENV=production'
    )
  }
}

/**
 * Usuario local/demo para panel (dev/test). Idempotente.
 * La contraseña sale SOLO de DEMO_USER_PASSWORD (env local, no versionada).
 * En producción este seeder se bloquea siempre.
 */
export default class extends BaseSeeder {
  async run() {
    assertDemoSeederAllowed(env.get('NODE_ENV'))
    const password = env.get('DEMO_USER_PASSWORD')
    if (!password) {
      throw new Error(
        'DEMO_USER_PASSWORD no configurada: define una contraseña demo local en api/.env (solo dev/test)'
      )
    }
    const email = 'demo@local.test'
    const existing = await User.findBy('email', email)
    if (existing) {
      existing.merge({
        role: USER_ROLES.ADMIN,
        approvalStatus: APPROVAL_STATUSES.APPROVED,
      })
      await existing.save()
    } else {
      await User.create({
        email,
        fullName: 'Usuario demo',
        password,
        role: USER_ROLES.ADMIN,
        approvalStatus: APPROVAL_STATUSES.APPROVED,
      })
    }

    const fleet = [
      { code: 'MC-01', name: 'Motocarrucha 01' },
      { code: 'MC-02', name: 'Motocarrucha 02' },
    ]
    for (const unit of fleet) {
      const found = await Vehicle.findBy('code', unit.code)
      if (!found) {
        await Vehicle.create(unit)
      }
    }

    const repEmail = 'repartidor@local.test'
    const repExisting = await User.findBy('email', repEmail)
    if (repExisting) {
      repExisting.merge({
        role: USER_ROLES.DRIVER,
        approvalStatus: APPROVAL_STATUSES.APPROVED,
      })
      await repExisting.save()
    } else {
      await User.create({
        email: repEmail,
        fullName: 'Repartidor demo',
        password,
        role: USER_ROLES.DRIVER,
        approvalStatus: APPROVAL_STATUSES.APPROVED,
      })
    }
  }
}
