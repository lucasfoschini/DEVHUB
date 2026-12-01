import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { bearer } from 'better-auth/plugins/bearer'
import type { Env } from '../env.js'
import type { PrismaClient } from '../generated/prisma/client.js'

export const AUTH = Symbol('AUTH')
/** Origin the mobile app sends (its URL scheme, ADR 0011). Browsers cannot send it. */
export const NATIVE_ORIGIN = 'devhub://'

type Audit = (action: string, actorId: string) => Promise<unknown>

/** Better Auth instance (ADR 0003). Email and password only in Phase 1. */
export function createAuth(prisma: PrismaClient, env: Env, audit: Audit) {
  return betterAuth({
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    secret: env.secret,
    // The browser reaches the API through the web origin (Vite proxy in dev).
    baseURL: env.webOrigin,
    trustedOrigins: [env.webOrigin, NATIVE_ORIGIN],
    emailAndPassword: { enabled: true, minPasswordLength: 12 },
    // Native clients (mobile, ADR 0011) send the session token as Authorization: Bearer.
    plugins: [bearer()],
    telemetry: { enabled: false },
    // Phase 9: the workspace picked in this session; set by the API, never by the client body.
    session: {
      additionalFields: { activeWorkspaceId: { type: 'string', required: false, input: false } },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await audit('auth.sign_up', user.id)
          },
        },
      },
      session: {
        create: {
          after: async (session) => {
            await audit('auth.sign_in', session.userId)
          },
        },
      },
    },
  })
}

export type Auth = ReturnType<typeof createAuth>
