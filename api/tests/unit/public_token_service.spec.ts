import { assertDemoSeederAllowed } from '#database/seeders/demo_user_seeder'
import { PublicTokenService, PublicTokenError } from '#services/public_token_service'
import { RateLimiterService } from '#services/rate_limiter_service'
import { test } from '@japa/runner'
import { randomBytes } from 'node:crypto'

const KEY = randomBytes(32).toString('base64')
const OTHER_KEY = randomBytes(32).toString('base64')

function payload(expOffsetSeconds = 3600) {
  const now = Math.floor(Date.now() / 1000)
  return {
    tokenId: 'test-token-id',
    orderId: 42,
    scope: 'public_track' as const,
    exp: now + expOffsetSeconds,
    tokenVersion: 1,
    iat: now,
  }
}

test.group('PublicTokenService (AES-256-GCM)', () => {
  test('genera y verifica un token opaco', ({ assert }) => {
    const svc = new PublicTokenService({ encryptionKeyBase64: KEY })
    // Opacidad determinista: nada del payload en claro. No se busca un
    // número corto (p. ej. '42') en el ciphertext aleatorio: puede
    // aparecer por azar y vuelve el test inestable (falló en CI PR #3).
    const marker = 'marcador-distintivo-fase3-no-debe-verse'
    const token = svc.encryptPayload({ ...payload(), tokenId: marker })
    assert.match(token, /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
    assert.notInclude(token, marker)
    assert.notInclude(token, 'public_track')
    assert.notInclude(token, 'orderId')
    assert.throws(() => JSON.parse(token))
    // IV aleatorio: dos emisiones del mismo payload difieren.
    assert.notEqual(token, svc.encryptPayload({ ...payload(), tokenId: marker }))
    const decoded = svc.decryptToken(token)
    assert.equal(decoded.orderId, 42)
    assert.equal(decoded.scope, 'public_track')
    assert.equal(decoded.tokenVersion, 1)
  })

  test('cada emisión usa IV aleatorio (tokens distintos, mismo payload)', ({ assert }) => {
    const svc = new PublicTokenService({ encryptionKeyBase64: KEY })
    assert.notEqual(svc.encryptPayload(payload()), svc.encryptPayload(payload()))
  })

  test('rechaza token manipulado', ({ assert }) => {
    const svc = new PublicTokenService({ encryptionKeyBase64: KEY })
    const token = svc.encryptPayload(payload())
    const parts = token.split('.')
    const ct = Buffer.from(parts[2], 'base64url')
    ct[0] = ct[0] ^ 0xff
    parts[2] = ct.toString('base64url')
    assert.throws(() => svc.decryptToken(parts.join('.')), PublicTokenError)
  })

  test('rechaza clave incorrecta', ({ assert }) => {
    const svc = new PublicTokenService({ encryptionKeyBase64: KEY })
    const other = new PublicTokenService({ encryptionKeyBase64: OTHER_KEY })
    const token = svc.encryptPayload(payload())
    assert.throws(() => other.decryptToken(token), PublicTokenError)
  })

  test('rechaza token expirado', ({ assert }) => {
    const svc = new PublicTokenService({ encryptionKeyBase64: KEY })
    const token = svc.encryptPayload(payload(-10))
    assert.throws(() => svc.decryptToken(token), PublicTokenError)
  })

  test('rechaza scope y versión incorrectos', ({ assert }) => {
    const svc = new PublicTokenService({ encryptionKeyBase64: KEY })
    const badScope = svc.encryptPayload({ ...payload(), scope: 'otro' as never })
    assert.throws(() => svc.decryptToken(badScope), PublicTokenError)
    const badVersion = svc.encryptPayload({ ...payload(), tokenVersion: 99 })
    assert.throws(() => svc.decryptToken(badVersion), PublicTokenError)
  })

  test('falla cerrado sin clave o con clave de tamaño incorrecto', ({ assert }) => {
    const noKey = new PublicTokenService({ encryptionKeyBase64: '' })
    assert.throws(() => noKey.encryptPayload(payload()), PublicTokenError)
    const shortKey = new PublicTokenService({
      encryptionKeyBase64: Buffer.from('corta').toString('base64'),
    })
    assert.throws(() => shortKey.encryptPayload(payload()), PublicTokenError)
  })

  test('hash SHA-256 estable y distinto por token', ({ assert }) => {
    const svc = new PublicTokenService({ encryptionKeyBase64: KEY })
    const a = svc.encryptPayload(payload())
    const b = svc.encryptPayload(payload())
    assert.equal(svc.hashToken(a).length, 64)
    assert.equal(svc.hashToken(a), svc.hashToken(a))
    assert.notEqual(svc.hashToken(a), svc.hashToken(b))
    assert.isTrue(svc.hashesEqual(svc.hashToken(a), svc.hashToken(a)))
  })
})

test.group('RateLimiterService', () => {
  test('permite hasta el límite y luego bloquea con retry-after', ({ assert }) => {
    const limiter = new RateLimiterService()
    const now = 1_000_000
    assert.isTrue(limiter.hit('ip1', 3, 60_000, now).allowed)
    assert.isTrue(limiter.hit('ip1', 3, 60_000, now).allowed)
    const third = limiter.hit('ip1', 3, 60_000, now)
    assert.isTrue(third.allowed)
    assert.equal(third.remaining, 0)
    const blocked = limiter.hit('ip1', 3, 60_000, now)
    assert.isFalse(blocked.allowed)
    assert.isAbove(blocked.retryAfterSeconds, 0)
    // Otra IP no se ve afectada y la ventana nueva resetea.
    assert.isTrue(limiter.hit('ip2', 3, 60_000, now).allowed)
    assert.isTrue(limiter.hit('ip1', 3, 60_000, now + 60_001).allowed)
  })
})

test.group('demo_user_seeder guard', () => {
  test('bloquea producción y permite dev/test', ({ assert }) => {
    assert.throws(() => assertDemoSeederAllowed('production'), /bloqueado en producción/)
    assert.doesNotThrow(() => assertDemoSeederAllowed('development'))
    assert.doesNotThrow(() => assertDemoSeederAllowed('test'))
  })
})
