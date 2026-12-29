import { useBodyScrollLock } from '@/lib/useBodyScrollLock'
import { useState, useEffect } from 'react'
import { Plus, DollarSign, Calendar, Tag, FileText, Hash, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { DataTable, type Column } from '@/components/ui/data-table'
import { DetailPanel, DetailSection, FieldRow } from '@/components/ui/DetailPanel'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import {
  getIncomeAccounts,
  createIncomeAccount,
  updateIncomeAccount,
  deleteIncomeAccount,
  type ApiIncomeAccount,
  type IncomeAccountData,
} from '@/api/incomeAccounts'
import { ExportDialog } from '@/components/finance/ExportDialog'
import { getCurrentUser } from '@/auth/session'

const CATEGORIES = [
  { value: 'nta_receipt', label: 'NTA Receipt' },
  { value: 'tax_receipt', label: 'Tax Receipt' },
  { value: 'other_receipt', label: 'Other Receipt' },
  { value: 'document_fee', label: 'Document Fee' },
  { value: 'donation', label: 'Donation' },
  { value: 'grant', label: 'Grant' },
  { value: 'other', label: 'Other' },
]

const CATEGORY_LABELS: Record<string, string> = {
  nta_receipt: 'NTA Receipt',
  tax_receipt: 'Tax Receipt',
  other_receipt: 'Other Receipt',
  document_fee: 'Document Fee',
  donation: 'Donation',
  grant: 'Grant',
  other: 'Other',
}

function getCategoryLabel(category: string | undefined, fallback = '—'): string {
  if (!category) return fallback
  return CATEGORY_LABELS[category] || category
}

export function IncomeAccounts() {
  const currentYear = new Date().getFullYear()
  const [accounts, setAccounts] = useState<ApiIncomeAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [flyout, setFlyout] = useState<ApiIncomeAccount | null>(null)
  const [showForm, setShowForm] = useState(false)
  useBodyScrollLock(showForm)
  const [editId, setEditId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [showExport, setShowExport] = useState(false)

  const emptyForm = (): IncomeAccountData => ({
    fiscal_year: currentYear,
    coa_code: '',
    name: '',
    category: 'document_fee',
    budgeted_amount: 0,
    is_active: true,
    notes: '',
  })

  const [form, setForm] = useState<IncomeAccountData>(emptyForm())

  async function load() {
    setLoading(true)
    try {
      setAccounts(await getIncomeAccounts())
    } catch (_) {}
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  function openCreatePanel() {
    setEditId(null)
    setForm(emptyForm())
    setShowForm(true)
  }

  function openEditPanel(a: ApiIncomeAccount) {
    setEditId(a.id)
    setForm({
      fiscal_year: a.fiscal_year,
      coa_code: a.coa_code,
      name: a.name,
      category: a.category,
      budgeted_amount: a.budgeted_amount,
      is_active: a.is_active ?? true,
      notes: a.notes || '',
    })
    setShowForm(true)
  }

  async function handleSave() {
    try {
      if (editId) {
        await updateIncomeAccount(editId, form)
      } else {
        await createIncomeAccount(form)
      }
      setShowForm(false)
      setEditId(null)
      setForm(emptyForm())
      load()
    } catch (_) {}
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteIncomeAccount(deleteId)
      setDeleteId(null)
      setFlyout(null)
      load()
    } catch (_) {}
  }

  const columns: Column<ApiIncomeAccount>[] = [
    { key: 'fiscal_year', label: 'Year', sortable: true, filterType: 'text', hideBelow: 'sm' },
    {
      key: 'coa_code',
      label: 'COA Code',
      sortable: true,
      filterType: 'text',
      render: (a) => <span className="font-mono text-xs">{a.coa_code || '—'}</span>,
    },
    { key: 'name', label: 'Account Name', sortable: true, filterType: 'text' },
    {
      key: 'category',
      label: 'Category',
      sortable: true,
      filterType: 'select',
      filterOptions: CATEGORIES.map((c) => ({ label: c.label, value: c.value })),
      render: (a) => (
        <span className="text-xs bg-primary/10 px-2 py-0.5 rounded">
          {getCategoryLabel(a.category)}
        </span>
      ),
    },
    {
      key: 'budgeted_amount',
      label: 'Budgeted Amount',
      className: 'text-right',
      filterType: 'text',
      render: (a) => `₱${Number(a.budgeted_amount || 0).toLocaleString()}`,
    },
    {
      key: 'status',
      label: 'Status',
      filterType: 'select',
      filterOptions: [
        { label: 'Active', value: 'active' },
        { label: 'Inactive', value: 'inactive' },
      ],
      render: (a) => (
        <span
          className={`inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-semibold ${
            a.is_active !== false
              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'
              : 'bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-300'
          }`}
        >
          {a.is_active !== false ? 'active' : 'inactive'}
        </span>
      ),
    },
  ]

  const toolbarActions =
    getCurrentUser()?.role === 'admin' ? (
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" className="h-6 text-xs gap-0.5" onClick={() => setShowExport(true)}>
          <Download className="size-3" /> Export
        </Button>
      </div>
    ) : null

  return (
    <>
      <div className="-ml-4 -mr-4 sm:-ml-6 sm:-mr-6 lg:-ml-8 lg:-mr-8 -mt-4 sm:-mt-6 lg:-mt-8 -mb-4 sm:-mb-6 lg:-mb-8 h-[calc(100vh-56px)] h-[calc(100dvh-60px)] md:h-[calc(100dvh-52px)] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 border-b border-border/70 bg-card shrink-0">
          <h1 className="text-xs font-semibold tracking-wide uppercase text-muted-foreground">Income Accounts</h1>
          <Button size="sm" className="h-7 text-xs gap-1" onClick={openCreatePanel}>
            <Plus className="size-3.5" />
            Add Income Account
          </Button>
        </div>
        <DataTable
          title="INCOME ACCOUNTS"
          toolbarActions={toolbarActions}
          columns={columns}
          data={accounts}
          loading={loading}
          onRowClick={(a) => setFlyout(a)}
          emptyState={
            <div className="flex flex-col items-center justify-center gap-3 py-8">
              <p className="text-sm text-muted-foreground">No income accounts found</p>
              <Button size="sm" variant="outline" className="gap-1" onClick={openCreatePanel}>
                <Plus className="size-3.5" />
                Add first income account
              </Button>
            </div>
          }
          rowKey={(a) => a.id}
          toolbar
          exportable
        />
      </div>

      <DetailPanel
        open={!!flyout}
        onClose={() => setFlyout(null)}
        title={flyout?.name || 'Income Account Details'}
        onEdit={
          flyout
            ? () => {
                openEditPanel(flyout)
                setFlyout(null)
              }
            : undefined
        }
        onDelete={
          flyout
            ? () => {
                setDeleteId(flyout.id)
                setFlyout(null)
              }
            : undefined
        }
      >
        {flyout && (
          <>
            <DetailSection icon={<DollarSign className="size-3.5" />} title="Budget Info">
              <FieldRow label="Budgeted Amount">
                <span className="font-semibold text-foreground">
                  ₱{Number(flyout.budgeted_amount || 0).toLocaleString()}
                </span>
              </FieldRow>
              <FieldRow label="Fiscal Year" value={String(flyout.fiscal_year || '—')} />
              <FieldRow label="Status">
                <span
                  className={`text-xs px-2 py-0.5 rounded ${
                    flyout.is_active !== false ? 'bg-green-100 text-green-700' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {flyout.is_active !== false ? 'Active' : 'Inactive'}
                </span>
              </FieldRow>
            </DetailSection>
            <DetailSection icon={<Hash className="size-3.5" />} title="Account Details">
              <FieldRow label="COA Code">
                <span className="font-mono text-xs text-foreground">{flyout.coa_code || '—'}</span>
              </FieldRow>
              <FieldRow label="Account Name" value={flyout.name || '—'} />
            </DetailSection>
            <DetailSection icon={<Tag className="size-3.5" />} title="Classification">
              <FieldRow label="Category">
                <span className="text-xs bg-primary/10 px-2 py-0.5 rounded">
                  {getCategoryLabel(flyout.category)}
                </span>
              </FieldRow>
            </DetailSection>
            {flyout.notes && (
              <DetailSection icon={<FileText className="size-3.5" />} title="Notes">
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{flyout.notes}</p>
              </DetailSection>
            )}
            <DetailSection icon={<Calendar className="size-3.5" />} title="Metadata">
              <FieldRow label="Created" value={new Date(flyout.created).toLocaleString()} />
              <FieldRow label="Updated" value={new Date(flyout.updated).toLocaleString()} />
            </DetailSection>
          </>
        )}
      </DetailPanel>

      {showForm && (
        <div className="fixed inset-0 z-40 flex max-md:flex-col max-md:justify-end md:justify-end">
          <div
            className="fixed inset-0 bg-black/40 motion-fade-in"
            onClick={() => {
              setShowForm(false)
              setEditId(null)
            }}
          />
          <div className="relative w-full bg-card shadow-xl motion-slide-up motion-fade-in overflow-y-auto md:w-1/2 md:border-l md:border-border max-md:max-h-[85vh] max-md:rounded-t-2xl font-display">
            <div className="p-6">
              <h2 className="font-display text-sm font-semibold mb-4">
                {editId ? 'Edit' : 'Add'} Income Account
              </h2>
              <div className="space-y-4">
                <div>
                  <Label>Fiscal Year</Label>
                  <Input
                    type="number"
                    value={form.fiscal_year || currentYear}
                    onChange={(e) => setForm({ ...form, fiscal_year: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>COA Code</Label>
                  <Input
                    value={form.coa_code || ''}
                    onChange={(e) => setForm({ ...form, coa_code: e.target.value })}
                    placeholder="e.g. 4-01-01-010"
                  />
                </div>
                <div>
                  <Label>Account Name</Label>
                  <Input
                    value={form.name || ''}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Clearance Fees"
                  />
                </div>
                <div>
                  <Label>Category</Label>
                  <Select
                    value={form.category || 'document_fee'}
                    onValueChange={(v: any) => setForm({ ...form, category: v })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Budgeted Amount</Label>
                  <Input
                    type="number"
                    value={form.budgeted_amount || 0}
                    onChange={(e) => setForm({ ...form, budgeted_amount: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>Notes</Label>
                  <Input
                    value={form.notes || ''}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="income_account_active"
                    checked={form.is_active ?? true}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="rounded"
                  />
                  <Label htmlFor="income_account_active">Active</Label>
                </div>
              </div>
              <div className="flex gap-2 mt-6">
                <Button onClick={handleSave}>{editId ? 'Update' : 'Create'}</Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowForm(false)
                    setEditId(null)
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteId}
        title="Delete Income Account"
        message="Are you sure? This cannot be undone."
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteId(null)}
        onConfirm={handleDelete}
      />

      <ExportDialog
        open={showExport}
        onClose={() => setShowExport(false)}
        title="Income Accounts"
        columns={[
          { header: 'Year', key: 'fiscal_year' },
          { header: 'COA Code', key: 'coa_code' },
          { header: 'Account Name', key: 'name' },
          { header: 'Category', key: 'category' },
          { header: 'Budgeted Amount', key: 'budgeted_amount', format: 'currency' as const },
          { header: 'Status', key: 'status' },
        ]}
        fetchData={async () => {
          const data = await getIncomeAccounts()
          return data.map((a) => ({
            fiscal_year: a.fiscal_year,
            coa_code: a.coa_code,
            name: a.name,
            category: getCategoryLabel(a.category, ''),
            budgeted_amount: a.budgeted_amount,
            status: a.is_active !== false ? 'active' : 'inactive',
          }))
        }}
        filename="income-accounts"
      />
    </>
  )
}