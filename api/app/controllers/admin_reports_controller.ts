import reportsService, { parseReportFilters } from '#services/reports_service'
import type { HttpContext } from '@adonisjs/core/http'

/** Reportes Fase 3: solo admin/supervisor (middleware de rol en rutas). */
export default class AdminReportsController {
  async summary({ request, response }: HttpContext) {
    const filters = parseReportFilters(request.qs())
    if ('error' in filters) return response.unprocessableEntity({ message: filters.error })
    return response.ok({ data: await reportsService.summary(filters) })
  }

  async employees({ request, response }: HttpContext) {
    const filters = parseReportFilters(request.qs())
    if ('error' in filters) return response.unprocessableEntity({ message: filters.error })
    return response.ok({ data: await reportsService.employees(filters) })
  }

  async vehicles({ request, response }: HttpContext) {
    const filters = parseReportFilters(request.qs())
    if ('error' in filters) return response.unprocessableEntity({ message: filters.error })
    return response.ok({ data: await reportsService.vehicles(filters) })
  }

  async shifts({ request, response }: HttpContext) {
    const filters = parseReportFilters(request.qs())
    if ('error' in filters) return response.unprocessableEntity({ message: filters.error })
    return response.ok({ data: await reportsService.shifts(filters) })
  }
}
