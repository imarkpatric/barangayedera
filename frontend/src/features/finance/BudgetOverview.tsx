import { useState, useEffect, useCallback, useMemo } from 'react'
import { cn } from '@/lib/utils'
import { FiscalYearSelector } from '@/components/finance/FiscalYearSelector'
import { ExpenseClassCard } from '@/components/finance/ExpenseClassCard'
import { ComplianceWarning } from '@/components/finance/ComplianceWarning'
import { KpiChart } from '@/components/finance/KpiChart'
import { getAppropriations, type ApiAppropriation } from '@/api/appropriations'
import { getIncomeAccounts, type ApiIncomeAccount } from '@/api/incomeAccounts'
import { getDisbursements, type ApiDisbursement } from '@/api/disbursements'
import { getRevenues, type ApiRevenue } from '@/api/revenues'
import { getFinanceConfig, type ComplianceWarningItem } from '@/api/settings'
import { useWidgetConfig } from '@/components/dashboard/useWidgetConfig'
import { BUDGET_WIDGETS } from '@/components/dashboard/widgetRegistry'
import { WidgetSheet } from '@/components/dashboard/WidgetSheet'
import { useUserRole } from '@/auth/guards'

type ChartType = 'bar' | 'line' | 'area'

type DatedRecord = {
  amount?: number | null
  fiscal_year?: number | null
  status?: string | null
  disbursement_date?: string | null
  revenue_date?: string | null
}

function toNumber(val: unknown): number {
  const n = Number(val)
  return Number.isFinite(n) ? n : 0
}

function normalizeDateKey(raw?: string | null): string {
  if (!raw) return ''
  return raw.slice(0, 10)
}

function matchesFiscalYear(record: DatedRecord, year: number, dateField: 'disbursement_date' | 'revenue_date'): boolean {
  if (typeof record.fiscal_year === 'number') {
    return record.fiscal_year === year
  }
  const dateKey = normalizeDateKey(record[dateField])
  return dateKey ? dateKey.startsWith(String(year)) : true
}

function buildDateRange(days = 30): string[] {
  const dates: string[] = []
  const now = new Date()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(now.getDate() - i)
    dates.push(d.toISOString().slice(0, 10))
  }
  return dates
}

function aggregateDaily(
  records: DatedRecord[],
  dateField: 'disbursement_date' | 'revenue_date',
  range: string[],
): { date: string; value: number }[] {
  const map = new Map<string, number>()
  for (const r of records) {
    if (r.status === 'cancelled') continue
    const key = normalizeDateKey(r[dateField])
    if (!key) continue
    map.set(key, (map.get(key) || 0) + toNumber(r.amount))
  }
  return range.map((date) => ({ date, value: map.get(date) || 0 }))
}

export function BudgetOverview() {
  const role = useUserRole() ?? 'viewer'
  const { config, updateWidget, resetToDefaults, isVisible, getWidgetConfig } = useWidgetConfig('budget', role)
  const [sheetOpen, setSheetOpen] = useState(false)

  const [year, setYear] = useState(() => new Date().getFullYear())
  const [appropriations, setAppropriations] = useState<ApiAppropriation[]>([])
  const [incomeAccounts, setIncomeAccounts] = useState<ApiIncomeAccount[]>([])
  const [disbursements, setDisbursements] = useState<ApiDisbursement[]>([])
  const [revenues, setRevenues] = useState<ApiRevenue[]>([])
  const [complianceWarnings, setComplianceWarnings] = useState<ComplianceWarningItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(async (targetYear: number, isCancelled?: () => boolean) => {
    setLoading(true)
    setLoadError(null)
    try {
      const [apprs, accts, disc, revs, fc] = await Promise.all([
        getAppropriations(targetYear),
        getIncomeAccounts(targetYear),
        getDisbursements(),
        getRevenues(),
        getFinanceConfig().catch(() => null),
      ])
      if (isCancelled?.()) return

      setAppropriations(apprs)
      setIncomeAccounts(accts)
      setDisbursements(disc)
      setRevenues(revs)
      setComplianceWarnings(fc?.complianceWarnings?.[String(targetYear)] ?? [])
    } catch (err) {
      if (isCancelled?.()) return
      setLoadError(err instanceof Error ? err.message : 'Failed to load budget overview data.')
    } finally {
      if (!isCancelled?.()) setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void load(year, () => cancelled)
    return () => {
      cancelled = true
    }
  }, [year, load])

  const yearRevenues = useMemo(
    () =>
      revenues.filter(
        (r) =>
          (r as DatedRecord).status !== 'cancelled' &&
          matchesFiscalYear(r as DatedRecord, year, 'revenue_date'),
      ),
    [revenues, year],
  )

  const yearDisbursements = useMemo(
    () =>
      disbursements.filter(
        (d) =>
          (d as DatedRecord).status !== 'cancelled' &&
          matchesFiscalYear(d as DatedRecord, year, 'disbursement_date'),
      ),
    [disbursements, year],
  )

  const psItems = appropriations.filter((a) => a.expense_class === 'PS')
  const mooeItems = appropriations.filter((a) => a.expense_class === 'MOOE')
  const coItems = appropriations.filter((a) => a.expense_class === 'CO')

  const psAppropriated = psItems.reduce((s, a) => s + toNumber(a.appropriated_amount), 0)
  const psDisbursed = psItems.reduce((s, a) => s + toNumber(a.disbursed_amount), 0)
  const mooeAppropriated = mooeItems.reduce((s, a) => s + toNumber(a.appropriated_amount), 0)
  const mooeDisbursed = mooeItems.reduce((s, a) => s + toNumber(a.disbursed_amount), 0)
  const coAppropriated = coItems.reduce((s, a) => s + toNumber(a.appropriated_amount), 0)
  const coDisbursed = coItems.reduce((s, a) => s + toNumber(a.disbursed_amount), 0)

  const totalAppropriated = psAppropriated + mooeAppropriated + coAppropriated
  const totalDisbursed = psDisbursed + mooeDisbursed + coDisbursed
  const balance = totalAppropriated - totalDisbursed
  const utilizationRate = totalAppropriated > 0 ? Math.round((totalDisbursed / totalAppropriated) * 100) : 0

  // Actual collections drive Total Income; income_accounts holds budgeted/target amounts.
  const totalRevenue = yearRevenues.reduce((s, r) => s + toNumber(r.amount), 0)
  const budgetedIncome = incomeAccounts.reduce((s, a) => s + toNumber(a.budgeted_amount), 0)

  const dateRange = useMemo(() => buildDateRange(30), [])
  const disbursementTrend = useMemo(
    () => aggregateDaily(yearDisbursements as DatedRecord[], 'disbursement_date', dateRange),
    [yearDisbursements, dateRange],
  )
  const revenueTrend = useMemo(
    () => aggregateDaily(yearRevenues as DatedRecord[], 'revenue_date', dateRange),
    [yearRevenues, dateRange],
  )
  const utilizationData = useMemo(
    () => dateRange.map((date) => ({ date, value: utilizationRate })),
    [dateRange, utilizationRate],
  )

  const statConfig = getWidgetConfig('stat-cards') as { metrics?: string[] } | undefined
  const selectedStats = statConfig?.metrics ?? ['income', 'appropriated', 'disbursed', 'balance', 'utilization']

  const expenseConfig = getWidgetConfig('expense-cards') as { detailMode?: string } | undefined
  const detailMode: 'detailed' | 'compact' = expenseConfig?.detailMode === 'compact' ? 'compact' : 'detailed'

  const disbursementChartType =
    (getWidgetConfig('disbursements-chart') as { chartType?: ChartType } | undefined)?.chartType ?? 'bar'
  const revenueChartType =
    (getWidgetConfig('revenue-chart') as { chartType?: ChartType } | undefined)?.chartType ?? 'bar'
  const utilizationChartType =
    (getWidgetConfig('utilization-chart') as { chartType?: ChartType } | undefined)?.chartType ?? 'line'

  const statMap: Record<string, { label: string; value: number; isPercent?: boolean }> = {
    income: { label: 'Total Income', value: totalRevenue },
    budgeted_income: { label: 'Budgeted Income', value: budgetedIncome },
    appropriated: { label: 'Total Appropriation', value: totalAppropriated },
    disbursed: { label: 'Disbursed', value: totalDisbursed },
    balance: { label: 'Appropriation Total Balance', value: balance },
    utilization: { label: 'Utilization Rate', value: utilizationRate, isPercent: true },
  }

  return (
    <div className="font-display">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Budget Overview
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <FiscalYearSelector value={year} onChange={setYear} />
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
            </svg>
            Customize
          </button>
        </div>
      </div>

      {loadError && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void load(year)}
            className="ml-3 rounded border border-destructive/30 px-2 py-1 font-medium hover:bg-destructive/10"
          >
            Retry
          </button>
        </div>
      )}

      <div className={cn('space-y-5', loading && 'opacity-70 transition-opacity')}>
        {isVisible('stat-cards') && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {selectedStats.map((key: string, idx: number) => {
              const s = statMap[key]
              if (!s) return null
              const isPrimary = idx === 0
              return (
                <div
                  key={key}
                  className={cn(
                    'rounded-lg border p-3 text-center',
                    isPrimary
                      ? 'border-primary bg-primary text-primary-foreground shadow-elevated'
                      : 'border-border bg-card text-card-foreground shadow-sm',
                  )}
                >
                  <p
                    className={cn(
                      'text-xs uppercase tracking-wider',
                      isPrimary ? 'text-primary-foreground/60' : 'text-muted-foreground',
                    )}
                  >
                    {s.label}
                  </p>
                  <p
                    className={cn(
                      'font-bold tabular-nums',
                      isPrimary ? 'text-2xl text-primary-foreground' : 'text-lg text-foreground',
                    )}
                  >
                    {s.isPercent ? `${s.value}%` : `₱${s.value.toLocaleString()}`}
                  </p>
                </div>
              )
            })}
          </div>
        )}

        {isVisible('compliance-warnings') && <ComplianceWarning warnings={complianceWarnings} />}

        {isVisible('expense-cards') && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <ExpenseClassCard
              title="PS (Personnel Services)"
              appropriated={psAppropriated}
              obligated={psDisbursed}
              disbursed={psDisbursed}
              itemCount={psItems.length}
              detailMode={detailMode}
              accentColor="#1E2A4A"
            />
            <ExpenseClassCard
              title="MOOE (Maintenance & Other Operating Expenses)"
              appropriated={mooeAppropriated}
              obligated={mooeDisbursed}
              disbursed={mooeDisbursed}
              itemCount={mooeItems.length}
              detailMode={detailMode}
              accentColor="#D4A854"
            />
            <ExpenseClassCard
              title="CO (Capital Outlay)"
              appropriated={coAppropriated}
              obligated={coDisbursed}
              disbursed={coDisbursed}
              itemCount={coItems.length}
              detailMode={detailMode}
              accentColor="#2D8B7A"
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {isVisible('disbursements-chart') && (
            <KpiChart
              title="Disbursements (30 days)"
              type={disbursementChartType}
              data={disbursementTrend}
              color="#D4A854"
              format="currency"
            />
          )}
          {isVisible('revenue-chart') && (
            <KpiChart
              title="Revenue (30 days)"
              type={revenueChartType}
              data={revenueTrend}
              color="#2D8B7A"
              format="currency"
            />
          )}
          {isVisible('utilization-chart') && (
            <KpiChart
              title="Utilization Rate (30 days)"
              type={utilizationChartType}
              data={utilizationData}
              color="#1E2A4A"
              format="number"
            />
          )}
        </div>
      </div>

      <WidgetSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        widgets={BUDGET_WIDGETS}
        config={config}
        onUpdateWidget={updateWidget}
        onReset={resetToDefaults}
      />
    </div>
  )
}