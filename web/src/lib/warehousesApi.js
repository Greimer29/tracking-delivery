import { apiFetch, unwrapSerializedBody } from './api.js'

function normalizeListPayload(res) {
  const body = unwrapSerializedBody(res) ?? res
  if (Array.isArray(body)) return body
  if (body && typeof body === 'object' && Array.isArray(body.data)) return body.data
  return []
}

/**
 * @returns {Promise<object[]>}
 */
export async function listWarehouses() {
  const json = await apiFetch('/api/v1/admin/warehouses')
  return normalizeListPayload(json)
}

/**
 * @param {string|number} id
 * @returns {Promise<object>}
 */
export async function getWarehouse(id) {
  const json = await apiFetch(`/api/v1/admin/warehouses/${id}`)
  return unwrapSerializedBody(json) ?? json
}

/**
 * @param {{ code: string, name: string, address?: string|null, latitude?: number|null, longitude?: number|null, isActive?: boolean }} payload
 */
export async function createWarehouse(payload) {
  const json = await apiFetch('/api/v1/admin/warehouses', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return unwrapSerializedBody(json) ?? json
}

/**
 * @param {string|number} id
 * @param {{ name?: string, address?: string|null, latitude?: number|null, longitude?: number|null, isActive?: boolean }} payload
 */
export async function updateWarehouse(id, payload) {
  const json = await apiFetch(`/api/v1/admin/warehouses/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  return unwrapSerializedBody(json) ?? json
}

/**
 * Soft delete (marca inactivo).
 * @param {string|number} id
 * @returns {Promise<object>}
 */
export async function deleteWarehouse(id) {
  return apiFetch(`/api/v1/admin/warehouses/${id}`, {
    method: 'DELETE',
  })
}
