import { eq, lt } from "drizzle-orm";
import session from "express-session";
import type { SessionData } from "express-session";
import { db, schema } from "./db/db";

export class DatabaseSessionStore extends session.Store {
  constructor() {
    super();
  }

  async destroy(sid: string, callback?: (err?: any) => void): Promise<void> {
    try {
      await db.delete(schema.sessions)
        .where(eq(schema.sessions.sid, sid));
      callback?.();
    } catch (error) {
      callback?.(error);
    }
  }

  async get(sid: string, callback?: (err?: any, sessionData?: SessionData | null) => void): Promise<void> {
    try {
      const result = await db.select({
        sess: schema.sessions.sess,
        expire: schema.sessions.expire,
      })
      .from(schema.sessions)
      .where(eq(schema.sessions.sid, sid))
      .limit(1);

      if (result.length === 0) {
        return callback?.(null, null);
      }

      // Check expiry
      if (result[0].expire < new Date()) {
        await this.destroy(sid);
        return callback?.(null, null);
      }

      callback?.(null, result[0].sess as SessionData);
    } catch (error) {
      callback?.(error);
    }
  }

  async set(sid: string, sessionData: SessionData, callback?: (err?: any) => void): Promise<void> {
    try {
      const expire = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

      // Use upsert (insert on conflict)
      await db.insert(schema.sessions)
        .values({
          sid,
          sess: sessionData as any,
          expire,
        })
        .onConflictDoUpdate({
          target: schema.sessions.sid,
          set: {
            sess: sessionData as any,
            expire,
          },
        });

      callback?.();
    } catch (error) {
      callback?.(error);
    }
  }

  async touch(sid: string, sessionData: SessionData, callback?: (err?: any) => void): Promise<void> {
    try {
      const expire = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await db.update(schema.sessions)
        .set({ expire })
        .where(eq(schema.sessions.sid, sid));
      callback?.();
    } catch (error) {
      callback?.(error);
    }
  }

  // Clean up expired sessions (optional, can be run periodically)
  async prune(): Promise<void> {
    await db.delete(schema.sessions)
      .where(lt(schema.sessions.expire, new Date()));
  }
}
