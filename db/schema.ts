import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const appUsers = sqliteTable("app_users", {
  email: text("email").primaryKey(),
  displayName: text("display_name").notNull().default(""),
  role: text("role", { enum: ["superadmin", "admin", "user"] }).notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const assets = sqliteTable("assets", {
  id: text("id").primaryKey(),
  source: text("source").notNull(),
  assignedTo: text("assigned_to").notNull().default(""),
  hostName: text("host_name").notNull().default(""),
  status: text("status").notNull().default("Disponible"),
  ownership: text("ownership").notNull().default(""),
  type: text("type").notNull().default(""),
  serial: text("serial").notNull().default(""),
  brand: text("brand").notNull().default(""),
  model: text("model").notNull().default(""),
  specs: text("specs").notNull().default(""),
  previousUsers: text("previous_users").notNull().default(""),
  notes: text("notes").notNull().default(""),
  value: text("value").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  qualityFlags: text("quality_flags").notNull().default("[]"),
  revision: integer("revision").notNull().default(1),
});
