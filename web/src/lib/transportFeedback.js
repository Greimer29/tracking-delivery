/** Emoji neutro que abre el selector (solo admin). */
export const NEUTRAL_REACTION_FACE = '😐'

/** IDs permitidos en el selector compacto (orden corazón, pulgar, sonrisa, molesto, cara roja). */
export const REACTION_PICKER_IDS = ['love', 'like', 'haha', 'sad', 'angry']

/** Emoji mostrado por id de API (sin texto). */
export const REACTION_DISPLAY_EMOJI = {
  love: '❤️',
  like: '👍',
  care: '🤗',
  haha: '😊',
  wow: '😮',
  sad: '😠',
  angry: '😡',
}

/** Coincide con `TRANSPORT_FEEDBACK_REACTIONS` en la API. */
export const TRANSPORT_REACTION_OPTIONS = [
  { id: 'like', label: 'Me gusta', emoji: REACTION_DISPLAY_EMOJI.like },
  { id: 'love', label: 'Me encanta', emoji: REACTION_DISPLAY_EMOJI.love },
  { id: 'care', label: 'Me importa', emoji: REACTION_DISPLAY_EMOJI.care },
  { id: 'haha', label: 'Sonrisa', emoji: REACTION_DISPLAY_EMOJI.haha },
  { id: 'wow', label: 'Me asombra', emoji: REACTION_DISPLAY_EMOJI.wow },
  { id: 'sad', label: 'Molesto', emoji: REACTION_DISPLAY_EMOJI.sad },
  { id: 'angry', label: 'Enfadado', emoji: REACTION_DISPLAY_EMOJI.angry },
]

const LEGACY_REACTION_MAP = {
  excellent: 'love',
  good: 'like',
  neutral: 'care',
  poor: 'sad',
  critical: 'angry',
  heart: 'love',
}

export function normalizeReactionId(id) {
  if (id == null || id === '') return null
  const s = String(id)
  return LEGACY_REACTION_MAP[s] ?? s
}

export function reactionEmoji(id) {
  const nid = normalizeReactionId(id)
  return REACTION_DISPLAY_EMOJI[nid] ?? ''
}

export function reactionLabel(id) {
  const nid = normalizeReactionId(id)
  const o = TRANSPORT_REACTION_OPTIONS.find((r) => r.id === nid)
  return o?.label ?? nid ?? ''
}

export function canManageTransportFeedback(user) {
  if (!user?.role) return false
  return user.role === 'admin' || user.role === 'supervisor'
}

export function canAssignTransportReaction(user) {
  return user?.role === 'admin'
}
