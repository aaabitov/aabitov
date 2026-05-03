import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull(),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

export const gameSessions = sqliteTable("game_sessions", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  createdByUserId: text("created_by_user_id").notNull(),
  status: text("status").notNull(),
  boardSize: integer("board_size").notNull(),
  boardNumbers: text("board_numbers").notNull(),
  maxPlayers: integer("max_players").notNull(),
  winnerPlayerId: text("winner_player_id"),
  startedAt: integer("started_at", { mode: "timestamp_ms" }),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const gamePlayers = sqliteTable("game_players", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  userId: text("user_id"),
  displayName: text("display_name").notNull(),
  color: text("color").notNull(),
  isBot: integer("is_bot", { mode: "boolean" }).notNull().default(false),
  nextTarget: integer("next_target").notNull().default(1),
  errors: integer("errors").notNull().default(0),
  joinedAt: integer("joined_at", { mode: "timestamp_ms" }).notNull(),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
});

export const matchAttempts = sqliteTable("match_attempts", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  playerId: text("player_id").notNull(),
  expectedNumber: integer("expected_number").notNull(),
  selectedNumber: integer("selected_number").notNull(),
  isCorrect: integer("is_correct", { mode: "boolean" }).notNull(),
  happenedAt: integer("happened_at", { mode: "timestamp_ms" }).notNull(),
});

export const userRatings = sqliteTable("user_ratings", {
  userId: text("user_id").primaryKey(),
  rating: integer("rating").notNull().default(1000),
  wins: integer("wins").notNull().default(0),
  losses: integer("losses").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
