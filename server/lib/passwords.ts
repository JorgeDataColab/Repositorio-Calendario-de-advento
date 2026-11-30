import crypto from 'node:crypto'
import { promisify } from 'node:util'

/**
 * Hashing de palavras-passe com scrypt (função de derivação lenta e
 * resistente a hardware dedicado), com sal aleatório por utilizador.
 * Formato guardado: scrypt$N$r$p$salt$hash (base64url).
 */

const scrypt = promisify(crypto.scrypt) as (
  pw: string,
  salt: Buffer,
  keylen: number,
  opts: crypto.ScryptOptions,
) => Promise<Buffer>

const N = 2 ** 15
const r = 8
const p = 1
const KEYLEN = 64
const maxmem = 64 * 1024 * 1024

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16)
  const hash = await scrypt(password.normalize('NFKC'), salt, KEYLEN, { N, r, p, maxmem })
  return ['scrypt', N, r, p, salt.toString('base64url'), hash.toString('base64url')].join('$')
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, rr, pp, saltB64, hashB64] = stored.split('$')
  if (alg !== 'scrypt' || !saltB64 || !hashB64) return false
  const expected = Buffer.from(hashB64, 'base64url')
  const actual = await scrypt(password.normalize('NFKC'), Buffer.from(saltB64, 'base64url'), expected.length, {
    N: Number(n),
    r: Number(rr),
    p: Number(pp),
    maxmem,
  })
  return crypto.timingSafeEqual(actual, expected)
}

/** Hash "fictício" usado quando o utilizador não existe, para que o tempo de resposta não o denuncie. */
let dummyHash: Promise<string> | null = null
export function getDummyHash() {
  dummyHash ??= hashPassword(crypto.randomBytes(16).toString('hex'))
  return dummyHash
}
