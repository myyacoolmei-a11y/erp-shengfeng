import { employeeProfileGroups, completedYears, todayTaipei, type EmployeeProfile } from "../../../shared/employeeProfile";
import { splitPositions, samePersonKey } from "../../../shared/employeePositions";
import { useState, useMemo } from "react";
import { Link } from "wouter";
import { useAuth, hasRole } from "@/contexts/auth-context";
import {
  useListEmployees, useCreateEmployee, useUpdateEmployee,
  useListEmployeesPerformance, useGetEmployeePerformance,
  getListEmployeesQueryKey,
} from "@workspace/api-client-react";
import type { ListEmployeesPerformanceParams } from "@workspace/api-client-react";
import { invalidateStatistics } from "@/lib/invalidateStatistics";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogBody, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Pencil, UserX, ContactRound } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const POSITIONS = ["業務", "師傅技師", "行政", "會計", "老闆"];

// The existing database stores a text position. Multiple responsibilities are
// encoded as a comma-separated value for backward compatibility. They are NOT
// login permissions; permissions remain in the user-account subsystem.
function uniquePositions(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

const POSITION_COLORS: Record<string, string> = {
  "業務": "bg-blue-100 text-blue-700",
  "師傅技師": "bg-purple-100 text-purple-700",
  "行政": "bg-orange-100 text-orange-700",
  "會計": "bg-pink-100 text-pink-700",
  "老闆": "bg-amber-100 text-amber-700",
};

type PeriodMode = "month" | "quarter" | "year" | "custom";

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function currentQuarter() {
  const now = new Date();
  return `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
}

function currentYear() {
  return String(new Date().getFullYear());
}

function fmtMoney(n: number) {
  return `NT$${Math.round(n).toLocaleString()}`;
}

function fmtPct(n: number) {
  return `${Math.round(n * 100)}%`;
}

function PerformanceSummary({ perf }: { perf?: { sales: any; technician: any } }) {
  if (!perf) return null;
  return (
    <div className="mt-3 space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2">
        {[["報價件數", perf.sales.quoteCount], ["業務案件", perf.sales.caseCount ?? perf.sales.wonCount], ["成交業績", fmtMoney(perf.sales.wonAmount)], ["已收款", fmtMoney(perf.sales.collectedAmount ?? 0)]].map(([label, value]) => (
          <div key={label}><p className="text-[11px] text-muted-foreground">{label}</p><p className="text-sm font-semibold tabular-nums">{value}</p></div>
        ))}
      </div>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer py-1 font-medium">查看完整績效</summary>
        <PerformanceCards perf={perf} />
      </details>
    </div>
  );
}

function PerformanceCards({ perf }: { perf: { sales: any; technician: any } }) {
  return (
    <div className="space-y-3 pt-2 border-t">
      <p className="text-xs font-semibold text-muted-foreground">業務績效</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          ["報價件數", perf.sales.quoteCount],
          ["報價金額", fmtMoney(perf.sales.quoteAmount)],
          ["業務案件", perf.sales.caseCount ?? perf.sales.wonCount],
          ["業務安裝", perf.sales.salesInstallCount ?? 0],
          ["業務保養", perf.sales.salesMaintenanceCount ?? 0],
          ["業務維修", perf.sales.salesRepairCount ?? 0],
          ["業務其他", perf.sales.salesOtherCount ?? 0],
          ["成交業績", fmtMoney(perf.sales.wonAmount)],
          ["報價成交率", fmtPct(perf.sales.winRate)],
          ["已收金額", fmtMoney(perf.sales.collectedAmount ?? 0)],
          ["未收金額", fmtMoney(perf.sales.unpaidAmount ?? 0)],
          ["收款率", fmtPct(perf.sales.collectionRate ?? 0)],
          ["平均客單價", fmtMoney(perf.sales.avgTicket)],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-md border px-2 py-1.5">
            <p className="text-[10px] text-muted-foreground">{label}</p>
            <p className="text-sm font-medium">{value}</p>
          </div>
        ))}
      </div>
      <p className="text-xs font-semibold text-muted-foreground">技師績效</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          ["安裝件數", perf.technician.installCount],
          ["保養件數", perf.technician.maintenanceCount],
          ["維修件數", perf.technician.repairCount],
          ["完成派工", perf.technician.completedWorkOrderCount],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-md border px-2 py-1.5">
            <p className="text-[10px] text-muted-foreground">{label}</p>
            <p className="text-sm font-medium">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Employees() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<string>("在職");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("month");
  const [month, setMonth] = useState(currentMonth());
  const [quarter, setQuarter] = useState(currentQuarter());
  const [year, setYear] = useState(currentYear());
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [editItem, setEditItem] = useState<any>(null);
  const [viewItem, setViewItem] = useState<any>(null);
  const [viewTab, setViewTab] = useState("基本資料");
  const [search, setSearch] = useState("");
  const [disableId, setDisableId] = useState<number | null>(null);


  const perfParams = useMemo((): ListEmployeesPerformanceParams => {
    if (periodMode === "month") return { period: "month", month };
    if (periodMode === "quarter") return { period: "quarter", quarter };
    if (periodMode === "year") return { period: "year", year };
    return { period: "custom", from: customFrom, to: customTo };
  }, [periodMode, month, quarter, year, customFrom, customTo]);

  const perfEnabled = periodMode !== "custom" || (customFrom.length > 0 && customTo.length > 0);

  const { user } = useAuth();
  const canManage = hasRole(user, "owner", "super_admin", "admin");
  const payrollOwner = hasRole(user, "owner", "super_admin");
  const { data: employees, isLoading } = useListEmployees(canManage ? { includeProfile: true } : {}, { query: { queryKey: [...getListEmployeesQueryKey(canManage ? { includeProfile: true } : {}), user?.id, canManage], staleTime: 0 } as any });
  const { data: performanceList, isError: performanceError, refetch: refreshPerformance } = useListEmployeesPerformance(perfParams, {
    query: { enabled: perfEnabled, refetchInterval: 30000, refetchOnMount: "always", refetchOnWindowFocus: "always" } as any,
  });
  const { data: editPerformance } = useGetEmployeePerformance(
    editItem?.id ?? 0,
    perfParams,
    { query: { enabled: !!editItem && perfEnabled, refetchOnMount: "always" } as any },
  );

  const perfByEmployeeId = new Map((performanceList ?? []).map(p => [p.employeeId, p]));

  const createMutation = useCreateEmployee({
    mutation: {
      onError: (error) => toast({ title: "儲存失敗", description: error instanceof Error ? error.message : "請重新確認資料", variant: "destructive" }),
      onSuccess: (saved) => {
        queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey() });
        invalidateStatistics(queryClient);
        setShowCreate(false);
        setViewTab("基本資料"); setViewItem(saved);
        toast({ title: "員工已新增" });
      },
    },
  });
  const updateMutation = useUpdateEmployee({
    mutation: {
      onError: (error) => toast({ title: "儲存失敗", description: error instanceof Error ? error.message : "請重新確認資料", variant: "destructive" }),
      onSuccess: (saved) => {
        queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey() });
        invalidateStatistics(queryClient);
        if (editItem) { setViewTab("基本資料"); setViewItem(saved); }
        setEditItem(null);
        setDisableId(null);
        toast({ title: "員工資料已更新" });
      },
    },
  });

  const emptyForm = { name: "", phone: "", position: "業務", status: "在職", notes: "", profile: {} as EmployeeProfile };
  const [form, setForm] = useState(emptyForm);
  const [profileTab, setProfileTab] = useState("基本資料");

  const groupedEmployees = useMemo(() => {
    const groups = new Map<string, { employee: NonNullable<typeof employees>[number]; records: NonNullable<typeof employees>; positions: string[] }>();
    for (const employee of employees ?? []) {
      const key = samePersonKey(employee);
      const group = groups.get(key);
      if (!group) {
        groups.set(key, { employee, records: [employee], positions: splitPositions(employee.position) });
      } else {
        group.records.push(employee);
        group.positions = uniquePositions([...group.positions, ...splitPositions(employee.position)]);
        // Prioritize active record for display, while retaining all original IDs.
        const rank = (status: string) => status === "在職" ? 0 : status === "配合" ? 1 : 2;
        if (rank(employee.status) < rank(group.employee.status) || (rank(employee.status) === rank(group.employee.status) && employee.id < group.employee.id)) group.employee = employee;
      }
    }
    return [...groups.values()];
  }, [employees]);
  const filtered = groupedEmployees.filter(
    g => (statusFilter === "全部" || g.records.some(e => e.status === statusFilter)) && (!search.trim() || [g.employee.name, ...(canManage ? [g.employee.phone, g.employee.profile?.legalName, g.employee.profile?.employeeNo] : [])].some(v => v?.toLowerCase().includes(search.trim().toLowerCase())))
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">員工管理</h1>
          <p className="text-sm text-muted-foreground mt-1">
            管理員工基本資料、任職狀態與工作績效。
          </p>
        </div>
        {canManage && <Button size="sm" onClick={() => { setForm(emptyForm); setProfileTab("基本資料"); setShowCreate(true); }}>
          <Plus className="h-4 w-4 mr-1" />新增員工
        </Button>}
      </div>

      <div className="flex flex-wrap gap-2">
        {payrollOwner && <Link href="/employees/settings"><Button variant="outline">員工薪資設定</Button></Link>}
        {payrollOwner && <Link href="/employees/payroll"><Button variant="outline">每月薪資結算</Button></Link>}
      </div>
      {canManage && <><div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{[["在職人數", groupedEmployees.filter(g=>g.employee.status==="在職").length],["配合人員",groupedEmployees.filter(g=>g.employee.status==="配合").length],["本月生日",groupedEmployees.filter(g=>g.employee.status==="在職" && g.employee.profile?.birthDate?.slice(5,7)===todayTaipei().slice(5,7)).length],["資料未完整",groupedEmployees.filter(g=>g.employee.status==="在職" && (!g.employee.phone || !g.employee.profile?.birthDate || !g.employee.profile?.contactAddress || !g.employee.profile?.hireDate)).length]].map(([label,count])=><Card key={label}><CardContent className="p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-semibold">{count}</p></CardContent></Card>)}</div><Input placeholder="搜尋姓名、手機或員工編號" value={search} onChange={e=>setSearch(e.target.value)} /></>}
      <div className="flex gap-2 flex-wrap items-center">
        {["全部", "在職", "配合", "離職"].map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
              statusFilter === s
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background border-border hover:bg-muted"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 items-end border rounded-lg p-3 bg-muted/30">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">統計期間</Label>
          <div className="flex gap-1 flex-wrap">
            {([
              ["month", "本月"],
              ["quarter", "本季"],
              ["year", "本年"],
              ["custom", "自訂日期"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPeriodMode(id)}
                className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                  periodMode === id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background border-border hover:bg-muted"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {periodMode === "month" && (
          <Input type="month" className="h-8 w-36 text-xs" value={month} onChange={e => setMonth(e.target.value)} />
        )}
        {periodMode === "quarter" && (
          <Select value={quarter} onValueChange={setQuarter}>
            <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[1, 2, 3, 4].map(q => {
                const y = new Date().getFullYear();
                const val = `${y}-Q${q}`;
                return <SelectItem key={val} value={val}>{y} Q{q}</SelectItem>;
              })}
            </SelectContent>
          </Select>
        )}
        {periodMode === "year" && (
          <Input type="number" className="h-8 w-24 text-xs" value={year} min={2020} max={2100}
            onChange={e => setYear(e.target.value)} />
        )}
        {periodMode === "custom" && (
          <div className="flex gap-2 items-center">
            <Input type="date" className="h-8 w-36 text-xs" value={customFrom} onChange={e => setCustomFrom(e.target.value)} />
            <span className="text-xs text-muted-foreground">~</span>
            <Input type="date" className="h-8 w-36 text-xs" value={customTo} onChange={e => setCustomTo(e.target.value)} />
          </div>
        )}
        <span className="text-xs text-muted-foreground ml-auto self-center">共 {filtered.length} 人</span>
      </div>

      {performanceError && <p className="text-sm text-red-600">績效資料讀取失敗，請重新查詢。 <Button variant="outline" size="sm" onClick={() => refreshPerformance()}>重新查詢</Button></p>}
      {isLoading ? (
        <div className="space-y-2">{[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : filtered.length > 0 ? (
        <Card>
          <CardContent className="p-0">
            <div className="divide-y">
              {filtered.map(({ employee: e, records, positions }) => (
                <div key={e.id} className="px-4 py-4 flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {canManage ? <button className="font-medium text-sm hover:underline text-primary" onClick={()=>{setViewTab("基本資料");setViewItem(e);}}>{e.name}</button> : <span className="font-medium text-sm">{e.name}</span>}
                      {positions.map(position => (
                        <span key={position} className={`text-xs px-2 py-0.5 rounded font-medium ${POSITION_COLORS[position] ?? "bg-gray-100 text-gray-700"}`}>
                          {position}
                        </span>
                      ))}
                      <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                        e.status === "在職" ? "bg-green-100 text-green-700"
                        : e.status === "配合" ? "bg-yellow-100 text-yellow-700"
                        : "bg-gray-100 text-gray-500"
                      }`}>
                        {e.status}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5 flex gap-3 flex-wrap">
                      {canManage && e.phone && <span>{e.phone}</span>}
                      {canManage && e.profile?.hireDate && <span>到職：{e.profile.hireDate} · 年資 {completedYears(e.profile.hireDate) ?? "—"} 年</span>}
                      {canManage && e.profile?.birthDate?.slice(5,7) === todayTaipei().slice(5,7) && e.status === "在職" && <span className="text-amber-700">本月生日</span>}
                      {canManage && e.notes && <span className="truncate max-w-xs">{e.notes}</span>}

                    </div>
                    <PerformanceSummary perf={perfByEmployeeId.get(e.id)} />
                  </div>
                  {canManage && <div className="flex flex-wrap justify-end gap-1 ml-2">
                    <Button variant="outline" size="sm" onClick={()=>{setViewTab("基本資料");setViewItem(e);}}><ContactRound className="h-4 w-4 mr-1"/>個人檔案</Button>
                    <Button
                      variant="ghost" size="icon" className="h-7 w-7" title="編輯員工個人資料"
                      onClick={() => {
                        setForm({ name: e.name, phone: e.phone ?? "", position: positions.join("、"), status: e.status, notes: e.notes ?? "", profile: { ...e.profile } });
                        setProfileTab("基本資料");
                        setEditItem(e);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    {payrollOwner && e.status !== "離職" && (
                      <Button
                        variant="ghost" size="icon" className="h-7 w-7 text-orange-600 hover:text-orange-700"
                        title="標記為離職" onClick={() => setDisableId(e.id)}
                      >
                        <UserX className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">
              {statusFilter === "全部" ? "尚無員工資料" : `目前無「${statusFilter}」的員工`}
            </p>
          </CardContent>
        </Card>
      )}

      {canManage && [showCreate && "create", editItem && "edit"].filter(Boolean).map(mode => (
        <Dialog key={mode as string} open={true} onOpenChange={() => mode === "create" ? setShowCreate(false) : setEditItem(null)}>
          <DialogContent className="w-[calc(100%-1rem)] max-w-3xl max-h-[90dvh]">
            <DialogHeader>
              <DialogTitle>{mode === "create" ? "新增員工" : "編輯員工"}</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={e => {
                e.preventDefault();
                if (!form.name.trim()) { setProfileTab("基本資料"); toast({ title: "請填寫姓名", variant: "destructive" }); return; }
                if (!splitPositions(form.position).length) {
                  toast({ title: "請至少選擇一個職位", variant: "destructive" });
                  return;
                }
                if (mode === "create") {
                  const duplicate = (employees ?? []).find(e => samePersonKey(e) === samePersonKey({ ...form, id: -1 }));
                  if (duplicate && (form.phone ?? "").trim()) {
                    toast({ title: "已有相同姓名與電話的員工", description: "請編輯現有員工並勾選兼任職務，不需新增第二筆。", variant: "destructive" });
                    return;
                  }
                  createMutation.mutate({ data: form });
                } else {
                  updateMutation.mutate({ id: editItem.id, data: form });
                }
              }}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="flex flex-wrap gap-1 border-b p-3 shrink-0">
                {["基本資料", "任職資料", "保險與證照", ...(mode === "edit" ? ["工作績效"] : [])].map(tab => <Button key={tab} type="button" size="sm" variant={profileTab === tab ? "default" : "outline"} onClick={() => setProfileTab(tab)}>{tab}</Button>)}
              </div>
              <DialogBody className="space-y-4">
              {profileTab === "基本資料" && <>
              <div className="space-y-1.5">
                <Label>系統顯示姓名 *</Label>
                <Input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>手機號碼</Label>
                <Input type="tel" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              </>}
              {profileTab === "任職資料" && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>職務</Label>
                  <div className="space-y-2 rounded-md border p-2">
                    <p className="text-xs text-muted-foreground">可勾選兼任職務，與系統登入權限分開</p>
                    {POSITIONS.map(position => (
                      <label key={position} className="flex items-center gap-2 text-sm cursor-pointer">
                        <input type="checkbox" checked={splitPositions(form.position).includes(position)}
                          onChange={event => setForm(f => {
                            const existing = splitPositions(f.position);
                            const next = event.target.checked ? uniquePositions([...existing, position]) : existing.filter(v => v !== position);
                            return { ...f, position: next.join("、") };
                          })} />
                        {position}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>狀態</Label>
                  <Select disabled={!payrollOwner} value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="在職">在職</SelectItem>
                      <SelectItem value="配合">配合</SelectItem>
                      <SelectItem value="離職">離職</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>}
              {profileTab === "基本資料" && <div className="space-y-1.5">
                <Label>備註</Label>
                <Textarea rows={2} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
              </div>}
              {profileTab !== "工作績效" && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {employeeProfileGroups[profileTab as keyof typeof employeeProfileGroups]?.map(([key, label, type]) => (
                  <div key={key} className={`space-y-1.5 ${key.endsWith("Address") || key === "trainingNotes" ? "sm:col-span-2" : ""}`}>
                    <Label htmlFor={`employee-${key}`}>{label}</Label>
                    <Input id={`employee-${key}`} type={type === "date" && !form.profile[key] ? "text" : type} placeholder={type === "date" ? "YYYY-MM-DD（未填寫）" : undefined} onFocus={e => { if(type === "date") e.currentTarget.type = "date"; }} onBlur={e => { if(type === "date" && !e.currentTarget.value) e.currentTarget.type = "text"; }} value={form.profile[key] ?? ""} onChange={e => setForm(f => ({ ...f, profile: { ...f.profile, [key]: e.target.value } }))} />
                    {key === "birthDate" && completedYears(form.profile.birthDate) !== null && <p className="text-xs text-muted-foreground">年齡：{completedYears(form.profile.birthDate)} 歲</p>}
                    {key === "hireDate" && completedYears(form.profile.hireDate) !== null && <p className="text-xs text-muted-foreground">年資：{completedYears(form.profile.hireDate)} 年</p>}
                  </div>
                ))}
              </div>}
              {profileTab === "工作績效" && (editPerformance ? <PerformanceCards perf={editPerformance} /> : <p className="text-sm text-muted-foreground">尚無績效資料</p>)}
              {profileTab === "保險與證照" && <p className="text-xs text-muted-foreground">薪資請使用原有員工薪資設定。私人資料僅限管理者查閱。</p>}
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => mode === "create" ? setShowCreate(false) : setEditItem(null)}>取消</Button>
                <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>儲存</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ))}

      {canManage && viewItem && <Dialog open onOpenChange={open=>!open && setViewItem(null)}>
        <DialogContent className="w-[calc(100%-1rem)] max-w-3xl max-h-[90dvh]">
          <DialogHeader><DialogTitle>{viewItem.name} · 員工個人檔案</DialogTitle></DialogHeader>
          <div className="flex flex-wrap gap-1 border-b p-3 shrink-0">{["基本資料","任職資料","保險與證照","工作績效"].map(tab=><Button key={tab} size="sm" variant={viewTab===tab?"default":"outline"} onClick={()=>setViewTab(tab)}>{tab}</Button>)}</div>
          <DialogBody><div className="space-y-4">
            {viewTab === "工作績效" ? (perfByEmployeeId.get(viewItem.id) ? <PerformanceCards perf={perfByEmployeeId.get(viewItem.id)!}/> : <p>尚無績效資料</p>) : <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[...(viewTab === "基本資料" ? [["系統顯示姓名",viewItem.name],["手機號碼",viewItem.phone],["年齡",completedYears(viewItem.profile?.birthDate) === null ? null : `${completedYears(viewItem.profile?.birthDate)} 歲`],["備註",viewItem.notes]] : viewTab === "任職資料" ? [["職務",viewItem.position],["在職狀態",viewItem.status],["年資",completedYears(viewItem.profile?.hireDate) === null ? null : `${completedYears(viewItem.profile?.hireDate)} 年`]] : []), ...(employeeProfileGroups[viewTab as keyof typeof employeeProfileGroups] ?? []).map(([key,label])=>[label,viewItem.profile?.[key]])].map(([label,value])=><div key={label} className="rounded-md border p-3 break-words"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm whitespace-pre-wrap">{value || "尚未填寫"}</dd></div>)}
            </dl>}
            {viewTab === "任職資料" && <Link href="/attendance"><Button variant="outline" onClick={()=>setViewItem(null)}>前往出勤管理</Button></Link>}
            {viewTab === "保險與證照" && payrollOwner && <Link href="/employees/settings"><Button variant="outline" onClick={()=>setViewItem(null)}>前往薪資設定</Button></Link>}
          </div></DialogBody>
          <DialogFooter><Button variant="outline" onClick={()=>setViewItem(null)}>關閉</Button><Button onClick={()=>{setForm({name:viewItem.name,phone:viewItem.phone??"",position:viewItem.position,status:viewItem.status,notes:viewItem.notes??"",profile:{...viewItem.profile}});setProfileTab("基本資料");setEditItem(viewItem);setViewItem(null);}}>編輯資料</Button></DialogFooter>
        </DialogContent>
      </Dialog>}
      <AlertDialog open={payrollOwner && disableId !== null} onOpenChange={open => !open && setDisableId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>確認停用</AlertDialogTitle>
            <AlertDialogDescription>
              確定要將此員工標記為「離職」？歷史資料與派工紀錄將完整保留，之後仍可透過編輯重新調整狀態。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => disableId && updateMutation.mutate({ id: disableId, data: { status: "離職" } })}
              className="bg-orange-500 text-white hover:bg-orange-600"
            >
              停用
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
