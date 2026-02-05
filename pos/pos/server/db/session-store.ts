import type { SessionData } from "express-session";
import { drizzle } from "drizzle-orm";
import { sessions } from "./schema";

export class DatabaseSessionStore {
  constructor(private db: ReturnType<typeof drizzle>) {}

  async destroy(sid: string, callback?: (err?: any) => void): Promise<void> {
    try {
      await db.delete(sessions).where(eq(sessions.sid, sid));
      callback?.();
    } catch (error) {
      callback?.(error);
    }
  }

  async get(sid: string, callback?: (err?: any, sessionData?: SessionData | null) => void): Promise<void> {
    try {
      const result = await db.select().from(sessions).where(eq(sessions.sid, sid)).limit(1);
      const sessionData = result[0]?.data;
      callback?.(null, sessionData);
    } catch (error) {
      callback?.(error);
    }
  }

  async set(sid: string, sessionData: SessionData, callback?: (err?: any) => void): Promise<void> {
    try {
      const existingSession = await db.select().from(sessions).where(eq(sessions.sid, sid)).limit(1);

      if (existingSession.length > 0) {
        // Update existing session
        await db.update(sessions)
          .set({ data: sessionData })
          .where(eq(sessions.sid, sid));
      } else {
        // Create new session
        await db.insert(sessions).values({
          sid,
          data: sessionData,
          expires: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
        });
      }

      callback?.();
    } catch (error) {
      callback?.(error);
    }
  }

  async touch(sid: string, callback?: (err?: any) => void): Promise<void> {
    try {
      await db.update(sessions)
        .set({ expires: new Date(Date.now() + 24 * 60 * 60 * 1000) })
        .where(eq(sessions.sid, sid));
      callback?.();
    } catch (error) {
      callback?.(error);
    }
  }
}

export function setupDatabaseSessionStore(app: any): void {
  // Override the session store methods
  app.sessionStore.destroy = (sid, callback) => {
    app.sessionStore.destroy(sid, callback);
  };

  app.sessionStore.get = (sid, callback) => {
    app.sessionStore.get(sid, callback);
  };

  app.sessionStore.set = (sid, sessionData, callback) => {
    app.sessionStore.set(sid, sessionData, callback);
  };

  app.sessionStore.touch = (sid, callback) => {
    app.sessionStore.touch(sid, callback);
  };

  console.log("[SESSION] Database session store configured");
}