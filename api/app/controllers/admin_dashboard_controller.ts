import adminDashboardService, { parseDashboardPeriod } from '#services/admin_dashboard_service'
import type { HttpContext } from '@adonisjs/core/http'

/** Centro de Control Admin: solo admin/supervisor (middleware de rol en rutas). */
export default class AdminDashboardController {
  async index({ request, response }: HttpContext) {
    const period = parseDashboardPeriod(request.qs().period)
    const data = await adminDashboardService.overview(period)
    return response.ok({ data })
  }
}
