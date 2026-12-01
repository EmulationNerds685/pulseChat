import type Redis from "ioredis";
import {
  RateLimiterMemory,
  RateLimiterRedis,
  RateLimiterRes,
} from "rate-limiter-flexible";
import type { RateLimitedEvent } from "../types/chat";

export interface RateLimitConfig {
  points: number;
  duration: number;
}

export type RateLimitConfigMap = Record<RateLimitedEvent, RateLimitConfig>;

export type RateLimitConsumeResult =
  | { allowed: true }
  | { allowed: false; retryAfterMs: number };

export interface ChatRateLimiter {
  consume(
    event: RateLimitedEvent,
    key: string
  ): Promise<RateLimitConsumeResult>;
}

export const DEFAULT_RATE_LIMITS: RateLimitConfigMap = {
  send_message: { points: 10, duration: 10 },
  edit_message: { points: 10, duration: 30 },
  delete_message: { points: 10, duration: 30 },
  toggle_reaction: { points: 30, duration: 10 },
  request_upload: { points: 10, duration: 60 },
  confirm_upload: { points: 20, duration: 60 },
  start_dm: { points: 10, duration: 60 },
  search_users: { points: 20, duration: 30 },
  hide_dm: { points: 20, duration: 60 },
  create_room: { points: 3, duration: 60 },
  edit_room: { points: 5, duration: 60 },
  delete_room: { points: 3, duration: 60 },
  join_room: { points: 10, duration: 30 },
  typing_start: { points: 15, duration: 10 },
  load_more_history: { points: 20, duration: 10 },
  mark_read: { points: 30, duration: 30 },
  mark_all_read: { points: 5, duration: 30 },
  room_members: { points: 20, duration: 10 },
};

const ALL_EVENTS = Object.keys(DEFAULT_RATE_LIMITS) as RateLimitedEvent[];

export class InMemoryChatRateLimiter implements ChatRateLimiter {
  private readonly limiters: Record<RateLimitedEvent, RateLimiterMemory>;

  constructor(overrides: Partial<RateLimitConfigMap> = {}) {
    const config: RateLimitConfigMap = {
      ...DEFAULT_RATE_LIMITS,
      ...overrides,
    };

    this.limiters = Object.fromEntries(
      ALL_EVENTS.map((event) => [event, new RateLimiterMemory(config[event])])
    ) as Record<RateLimitedEvent, RateLimiterMemory>;
  }

  async consume(
    event: RateLimitedEvent,
    key: string
  ): Promise<RateLimitConsumeResult> {
    try {
      await this.limiters[event].consume(key);
      return { allowed: true };
    } catch (err) {
      if (err instanceof RateLimiterRes) {
        return {
          allowed: false,
          retryAfterMs: Math.max(0, Math.ceil(err.msBeforeNext)),
        };
      }
      throw err;
    }
  }
}

export class RedisChatRateLimiter implements ChatRateLimiter {
  private readonly limiters: Record<RateLimitedEvent, RateLimiterRedis>;

  constructor(redis: Redis, overrides: Partial<RateLimitConfigMap> = {}) {
    const config: RateLimitConfigMap = {
      ...DEFAULT_RATE_LIMITS,
      ...overrides,
    };

    this.limiters = Object.fromEntries(
      ALL_EVENTS.map((event) => [
        event,
        new RateLimiterRedis({
          storeClient: redis,
          keyPrefix: `chat:rl:${event}`,
          points: config[event].points,
          duration: config[event].duration,
          insuranceLimiter: new RateLimiterMemory(config[event]),
        }),
      ])
    ) as Record<RateLimitedEvent, RateLimiterRedis>;
  }

  async consume(
    event: RateLimitedEvent,
    key: string
  ): Promise<RateLimitConsumeResult> {
    try {
      await this.limiters[event].consume(key);
      return { allowed: true };
    } catch (err) {
      if (err instanceof RateLimiterRes) {
        return {
          allowed: false,
          retryAfterMs: Math.max(0, Math.ceil(err.msBeforeNext)),
        };
      }
      throw err;
    }
  }
}
