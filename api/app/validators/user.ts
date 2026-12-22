import vine from '@vinejs/vine'

const email = () => vine.string().email().maxLength(254)
const password = () => vine.string().minLength(8).maxLength(64)

export const signupValidator = vine.create({
  fullName: vine.string().nullable(),
  email: email().unique({ table: 'users', column: 'email' }),
  password: password(),
  passwordConfirmation: password().sameAs('password'),
  avatarUrl: vine.string().maxLength(2_000_000).optional(),
})

export const loginValidator = vine.create({
  email: email(),
  password: vine.string(),
})

export const updateProfileValidator = vine.create({
  fullName: vine.string().trim().minLength(2).maxLength(120).nullable().optional(),
  email: email().optional(),
  phone: vine.string().trim().maxLength(40).nullable().optional(),
  employeeCode: vine.string().trim().maxLength(50).nullable().optional(),
  position: vine.string().trim().maxLength(100).nullable().optional(),
  notes: vine.string().trim().maxLength(500).nullable().optional(),
})

export const changePasswordValidator = vine.create({
  currentPassword: vine.string().minLength(1).maxLength(128),
  newPassword: password(),
  newPasswordConfirmation: password().sameAs('newPassword'),
})

export const deleteAccountValidator = vine.create({
  password: vine.string().minLength(1).maxLength(128),
})
