import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, FileText, Printer, Receipt, User } from 'lucide-react'
import {
  getDocuments,
  settleDocumentPayment,
  updateDocument,
  type ApiDocument,
} from '@/api/documents'
import { getIncomeAccounts, type ApiIncomeAccount } from '@/api/incomeAccounts'
import { getFundSources, type ApiFundSource } from '@/api/fundSources'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { DataTable, type Column } from '@/components/ui/data-table'
import { DetailPanel, DetailSection, FieldRow } from '@/components/ui/DetailPanel'
import { hasRole } from '@/auth/session'
import { cn, formatDate, formatDateTime } from '@/lib/utils'

const DOC_LABELS: Record<string, string> = {
  barangay_clearance: 'Barangay Clearance',
  business_permit: 'Business Permit',
  certificate_of_indigency: 'Certificate of Indigency',
  certificate_of_residency: 'Certificate of Residency',
  certificate_of_good_moral: 'Certificate of Good Moral',
  cedula: 'Cedula',
  other: 'Other',
}

export default function DocumentReleasePage() {
  const [docs, setDocs] = useState<ApiDocument[]>([])
  const [incomeAccounts, setIncomeAccounts] = useState<ApiIncomeAccount[]>([])
  const [fundSources, setFundSources] = useState<ApiFundSource[]>([])
  const [loading, setLoading] = useState(true)
  const [flyout, setFlyout] = useState<ApiDocument | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Payment + classification modal state
  const [target, setTarget] = useState<ApiDocument | null>(null)
  const [orNo, setOrNo] = useState('')
  const [amount, setAmount] = useState('')
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [incomeAccountId, setIncomeAccountId] = useState('')
  const [fundSourceId, setFundSourceId] = useState('')
  const [saving, setSaving] = useState(false)

  const canModify = hasRole('admin', 'staff')

  async function loadAll() {
    setLoading(true)
    setError(null)
    try {
      const [allDocs, accts, funds] = await Promise.all([
        getDocuments(),
        getIncomeAccounts(),
        getFundSources(),
      ])
      setDocs(allDocs.filter((d) => d.status === 'for_release' || d.status === 'processing' || d.status === 'released'))
      setIncomeAccounts(accts)
      setFundSources(funds)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load release queue.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
  }, [])

  const fundSourceMap = useMemo(
    () => new Map(fundSources.map((f) => [f.id, f])),
    [fundSources],
  )

  function openPaymentModal(doc: ApiDocument) {
    setTarget(doc)
    setOrNo(doc.or_no || '')
    setAmount(doc.payment_amount ? String(doc.payment_amount) : '')
    setPaymentDate(doc.payment_date ? doc.payment_date.slice(0, 10) : new Date().toISOString().slice(0, 10))
    setIncomeAccountId('')
    setFundSourceId(fundSources.find((f) => f.is_active)?.id ?? '')
    setError(null)
  }

  async function handleConfirmPayment(e: React.FormEvent) {
    e.preventDefault()
    if (!target) return

    const parsedAmount = Number(amount)
    if (!orNo.trim()) {
      setError('O.R. No. is required.')
      return
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Amount must be greater than zero.')
      return
    }
    if (!incomeAccountId) {
      setError('Please select an Income Account so this collection is posted to revenue.')
      return
    }
    if (!fundSourceId) {
      setError('Please select a Fund Source.')
      return
    }

    setSaving(true)
    setError(null)
    try {
      const updated = await settleDocumentPayment(target.id, {
        or_no: orNo.trim(),
        amount: parsedAmount,
        payment_date: paymentDate,
        income_account: incomeAccountId,
        fund_source: fundSourceId,
      })
      setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
      if (flyout?.id === updated.id) setFlyout(updated)
      setNotice(`Recorded OR #${updated.or_no} for #${updated.queue_number} and posted to Revenues.`)
      setTarget(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.')
    } finally {
      setSaving(false)
    }
  }

  async function handleRelease(doc: ApiDocument) {
    if (doc.payment_status !== 'paid' && doc.payment_status !== 'waived') {
      setError('Record payment (O.R. No.) before releasing this document.')
      return
    }
    setError(null)
    try {
      const updated = await updateDocument(doc.id, {
        status: 'released',
        released_at: new Date().toISOString(),
      })
      setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
      setFlyout(null)
      setNotice(`Released #${updated.queue_number} to ${updated.resident_name}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to release document.')
    }
  }

  const columns: Column<ApiDocument>[] = [
    {
      key: 'queue_number',
      label: 'Queue #',
      sortable: true,
      filterType: 'text',
      render: (d) => `#${d.queue_number}`,
    },
    {
      key: 'resident_name',
      label: 'Resident',
      sortable: true,
      filterType: 'text',
      render: (d) => (
        <div className="flex items-center gap-1.5">
          <User className="size-3.5 text-muted-foreground" />
          <span className="text-xs font-medium">{d.resident_name}</span>
        </div>
      ),
    },
    {
      key: 'document_type',
      label: 'Document',
      sortable: true,
      render: (d) => DOC_LABELS[d.document_type] ?? d.document_type.replace(/_/g, ' '),
    },
    {
      key: 'payment_status',
      label: 'Payment',
      render: (d) => (
        <span
          className={cn(
            'inline-flex rounded-sm px-1.5 py-0.5 text-[10px] font-semibold',
            d.payment_status === 'paid'
              ? 'bg-emerald-100 text-emerald-800'
              : d.payment_status === 'waived'
                ? 'bg-muted text-muted-foreground'
                : 'bg-amber-100 text-amber-800',
          )}
        >
          {d.payment_status === 'paid'
            ? `Paid (${d.or_no || 'OR'})`
            : d.payment_status === 'waived'
              ? 'Waived'
              : 'Unpaid'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (d) => <span className="text-xs capitalize">{d.status.replace(/_/g, ' ')}</span>,
    },
  ]

  return (
    <div className="space-y-3">
      {notice && (
        <div className="flex items-center justify-between rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <span>{notice}</span>
          <button type="button" className="underline" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}
      {error && !target && (
        <div className="flex items-center justify-between rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span>{error}</span>
          <button type="button" className="underline" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <DataTable
        title="DOCUMENT RELEASE"
        columns={columns}
        data={docs}
        loading={loading}
        onRowClick={(d) => setFlyout(d)}
        rowKey={(d) => d.id}
        toolbar
      />

      <DetailPanel
        open={flyout !== null}
        onClose={() => setFlyout(null)}
        title={flyout ? `#${flyout.queue_number} — ${flyout.resident_name}` : ''}
      >
        {flyout && (
          <>
            <DetailSection icon={<FileText className="size-3.5" />} title="Request">
              <FieldRow label="Document" value={DOC_LABELS[flyout.document_type] ?? flyout.document_type} />
              <FieldRow label="Purpose" value={flyout.purpose || '—'} />
              <FieldRow label="Requested" value={formatDateTime(flyout.requested_at)} />
            </DetailSection>

            <DetailSection icon={<Receipt className="size-3.5" />} title="Payment & Revenue">
              <FieldRow label="Status" value={flyout.payment_status.toUpperCase()} />
              <FieldRow label="Amount" value={`₱${Number(flyout.payment_amount || 0).toFixed(2)}`} />
              <FieldRow label="O.R. No." value={flyout.or_no || '—'} />
              <FieldRow label="Date" value={flyout.payment_date ? formatDate(flyout.payment_date) : '—'} />
            </DetailSection>

            {canModify && flyout.status !== 'released' && (
              <div className="mt-4 flex flex-wrap gap-2">
                {flyout.payment_status !== 'paid' && (
                  <Button size="sm" className="gap-1.5" onClick={() => openPaymentModal(flyout)}>
                    <Receipt className="size-3.5" />
                    Record Payment & Post Revenue
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  disabled={flyout.payment_status !== 'paid' && flyout.payment_status !== 'waived'}
                  onClick={() => void handleRelease(flyout)}
                >
                  <CheckCircle2 className="size-3.5" />
                  Release Document
                </Button>
                <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => window.print()}>
                  <Printer className="size-3.5" />
                  Print
                </Button>
              </div>
            )}
          </>
        )}
      </DetailPanel>

      {target && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
            <h2 className="text-sm font-semibold text-foreground">
              Record Payment & Post Revenue — #{target.queue_number}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {target.resident_name} • {DOC_LABELS[target.document_type] ?? target.document_type}
            </p>

            <form onSubmit={handleConfirmPayment} className="mt-4 space-y-3.5">
              {error && (
                <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor="rel-income-account">Income Account *</Label>
                <Select
                  id="rel-income-account"
                  value={incomeAccountId}
                  onChange={(e) => setIncomeAccountId(e.target.value)}
                >
                  <option value="">Select income account</option>
                  {incomeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.coa_code} — {a.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="rel-fund-source">Fund Source *</Label>
                <Select
                  id="rel-fund-source"
                  value={fundSourceId}
                  onChange={(e) => setFundSourceId(e.target.value)}
                >
                  <option value="">Select fund source</option>
                  {fundSources
                    .filter((f) => f.is_active)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.code})
                      </option>
                    ))}
                </Select>
                {fundSourceId && (
                  <p className="text-[11px] text-muted-foreground">
                    Selected: {fundSourceMap.get(fundSourceId)?.name ?? fundSourceId}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="rel-or-no">O.R. No. *</Label>
                  <Input
                    id="rel-or-no"
                    value={orNo}
                    onChange={(e) => setOrNo(e.target.value)}
                    placeholder="e.g. 2026-00142"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rel-amount">Amount (₱) *</Label>
                  <Input
                    id="rel-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="rel-date">Payment Date</Label>
                <Input
                  id="rel-date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setTarget(null)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Posting...' : 'Confirm & Post Revenue'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}