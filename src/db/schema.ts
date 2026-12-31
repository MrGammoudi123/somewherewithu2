import {
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  boolean,
} from "drizzle-orm/pg-core";

/** The two people who can ever enter the world. Seeded from invitation codes. */
export const players = pgTable("players", {
  id: serial("id").primaryKey(),
  role: text("role").notNull().unique(), // "host" | "guest"
  name: text("name").notNull(),
  inviteHash: text("invite_hash").notNull(),
  appearance: jsonb("appearance").notNull().$type<Appearance>(),
  onboarded: boolean("onboarded").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  playerId: integer("player_id").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Last known position + pose of each player. Survives refreshes. */
export const presence = pgTable("presence", {
  playerId: integer("player_id").primaryKey(),
  x: doublePrecision("x").notNull(),
  y: doublePrecision("y").notNull(),
  dir: text("dir").notNull().default("down"),
  moving: boolean("moving").notNull().default(false),
  pose: text("pose").notNull().default("none"),
  zone: text("zone").notNull().default("arrival"),
  emote: text("emote"),
  emoteAt: timestamp("emote_at"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  text: text("text").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Couple interactions that need the other player's consent (hug, hold hands). */
export const interactions = pgTable("interactions", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(), // "hug" | "hands" | "dance" | "flower"
  fromId: integer("from_id").notNull(),
  toId: integer("to_id").notNull(),
  status: text("status").notNull().default("pending"), // pending | accepted | declined
  anchorX: doublePrecision("anchor_x"),
  anchorY: doublePrecision("anchor_y"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at"),
});

export const journalEntries = pgTable("journal_entries", {
  id: serial("id").primaryKey(),
  authorId: integer("author_id").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Key/value store for shared persistent world state (tree growth, events...). */
export const worldState = pgTable("world_state", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type Appearance = {
  skin: string;
  hair: string;
  hairStyle: "short" | "long" | "bun" | "curly";
  outfit: string;
  /** Optional (M007.2); older rows simply do not have it. */
  accessory?: "none" | "jasmine" | "glasses" | "scarf";
};
