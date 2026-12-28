const { z } = require('zod')
const { IANAZone } = require('luxon')
const key = (n) => z.string().refine((s) => Buffer.byteLength(s) === n)
function settings(env = process.env) {
  const conf = z
    .object({
      DATABASE_CONNECTION: z.string().regex(/^mongodb(\+srv)?:\/\//),
      SESSION_SECRET: z.string().min(32),
      ADMIN_API_KEY: z.string().min(32),
      SECRET_KEY: key(32),
      initialization_vector_key: key(16),
      YT_API_KEY: z.string().trim().min(1),
      APP_TIMEZONE: z
        .string()
        .refine((s) => IANAZone.isValidZone(s))
        .default('UTC'),
      PORT: z.coerce.number().int().min(1).max(65535).default(5000),
      ALLOWED_ORIGINS: z
        .string()
        .default('')
        .transform((v) =>
          v
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
        )
        .pipe(z.array(z.url().refine((s) => new URL(s).origin === s && /^https?:/.test(s)))),
      TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
      NODE_ENV: z.enum(['test', 'development', 'production']).default('development'),
    })
    .parse(env)
  if (new Set([conf.SECRET_KEY, conf.ADMIN_API_KEY, conf.SESSION_SECRET]).size !== 3)
    throw Error('Secrets must be independent')
  if (
    conf.NODE_ENV === 'production' &&
    conf.ALLOWED_ORIGINS.some((origin) => !origin.startsWith('https://'))
  )
    throw Error('Production origins require HTTPS')
  return conf
}
module.exports = settings
