import { z } from "zod";
import type { EmployeeProfile } from "../../shared/employeeProfile";
import { hasEmployeePosition } from "../../shared/employeePositions";
import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, employeesTable, employeeProfilesTable } from "@workspace/db";
import { CreateEmployeeBody, UpdateEmployeeBody } from "@workspace/api-zod";
import { requireRole, effectiveRoles } from "../lib/auth";
import {
  computeAllEmployeeKpis,
  computeEmployeeKpi,
  parseStatsRange,
  type StatsRangeParams,
} from "../lib/statistics/statisticsService";
import { currentMonthParam } from "../lib/statistics/dateRange";

const router: IRouter = Router();

const READ_ROLES = ["super_admin", "owner", "admin", "sales", "distributor", "accountant", "engineer", "technician"];
const WRITE_ROLES = ["super_admin", "owner", "admin"];
const OWNER_ROLES = ["super_admin", "owner"];

const profileSchema = z.object({
  legalName: z.string().trim().max(1000).optional(),
  birthDate: z.string().trim().max(1000) .refine(v => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v), "日期格式錯誤").optional(),
  gender: z.string().trim().max(1000).optional(),
  email: z.union([z.literal(""), z.string().trim().email().max(254)]).optional(),
  lineId: z.string().trim().max(1000).optional(),
  registeredAddress: z.string().trim().max(1000).optional(),
  contactAddress: z.string().trim().max(1000).optional(),
  emergencyName: z.string().trim().max(1000).optional(),
  emergencyRelation: z.string().trim().max(1000).optional(),
  emergencyPhone: z.string().trim().max(1000).optional(),
  employeeNo: z.string().trim().max(1000).optional(),
  department: z.string().trim().max(1000).optional(),
  jobTitle: z.string().trim().max(1000).optional(),
  supervisor: z.string().trim().max(1000).optional(),
  employmentType: z.string().trim().max(1000).optional(),
  hireDate: z.string().trim().max(1000) .refine(v => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v), "日期格式錯誤").optional(),
  probationEnd: z.string().trim().max(1000) .refine(v => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v), "日期格式錯誤").optional(),
  leaveDate: z.string().trim().max(1000) .refine(v => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v), "日期格式錯誤").optional(),
  laborInsuranceDate: z.string().trim().max(1000) .refine(v => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v), "日期格式錯誤").optional(),
  healthInsuranceDate: z.string().trim().max(1000) .refine(v => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v), "日期格式錯誤").optional(),
  insuranceEndDate: z.string().trim().max(1000) .refine(v => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v), "日期格式錯誤").optional(),
  laborInsuranceLevel: z.string().trim().max(1000).optional(),
  healthInsuranceLevel: z.string().trim().max(1000).optional(),
  skills: z.string().trim().max(1000).optional(),
  certificateName: z.string().trim().max(1000).optional(),
  certificateNumber: z.string().trim().max(1000).optional(),
  certificateExpiry: z.string().trim().max(1000) .refine(v => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v), "日期格式錯誤").optional(),
  trainingNotes: z.string().trim().max(1000).optional(),
}).strict();
const createWithProfile = CreateEmployeeBody.extend({ profile: profileSchema.optional() });
const updateWithProfile = UpdateEmployeeBody.extend({ profile: profileSchema.optional() });

function perfParams(query: Record<string, unknown>): StatsRangeParams {
  return {
    period: query.period as string | undefined,
    month: query.month as string | undefined,
    quarter: query.quarter as string | undefined,
    year: query.year as string | undefined,
    from: query.from as string | undefined,
    to: query.to as string | undefined,
  };
}

router.get("/employees", requireRole(...READ_ROLES), async (req, res): Promise<void> => {
  const { position, status } = req.query as { position?: string; status?: string };
  const conditions = [];
  if (status) conditions.push(eq(employeesTable.status, status));

  const employees = await db
    .select()
    .from(employeesTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(employeesTable.name);

  res.setHeader("Cache-Control", "private, no-store");
  const canManage = !!req.user && effectiveRoles(req.user).some(role => WRITE_ROLES.includes(role));
  const canReadProfile = req.query.includeProfile === "true" && canManage;
  if (req.query.includeProfile === "true" && !canManage) { res.status(403).json({error:"您沒有員工個資權限"}); return; }
  const profiles = canReadProfile ? await db.select().from(employeeProfilesTable) : [];
  const profilesById = new Map(profiles.map(row => [row.employeeId, row.profile]));
  res.json(employees.filter(e => !position || hasEmployeePosition(e.position, position)).map(e => ({
    ...e,
    ...(!canManage ? { phone: null, notes: null } : {}),
    ...(canReadProfile ? { profile: profilesById.get(e.id) ?? {} } : {}),
    createdAt: e.createdAt instanceof Date ? e.createdAt.toISOString() : e.createdAt,
    updatedAt: e.updatedAt instanceof Date ? e.updatedAt.toISOString() : e.updatedAt,
  })));
});

router.get("/employees/performance", requireRole(...READ_ROLES), async (req, res): Promise<void> => {
  const params = perfParams(req.query as Record<string, unknown>);
  if (!params.period && !params.month) {
    params.period = "month";
    params.month = currentMonthParam();
  }
  try {
    const range = parseStatsRange(params);
    const rows = await computeAllEmployeeKpis(range);
    res.json(rows);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Invalid period" });
  }
});

router.get("/employees/:id/performance", requireRole(...READ_ROLES), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const params = perfParams(req.query as Record<string, unknown>);
  if (!params.period && !params.month) {
    params.period = "month";
    params.month = currentMonthParam();
  }

  const [employee] = await db.select().from(employeesTable).where(eq(employeesTable.id, id));
  if (!employee) { res.status(404).json({ error: "找不到員工" }); return; }

  try {
    const row = await computeEmployeeKpi(employee, params);
    res.json(row);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Invalid period" });
  }
});

router.post("/employees", requireRole(...WRITE_ROLES), async (req, res): Promise<void> => {
  const parsed = createWithProfile.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { profile, ...data } = parsed.data;
  if (!effectiveRoles(req.user!).some(role=>OWNER_ROLES.includes(role)) && data.status && data.status !== "在職") {res.status(403).json({error:"僅老闆可設定任職狀態"}); return;}
  const employee = await db.transaction(async tx => {
    const [created] = await tx.insert(employeesTable).values(data).returning();
    if (profile) await tx.insert(employeeProfilesTable).values({ employeeId: created.id, profile });
    return created;
  });
  res.status(201).json({
    ...employee,
    profile: profile ?? {},
    createdAt: employee.createdAt instanceof Date ? employee.createdAt.toISOString() : employee.createdAt,
    updatedAt: employee.updatedAt instanceof Date ? employee.updatedAt.toISOString() : employee.updatedAt,
  });
});

router.get("/employees/:id", requireRole(...READ_ROLES), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [employee] = await db.select().from(employeesTable).where(eq(employeesTable.id, id));
  if (!employee) { res.status(404).json({ error: "找不到員工" }); return; }
  res.setHeader("Cache-Control", "private, no-store");
  const canReadProfile = !!req.user && effectiveRoles(req.user).some(role => WRITE_ROLES.includes(role));
  const [profileRow] = canReadProfile ? await db.select().from(employeeProfilesTable).where(eq(employeeProfilesTable.employeeId, id)) : [];
  res.json({
    ...employee,
    ...(!canReadProfile ? { phone: null, notes: null } : {}),
    ...(canReadProfile ? { profile: profileRow?.profile ?? {} } : {}),
    createdAt: employee.createdAt instanceof Date ? employee.createdAt.toISOString() : employee.createdAt,
    updatedAt: employee.updatedAt instanceof Date ? employee.updatedAt.toISOString() : employee.updatedAt,
  });
});

router.patch("/employees/:id", requireRole(...WRITE_ROLES), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = updateWithProfile.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { profile, ...data } = parsed.data;
  if (!effectiveRoles(req.user!).some(role=>OWNER_ROLES.includes(role)) && data.status !== undefined) {
    const [existing] = await db.select({status: employeesTable.status}).from(employeesTable).where(eq(employeesTable.id,id));
    if (existing && data.status !== existing.status) {res.status(403).json({error:"僅老闆可設定任職狀態"});return;}
    delete data.status;
  }
  const result = await db.transaction(async tx => {
    const [employee] = await tx.update(employeesTable).set({ ...data, updatedAt: new Date() }).where(eq(employeesTable.id, id)).returning();
    if (!employee) return null;
    const [current] = await tx.select().from(employeeProfilesTable).where(eq(employeeProfilesTable.employeeId, id));
    const merged: EmployeeProfile = { ...current?.profile, ...profile };
    if (profile) await tx.insert(employeeProfilesTable).values({ employeeId: id, profile: merged }).onConflictDoUpdate({ target: employeeProfilesTable.employeeId, set: { profile: merged } });
    return { employee, profile: merged };
  });
  const employee = result?.employee;
  if (!employee) { res.status(404).json({ error: "找不到員工" }); return; }
  res.json({
    ...employee,
    profile: result?.profile ?? {},
    createdAt: employee.createdAt instanceof Date ? employee.createdAt.toISOString() : employee.createdAt,
    updatedAt: employee.updatedAt instanceof Date ? employee.updatedAt.toISOString() : employee.updatedAt,
  });
});

router.delete("/employees/:id", requireRole(...OWNER_ROLES), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [employee] = await db.delete(employeesTable).where(eq(employeesTable.id, id)).returning();
  if (!employee) { res.status(404).json({ error: "找不到員工" }); return; }
  res.sendStatus(204);
});

export default router;
