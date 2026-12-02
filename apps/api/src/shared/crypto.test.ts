import { DomainError, ERROR_CODES } from '@learnia/domain'
import { describe, expect, it } from 'vitest'
import { decryptSecret, encryptSecret } from './crypto'

const SECRET = 'test-encryption-secret-32-chars-long'

describe('crypto (AES-256-GCM)', () => {
  it('encrypts with unique random IVs and round-trips plaintext', async () => {
    const a = await encryptSecret('sk-live-secret-123', SECRET)
    const b = await encryptSecret('sk-live-secret-123', SECRET)

    expect(a.startsWith('v1:')).toBe(true)
    expect(a).not.toBe(b)
    expect(a).not.toContain('sk-live-secret-123')
    expect(await decryptSecret(a, SECRET)).toBe('sk-live-secret-123')
    expect(await decryptSecret(b, SECRET)).toBe('sk-live-secret-123')
  })

  it('rejects wrong secret or tampered ciphertext', async () => {
    const encrypted = await encryptSecret('sk-live-secret-123', SECRET)
    await expect(
      decryptSecret(encrypted, 'different-secret-at-least-32-chars'),
    ).rejects.toThrowError(new DomainError(ERROR_CODES.INTERNAL_ERROR, 500))

    await expect(decryptSecret('v1:bad:data', SECRET)).rejects.toThrowError(
      new DomainError(ERROR_CODES.INTERNAL_ERROR, 500),
    )
  })
})
