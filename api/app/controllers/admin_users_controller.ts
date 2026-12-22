import User, { APPROVAL_STATUSES } from '#models/user'
import { safelyRemoveOrDeactivateUser } from '#controllers/profile_controller'
import { adminCreateUserValidator, adminUpdateUserValidator } from '#validators/admin_users'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

function userToListDto(user: User) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    approvalStatus: user.approvalStatus,
    approvedBy: user.approvedBy,
    approvedAt: user.approvedAt?.toISO() ?? null,
    avatarUrl: user.avatarUrl,
    phone: user.phone ?? null,
    employeeCode: user.employeeCode ?? null,
    position: user.position ?? null,
    notes: user.notes ?? null,
    createdAt: user.createdAt.toISO(),
    updatedAt: user.updatedAt?.toISO() ?? null,
    initials: user.initials,
  }
}

export default class AdminUsersController {
  private ensureAdmin({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    if (!user.isAdmin) {
      response.forbidden({ message: 'Acceso restringido a administradores' })
      return null
    }
    return user
  }

  async index(ctx: HttpContext) {
    const admin = this.ensureAdmin(ctx)
    if (!admin) return

    const users = await User.query().orderBy('createdAt', 'desc')
    const data = users.map((u) => userToListDto(u))
    return ctx.response.ok({
      total: data.length,
      pending: users.filter((u) => u.approvalStatus === APPROVAL_STATUSES.PENDING).length,
      data,
    })
  }

  async store(ctx: HttpContext) {
    const admin = this.ensureAdmin(ctx)
    if (!admin) return

    const payload = await ctx.request.validateUsing(adminCreateUserValidator)
    const user = await User.create({
      fullName: payload.fullName,
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      role: payload.role,
      phone: payload.phone || null,
      employeeCode: payload.employeeCode || null,
      position: payload.position || null,
      notes: payload.notes || null,
      approvalStatus: APPROVAL_STATUSES.APPROVED,
      approvedBy: admin.id,
      approvedAt: DateTime.now(),
    })
    return ctx.response.created({
      message: 'Usuario creado',
      data: userToListDto(user),
    })
  }

  async update(ctx: HttpContext) {
    const admin = this.ensureAdmin(ctx)
    if (!admin) return

    const id = Number(ctx.params.id)
    const user = await User.find(id)
    if (!user) {
      return ctx.response.notFound({ message: 'Usuario no encontrado' })
    }

    const payload = await ctx.request.validateUsing(adminUpdateUserValidator)

    if (user.id === admin.id) {
      if (payload.role && payload.role !== 'admin') {
        return ctx.response.badRequest({ message: 'No puedes cambiar tu propio rol de administrador' })
      }
      if (payload.approvalStatus && payload.approvalStatus !== APPROVAL_STATUSES.APPROVED) {
        return ctx.response.badRequest({ message: 'No puedes desactivar tu propia cuenta desde aquí' })
      }
    }

    if (payload.email !== undefined) {
      const normalized = payload.email.trim().toLowerCase()
      if (normalized !== user.email.toLowerCase()) {
        const dup = await User.query()
          .whereRaw('LOWER(email) = ?', [normalized])
          .whereNot('id', user.id)
          .first()
        if (dup) {
          return ctx.response.conflict({ message: 'Ya existe un usuario con ese correo electrónico' })
        }
        user.email = normalized
      }
    }

    if (payload.fullName !== undefined) user.fullName = payload.fullName || null
    if (payload.role !== undefined) user.role = payload.role
    if (payload.approvalStatus !== undefined) {
      user.approvalStatus = payload.approvalStatus
      user.approvedBy = admin.id
      user.approvedAt = DateTime.now()
    }
    if (payload.phone !== undefined) user.phone = payload.phone || null
    if (payload.employeeCode !== undefined) user.employeeCode = payload.employeeCode || null
    if (payload.position !== undefined) user.position = payload.position || null
    if (payload.notes !== undefined) user.notes = payload.notes || null
    if (payload.password) user.password = payload.password

    await user.save()
    return ctx.response.ok({
      message: 'Usuario actualizado',
      data: userToListDto(user),
    })
  }

  async destroy(ctx: HttpContext) {
    const admin = this.ensureAdmin(ctx)
    if (!admin) return

    const id = Number(ctx.params.id)
    if (id === admin.id) {
      return ctx.response.badRequest({
        message: 'No puedes eliminar tu propia cuenta desde la tabla de usuarios; usa Mi perfil',
      })
    }

    const user = await User.find(id)
    if (!user) {
      return ctx.response.notFound({ message: 'Usuario no encontrado' })
    }

    const mode = await safelyRemoveOrDeactivateUser(user)
    return ctx.response.ok({
      message:
        mode === 'deleted'
          ? 'Usuario eliminado'
          : 'Usuario desactivado y anonimizado (tiene historial operativo)',
      mode,
    })
  }

  async approve(ctx: HttpContext) {
    const admin = this.ensureAdmin(ctx)
    if (!admin) return

    const id = Number(ctx.params.id)
    const user = await User.find(id)
    if (!user) {
      return ctx.response.notFound({ message: 'Usuario no encontrado' })
    }
    user.approvalStatus = APPROVAL_STATUSES.APPROVED
    user.approvedBy = admin.id
    user.approvedAt = DateTime.now()
    await user.save()
    return ctx.response.ok({
      message: 'Usuario aprobado',
      data: userToListDto(user),
    })
  }

  async reject(ctx: HttpContext) {
    const admin = this.ensureAdmin(ctx)
    if (!admin) return

    const id = Number(ctx.params.id)
    const user = await User.find(id)
    if (!user) {
      return ctx.response.notFound({ message: 'Usuario no encontrado' })
    }
    user.approvalStatus = APPROVAL_STATUSES.REJECTED
    user.approvedBy = admin.id
    user.approvedAt = DateTime.now()
    await user.save()
    return ctx.response.ok({
      message: 'Usuario rechazado',
      data: userToListDto(user),
    })
  }
}
