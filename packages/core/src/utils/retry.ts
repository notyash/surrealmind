import { setTimeout } from "node:timers/promises"

export async function withRetry<T>(fn: () => Promise<T>, retries: number = 2, delayMs: number = 500): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    if (retries <= 0) throw err
    console.warn(`[Network Retry] Request failed, retrying in ${delayMs}ms...`)
    await setTimeout(delayMs)
    return withRetry(fn, retries - 1, delayMs * 2)
  }
}
