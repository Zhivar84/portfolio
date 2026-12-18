import {sqliteTable,text,integer} from "drizzle-orm/sqlite-core";
export const portfolio=sqliteTable("portfolio",{id:integer("id").primaryKey(),content:text("content").notNull(),revision:integer("revision").notNull()});
export const climate=sqliteTable("climate",{id:integer("id").primaryKey(),place:text("place").notNull(),weather:text("weather").notNull(),refreshed:integer("refreshed").notNull()});
export const panelLock=sqliteTable("panel_lock",{
  id:integer("id").primaryKey(),salt:text("salt").notNull(),verifier:text("verifier").notNull(),
  tries:integer("tries").notNull(),retry:integer("retry").notNull()
});
export const grants=sqliteTable("panel_grants",{
  digest:text("digest").primaryKey(),owner:text("owner").notNull(),expires:integer("expires").notNull()
});
