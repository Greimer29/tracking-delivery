import type User from '#models/user'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class UserTransformer extends BaseTransformer<User> {
  toObject() {
    return this.pick(this.resource, [
      'id',
      'fullName',
      'avatarUrl',
      'email',
      'role',
      'approvalStatus',
      'approvedBy',
      'approvedAt',
      'phone',
      'employeeCode',
      'position',
      'notes',
      'createdAt',
      'updatedAt',
      'initials',
    ])
  }
}
