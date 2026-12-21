import type User from '#models/user'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * Autorización por rol. Debe usarse DESPUÉS de `middleware.auth()`
 * (o en el mismo grupo, donde auth corre primero):
 *
 *   .use([middleware.auth(), middleware.role(['admin'])])
 *
 * Sin usuario autenticado responde 401; con rol no permitido, 403.
 * También exige cuenta aprobada: un usuario pending/rejected no opera
 * aunque conserve un access token viejo.
 */
export default class RoleMiddleware {
  async handle(ctx: HttpContext, next: NextFn, roles: string[] = []) {
    const user = ctx.auth.user as User | undefined
    if (!user) {
      return ctx.response.unauthorized({ message: 'No autenticado' })
    }
    if (!user.isApproved) {
      return ctx.response.forbidden({ message: 'Cuenta no aprobada' })
    }
    if (roles.length > 0 && !roles.includes(user.role)) {
      return ctx.response.forbidden({ message: 'Acceso restringido por rol' })
    }
    return next()
  }
}
