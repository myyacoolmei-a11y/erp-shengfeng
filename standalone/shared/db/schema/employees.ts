import type { EmployeeProfile } from "../../employeeProfile";
import { pgTable, text, serial, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const employeesTable = pgTable("employees", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone"),
  position: text("position").notNull().default("業務"),
  status: text("status").notNull().default("在職"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertEmployeeSchema = createInsertSchema(employeesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertEmployee = z.infer<typeof insertEmployeeSchema>;
export type Employee = typeof employeesTable.$inferSelect;

export const employeeProfilesTable = pgTable("employee_profiles", {
  employeeId: integer("employee_id").primaryKey().references(() => employeesTable.id, { onDelete: "cascade" }),
  profile: jsonb("profile").$type<EmployeeProfile>().notNull().default({}),
});
