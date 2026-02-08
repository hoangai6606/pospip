import session from "express-session";
import type { Express } from "express";
import { DatabaseSessionStore } from "./session-database-store";

declare module "express-session" {
  interface SessionData {
    userId?: string;
    user?: {
      id: string;
      username: string;
      email: string;
      name: string;
      role?: string;
      memberCode?: string;
      permissions?: string[];
      isSuperAdmin?: boolean;
      tenantId?: string;
      tenant?: any;
      storeId?: string;
      store?: any;
      assignedStores?: string[];
    };
    _tenantContext?: any;
  }
}

export function setupSession(app: Express): void {
  const store = new DatabaseSessionStore();

  app.use(
    session({
      store,
      secret: process.env.SESSION_SECRET || "dev-secret-key",
      resave: false,
      saveUninitialized: false, // Don't save empty sessions
      cookie: {
        secure: false,
        httpOnly: true,
        sameSite: "lax",
        maxAge: 1000 * 60 * 60 * 24, // 24 hours
      },
    }),
  );
}
