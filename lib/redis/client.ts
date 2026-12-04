// =============================================================================
// FILE: lib/redis/client.ts
// PURPOSE: Creates and exports the Redis client.
//          Production: Upstash Redis (REST), shared by every server instance.
//          Local development (`next dev`): a small in-memory stand-in, so local
//          testing never spends Upstash commands or bandwidth.
//          Set REDIS_IN_DEV=1 in .env.local to use the real Upstash in development.
// =============================================================================

import { Redis } from '@upstash/redis'

/** In-memory version of the few Redis commands the app uses. Lives until the dev server restarts. */
class MemoryRedis {
  private data = new Map<string, { v: unknown; exp: number }>()

  private live(key: string) {
    const e = this.data.get(key)
    if (!e) return undefined
    if (e.exp && e.exp <= Date.now()) { this.data.delete(key); return undefined }
    return e
  }
  private hash(key: string, create = false): Record<string, unknown> | undefined {
    const e = this.live(key)
    if (e) return e.v as Record<string, unknown>
    if (!create) return undefined
    const h: Record<string, unknown> = {}
    this.data.set(key, { v: h, exp: 0 })
    return h
  }

  async get<T>(key: string): Promise<T | null> {
    const e = this.live(key)
    return e ? (e.v as T) : null
  }
  async set(key: string, value: unknown, opts?: { ex?: number; nx?: boolean }): Promise<'OK' | null> {
    if (opts?.nx && this.live(key)) return null
    this.data.set(key, { v: value, exp: opts?.ex ? Date.now() + opts.ex * 1000 : 0 })
    return 'OK'
  }
  async del(...keys: string[]): Promise<number> {
    let n = 0
    for (const k of keys) if (this.data.delete(k)) n++
    return n
  }
  async expire(key: string, seconds: number): Promise<0 | 1> {
    const e = this.live(key)
    if (!e) return 0
    e.exp = Date.now() + seconds * 1000
    return 1
  }
  async incrby(key: string, by: number): Promise<number> {
    const e = this.live(key)
    const n = (Number(e?.v) || 0) + by
    this.data.set(key, { v: n, exp: e?.exp ?? 0 })
    return n
  }
  async incr(key: string): Promise<number> { return this.incrby(key, 1) }

  async hgetall<T extends Record<string, unknown>>(key: string): Promise<T | null> {
    const h = this.hash(key)
    return h && Object.keys(h).length ? ({ ...h } as T) : null
  }
  async hset(key: string, fields: Record<string, unknown>): Promise<number> {
    const h = this.hash(key, true)!
    let added = 0
    for (const [f, v] of Object.entries(fields)) { if (!(f in h)) added++; h[f] = v }
    return added
  }
  async hdel(key: string, ...fields: string[]): Promise<number> {
    const h = this.hash(key)
    if (!h) return 0
    let n = 0
    for (const f of fields) if (f in h) { delete h[f]; n++ }
    return n
  }
  async hincrby(key: string, field: string, by: number): Promise<number> {
    const h = this.hash(key, true)!
    const n = (Number(h[field]) || 0) + by
    h[field] = n
    return n
  }
}

const useMemory = process.env.NODE_ENV === 'development' && process.env.REDIS_IN_DEV !== '1'

// Keep one store across hot reloads in development
const g = globalThis as unknown as { __devRedis?: MemoryRedis }

export const redis: Redis = useMemory
  ? ((g.__devRedis ??= new MemoryRedis()) as unknown as Redis)
  : Redis.fromEnv()   // reads UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN
