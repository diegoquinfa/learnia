import { DomainError, ERROR_CODES } from '@learnia/domain'

const ENVELOPE_PREFIX = 'v1'

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')
  const padLen = (4 - (padded.length % 4)) % 4
  const binary = atob(padded + '='.repeat(padLen))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  if (secret.length < 16) {
    throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
  }
  const raw = new TextEncoder().encode(secret)
  const hash = await crypto.subtle.digest('SHA-256', raw)
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ])
}

export async function encryptSecret(
  plaintext: string,
  secret: string,
): Promise<string> {
  const key = await deriveAesKey(secret)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(plaintext)
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded),
  )
  return `${ENVELOPE_PREFIX}:${toBase64Url(iv)}:${toBase64Url(ciphertext)}`
}

export async function decryptSecret(
  envelope: string,
  secret: string,
): Promise<string> {
  const parts = envelope.split(':')
  if (parts.length !== 3 || parts[0] !== ENVELOPE_PREFIX) {
    throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
  }
  const iv = fromBase64Url(parts[1]!)
  const ciphertext = fromBase64Url(parts[2]!)
  const key = await deriveAesKey(secret)

  try {
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource,
    )
    return new TextDecoder().decode(decrypted)
  } catch {
    throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
  }
}
