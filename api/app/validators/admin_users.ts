import vine from '@vinejs/vine'
import { APPROVAL_STATUSES, USER_ROLES } from '#models/user'

const password = () => vine.string().minLength(8).maxLength(64)

export const adminCreateUserValidator = vine.create({
  fullName: vine.string().trim().minLength(2).maxLength(120).nullable(),
  email: vine.string().trim().email().maxLength(254).unique({ table: 'users', column: 'email' }),
  password: password(),
  passwordConfirmation: password().sameAs('password'),
  role: vine.enum([USER_ROLES.ADMIN, USER_ROLES.SUPERVISOR, USER_ROLES.DRIVER] as const),
  phone: vine.string().trim().maxLength(40).nullable().optional(),
  employeeCode: vine.string().trim().maxLength(50).nullable().optional(),
  position: vine.string().trim().maxLength(100).nullable().optional(),
  notes: vine.string().trim().maxLength(500).nullable().optional(),
})

export const adminUpdateUserValidator = vine.create({
  fullName: vine.string().trim().minLength(2).maxLength(120).nullable().optional(),
  email: vine.string().trim().email().maxLength(254).optional(),
  role: vine.enum([USER_ROLES.ADMIN, USER_ROLES.SUPERVISOR, USER_ROLES.DRIVER] as const).optional(),
  approvalStatus: vine
    .enum([APPROVAL_STATUSES.PENDING, APPROVAL_STATUSES.APPROVED, APPROVAL_STATUSES.REJECTED] as const)
    .optional(),
  phone: vine.string().trim().maxLength(40).nullable().optional(),
  employeeCode: vine.string().trim().maxLength(50).nullable().optional(),
  position: vine.string().trim().maxLength(100).nullable().optional(),
  notes: vine.string().trim().maxLength(500).nullable().optional(),
  password: password().optional(),
})
