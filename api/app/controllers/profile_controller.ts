import crypto from 'node:crypto'
import User, { APPROVAL_STATUSES } from '#models/user'
import TrackingOrder from '#models/tracking_order'
import UserTransformer from '#transformers/user_transformer'
import {
  changePasswordValidator,
  deleteAccountValidator,
  updateProfileValidator,
} from '#validators/user'
import hash from '@adonisjs/core/services/hash'
import db from '@adonisjs/lucid/services/db'
import type { HttpContext } from '@adonisjs/core/http'

function userToDto(user: User) {
  return {
    id: user.id,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    email: user.email,
    role: user.role,
    approvalStatus: user.approvalStatus,
    approvedBy: user.approvedBy,
    approvedAt: user.approvedAt?.toISO() ?? null,
    phone: user.phone ?? null,
    employeeCode: user.employeeCode ?? null,
    position: user.position ?? null,
    notes: user.notes ?? null,
    createdAt: user.createdAt.toISO(),
    updatedAt: user.updatedAt?.toISO() ?? null,
    initials: user.initials,
  }
}

export async function safelyRemoveOrDeactivateUser(user: User): Promise<'deleted' | 'deactivated'> {
  await db.from('auth_access_tokens').where('tokenable_id', user.id).delete()

  const [ordersRef, shiftsRef, approvedRef] = await Promise.all([
    db.from('tracking_orders').where('claimed_by_user_id', user.id).count('* as total').first(),
    db.from('driver_shifts').where('user_id', user.id).count('* as total').first(),
    db.from('users').where('approved_by', user.id).count('* as total').first(),
  ])

  const hasRefs =
    Number(ordersRef?.total ?? 0) > 0 ||
    Number(shiftsRef?.total ?? 0) > 0 ||
    Number(approvedRef?.total ?? 0) > 0

  if (!hasRefs) {
    try {
      await user.delete()
      return 'deleted'
    } catch {
      // Fallback to soft deactivation if another FK exists
    }
  }

  user.approvalStatus = APPROVAL_STATUSES.REJECTED
  user.email = `deleted_${user.id}_${Date.now()}@deleted.local`
  user.fullName = 'Cuenta eliminada'
  user.phone = null
  user.employeeCode = null
  user.position = null
  user.notes = null
  user.password = crypto.randomBytes(24).toString('hex')
  await user.save()
  return 'deactivated'
}

export default class ProfileController {
  async show({ auth, serialize }: HttpContext) {
    const user = auth.getUserOrFail()

    const [totalOrders, pendingOrders, inProgressOrders, completedOrders] = await Promise.all([
      TrackingOrder.query().count('* as total').first(),
      TrackingOrder.query().where('status', 0).count('* as total').first(),
      TrackingOrder.query().where('status', 1).count('* as total').first(),
      TrackingOrder.query().where('status', 2).count('* as total').first(),
    ])

    return serialize({
      user: UserTransformer.transform(user),
      metrics: {
        totalOrders: Number(totalOrders?.$extras.total ?? 0),
        pendingOrders: Number(pendingOrders?.$extras.total ?? 0),
        inProgressOrders: Number(inProgressOrders?.$extras.total ?? 0),
        completedOrders: Number(completedOrders?.$extras.total ?? 0),
      },
    })
  }

  async update({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(updateProfileValidator)

    if (payload.email !== undefined) {
      const normalizedEmail = payload.email.trim().toLowerCase()
      if (normalizedEmail !== user.email.toLowerCase()) {
        const existing = await User.query()
          .whereRaw('LOWER(email) = ?', [normalizedEmail])
          .whereNot('id', user.id)
          .first()
        if (existing) {
          return response.conflict({ message: 'Ya existe otra cuenta con ese correo electrónico' })
        }
        user.email = normalizedEmail
      }
    }

    if (payload.fullName !== undefined) user.fullName = payload.fullName || null
    if (payload.phone !== undefined) user.phone = payload.phone || null
    if (payload.employeeCode !== undefined) user.employeeCode = payload.employeeCode || null
    if (payload.position !== undefined) user.position = payload.position || null
    if (payload.notes !== undefined) user.notes = payload.notes || null

    await user.save()

    return response.ok({
      message: 'Perfil actualizado correctamente',
      data: { user: userToDto(user) },
    })
  }

  async updatePassword({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(changePasswordValidator)

    const valid = await hash.verify(user.password, payload.currentPassword)
    if (!valid) {
      return response.badRequest({ message: 'La contraseña actual es incorrecta' })
    }

    user.password = payload.newPassword
    await user.save()

    return response.ok({
      message: 'Contraseña actualizada correctamente',
    })
  }

  async destroy({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(deleteAccountValidator)

    const valid = await hash.verify(user.password, payload.password)
    if (!valid) {
      return response.badRequest({ message: 'La contraseña ingresada es incorrecta' })
    }

    const mode = await safelyRemoveOrDeactivateUser(user)
    return response.ok({
      message:
        mode === 'deleted'
          ? 'Tu cuenta fue eliminada correctamente'
          : 'Tu cuenta fue desactivada y anonimizada (se conservó el historial operativo)',
      mode,
    })
  }
}
