import { pool } from "@workspace/db";
export async function ensureEmployeeProfileMigration() {
  await pool.query(`CREATE TABLE IF NOT EXISTS employee_profiles (employee_id integer PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE, profile jsonb NOT NULL DEFAULT '{}'::jsonb)`);
}
