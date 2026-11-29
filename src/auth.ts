import NextAuth, { type DefaultSession } from "next-auth";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { getPrismaClient } from "@/server/db";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      avatarColor: string;
      lastRoomId: string | null;
    } & DefaultSession["user"];
  }

  interface User {
    avatarColor?: string;
    lastRoomId?: string | null;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  adapter: PrismaAdapter(getPrismaClient()),
  session: {
    strategy: "database",
  },
  pages: {
    signIn: "/",
    error: "/auth/error",
  },
  providers: [GitHub, Google],
  callbacks: {
    session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
        session.user.avatarColor = user.avatarColor ?? "#6366f1";
        session.user.lastRoomId = user.lastRoomId ?? null;
      }
      return session;
    },
  },
}));
