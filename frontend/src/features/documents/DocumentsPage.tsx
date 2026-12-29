import { useBodyScrollLock } from '@/lib/useBodyScrollLock'
import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router'
import {
  Plus,
  ChevronDown,
  FileText,
  Clock,
  User,
  CheckCircle2,
  RotateCcw,
  Ban,
  DollarSign,
  Printer,
  Receipt,
  RefreshCw,
} from 'lucide-react'
import {
  getDocuments,
  getDocument,
  createDocument,
  settleDocumentPayment,
  updateDocument,
  deleteDocument,
  getDailyQueueNumber,
  getDocumentFee,
  type ApiDocument,
} from '@/api/documents'
import { createRevenue } from '@/api/revenues'
import { getIncomeAccounts, type ApiIncomeAccount } from '@/api/incomeAccounts'
import { getFundSources, type ApiFundSource } from '@/api/fundSources'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { ResidentNameCombobox } from '@/components/ui/ResidentNameCombobox'
import { hasRole } from '@/auth/session'
import { cn, formatDate, formatDateTime } from '@/lib/utils'
import { DetailPanel, DetailSection, FieldRow } from '@/components/ui/DetailPanel'
import { DataTable, type Column } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { documentStatusColors } from '@/lib/statusStyles'

const documentTypeOptions = [
  { value: 'barangay_clearance', label: 'Barangay Clearance' },
  { value: 'business_permit', label: 'Business Permit' },
  { value: 'certificate_of_indigency', label: 'Certificate of Indigency' },
  { value: 'certificate_of_residency', label: 'Certificate of Residency' },
  { value: 'certificate_of_good_moral', label: 'Certificate of Good Moral' },
  { value: 'cedula', label: 'Cedula' },
  { value: 'other', label: 'Other' },
]

const documentTypeLabels: Record<string, string> = Object.fromEntries(
  documentTypeOptions.map((o) => [o.value, o.label]),
)

// Document types that are free by default and eligible for "waived" payment status.
const FREE_DOCUMENT_TYPES = new Set(['certificate_of_indigency', 'cedula'])

const statusColors: Record<string, string> = {
  pending: 'bg-amber-200 text-amber-900 border border-amber-400 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-800/30',
  processing: 'bg-blue-200 text-blue-900 border border-blue-400 dark:bg-blue-900/50 dark:text-blue-300 dark:border-blue-800/30',
  for_release: 'bg-emerald-200 text-emerald-900 border border-emerald-400 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800/30',
  released: 'bg-muted text-muted-foreground',
  cancelled: 'bg-red-200 text-red-900 border border-red-400 dark:bg-red-900/50 dark:text-red-300 dark:border-red-800/30',
}

const statusLabels: Record<string, string> = {
  pending: 'Pending',
  processing: 'Processing',
  for_release: 'For Release',
  released: 'Released',
  cancelled: 'Cancelled',
}

function emptyForm() {
  return {
    queue_number: '',
    resident_id: '',
    resident_name: '',
    document_type: '',
    other_document_type: '',
    purpose: '',
    notes: '',
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function canGenerateDocument(doc: ApiDocument): boolean {
  return doc.payment_status === 'paid' || doc.payment_status === 'waived'
}

function printDocument(doc: ApiDocument) {
  if (!canGenerateDocument(doc)) return

  const docLabel =
    doc.document_type === 'other' && doc.other_document_type
      ? doc.other_document_type
      : documentTypeLabels[doc.document_type] ?? doc.document_type.replace(/_/g, ' ')

  const win = window.open('', '_blank', 'width=820,height=1060')
  if (!win) return

  const resident = escapeHtml(doc.resident_name || 'Resident')
  const purpose = escapeHtml(doc.purpose || 'General Purpose')
  const title = escapeHtml(docLabel.toUpperCase())
  const queueNo = escapeHtml(doc.queue_number || '')
  const payment = escapeHtml((doc.payment_status || 'unpaid').toUpperCase())
  const orLine = doc.or_no ? ` • OR #${escapeHtml(doc.or_no)}` : ''
  const issuedDate = new Date().toLocaleDateString('en-PH', { dateStyle: 'long' })

  win.document.write(`<!doctype html>
<html>
  <head>
    <title>${title} - #${queueNo}</title>
    <style>
      body { font-family: Georgia, serif; margin: 48px; color: #111; line-height: 1.65; }
      .header { text-align: center; border-bottom: 2px solid #111; padding-bottom: 12px; margin-bottom: 28px; }
      .title { font-size: 22px; font-weight: 700; letter-spacing: 2px; margin: 24px 0; text-align: center; }
      .meta { display: flex; justify-content: space-between; font-size: 12px; color: #444; margin-bottom: 20px; }
      .sig { margin-top: 64px; display: flex; justify-content: flex-end; }
      .sig-box { width: 260px; text-align: center; border-top: 1px solid #111; padding-top: 6px; }
    </style>
  </head>
  <body>
    <div class="header">
      <div>Republic of the Philippines</div>
      <div>Province of Dinagat Islands • Municipality of Basilisa</div>
      <strong>BARANGAY EDERA</strong>
    </div>
    <div class="meta">
      <span>Queue #: <strong>#${queueNo}</strong></span>
      <span>Payment: <strong>${payment}</strong>${orLine}</span>
    </div>
    <div class="title">${title}</div>
    <p>This is to certify that <strong>${resident}</strong> is a bonafide resident of Barangay Edera, Basilisa, Dinagat Islands, and has requested this document for:</p>
    <p><strong>Purpose:</strong> ${purpose}</p>
    <p>Issued this ${issuedDate}.</p>
    <div class="sig">
      <div class="sig-box">
        <strong>Punong Barangay</strong><br />
        Barangay Edera
      </div>
    </div>
  </body>
</html>`)
  win.document.close()
  win.focus()
  win.print()
}

export default function DocumentsPage() {
  const [docs, setDocs] = useState<ApiDocument[]>([])
  const [incomeAccounts, setIncomeAccounts] = useState<ApiIncomeAccount[]>([])
  const [fundSources, setFundSources] = useState<ApiFundSource[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState(emptyForm())
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [cancellingDoc, setCancellingDoc] = useState<ApiDocument | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  useBodyScrollLock(panelOpen)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [flyoutDoc, setFlyoutDoc] = useState<ApiDocument | null>(null)

  const [paymentTarget, setPaymentTarget] = useState<ApiDocument | null>(null)
  const [orNo, setOrNo] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [incomeAccountId, setIncomeAccountId] = useState('')
  const [fundSourceId, setFundSourceId] = useState('')
  const [settling, setSettling] = useState(false)

  async function loadDocuments(isRefresh = false) {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    try {
      const list = await getDocuments()
      setDocs(list)
      setFlyoutDoc((prev) => (prev ? list.find((d) => d.id === prev.id) ?? prev : null))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    Promise.all([
      getDocuments(),
      getIncomeAccounts().catch(() => [] as ApiIncomeAccount[]),
      getFundSources().catch(() => [] as ApiFundSource[]),
    ])
      .then(([d, accts, funds]) => {
        setDocs(d)
        setIncomeAccounts(accts)
        setFundSources(funds)
        const activeFund = funds.find((f) => f.is_active) ?? funds[0]
        if (activeFund) setFundSourceId(activeFund.id)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load data'))
      .finally(() => setLoading(false))
  }, [])

  const [searchParams] = useSearchParams()
  const selectedId = searchParams.get('selected')

  useEffect(() => {
    if (selectedId && docs.length > 0) {
      const record = docs.find((d) => d.id === selectedId)
      if (record) {
        setFlyoutDoc(record)
      }
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [selectedId, docs])

  function updateField(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.document_type || !form.purpose.trim()) return
    if (!form.resident_id && !form.resident_name.trim()) return

    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      if (editingId) {
        const updated = await updateDocument(editingId, form)
        setDocs((prev) => prev.map((d) => (d.id === editingId ? updated : d)))
      } else {
        const qn = await getDailyQueueNumber()
        const fee = await getDocumentFee(form.document_type)
        const isFreeDoc = FREE_DOCUMENT_TYPES.has(form.document_type) && fee <= 0
        const initialPaymentStatus = isFreeDoc ? 'waived' : 'unpaid'

        const created = await createDocument({
          ...form,
          queue_number: qn,
          status: 'pending',
          payment_status: initialPaymentStatus,
          payment_amount: fee > 0 ? fee : 0,
        })

        if (fee > 0) {
          await createRevenue({
            revenue_date: new Date().toISOString().slice(0, 10),
            category: form.document_type === 'cedula' ? 'tax_receipt' : 'document_fee',
            source: `${created.resident_name || 'Resident'} — #${created.queue_number}`,
            amount: fee,
            or_no: '',
            remarks: `PENDING payment for ${created.document_type} (Queue #${created.queue_number})`,
            document_request: created.id,
          } as never)
          setNotice(
            `Request #${created.queue_number} created with a pending fee of ₱${fee.toLocaleString()}.`,
          )
        }

        setDocs((prev) => [created, ...prev])
      }
      closePanel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save document request')
    } finally {
      setSubmitting(false)
    }
  }

  function openCreatePanel() {
    setError(null)
    setEditingId(null)
    setForm(emptyForm())
    setPanelOpen(true)
  }

  function openEditPanel(record: ApiDocument) {
    setEditingId(record.id)
    setForm({
      queue_number: record.queue_number,
      resident_id: record.resident_id,
      resident_name: record.resident_name,
      document_type: record.document_type,
      other_document_type: record.other_document_type,
      purpose: record.purpose,
      notes: record.notes,
    })
    setPanelOpen(true)
    setError(null)
  }

  function openPaymentModal(doc: ApiDocument) {
    setPaymentTarget(doc)
    setOrNo(doc.or_no || '')
    setPaymentAmount(doc.payment_amount ? String(doc.payment_amount) : '')
    setIncomeAccountId((prev) => prev || incomeAccounts[0]?.id || '')
    const activeFund = fundSources.find((f) => f.is_active) ?? fundSources[0]
    setFundSourceId((prev) => prev || activeFund?.id || '')
    setError(null)
  }

  async function handleSettlePayment(e: React.FormEvent) {
    e.preventDefault()
    if (!paymentTarget) return
    const trimmedOr = orNo.trim()
    const amount = Number(paymentAmount)
    if (!trimmedOr) {
      setError('O.R. number is required to record payment.')
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Payment amount must be greater than zero.')
      return
    }
    if (!incomeAccountId) {
      setError('Please select an Income Account.')
      return
    }
    if (!fundSourceId) {
      setError('Please select a Fund Source.')
      return
    }

    setSettling(true)
    setError(null)
    try {
      const nextStatus =
        paymentTarget.status === 'pending' ? 'processing' : paymentTarget.status

      await settleDocumentPayment(paymentTarget.id, {
        or_no: trimmedOr,
        amount,
        income_account: incomeAccountId,
        fund_source: fundSourceId,
      })

      const updatedDoc = await updateDocument(paymentTarget.id, {
        status: nextStatus,
        payment_status: 'paid',
        payment_amount: amount,
        or_no: trimmedOr,
      })
      const refreshed = await getDocument(paymentTarget.id).catch(() => updatedDoc)

      setDocs((prev) => prev.map((d) => (d.id === refreshed.id ? refreshed : d)))
      if (flyoutDoc?.id === refreshed.id) setFlyoutDoc(refreshed)
      setNotice(
        `Payment recorded for #${refreshed.queue_number} (OR #${refreshed.or_no || trimmedOr}) — status: ${statusLabels[refreshed.status] ?? refreshed.status}.`,
      )
      setPaymentTarget(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment')
    } finally {
      setSettling(false)
    }
  }

  async function handleStatusChange(id: string, newStatus: string) {
    setError(null)
    try {
      const payload: Partial<Record<string, unknown>> = { status: newStatus }
      if (newStatus === 'released') {
        payload.released_at = new Date().toISOString()
      }
      const updated = await updateDocument(id, payload)
      setDocs((prev) => prev.map((d) => (d.id === id ? updated : d)))
      if (flyoutDoc?.id === id) setFlyoutDoc(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status')
    }
  }

  async function confirmCancelRequest() {
    if (!cancellingDoc) return
    const target = cancellingDoc
    setCancellingDoc(null)
    await handleStatusChange(target.id, 'cancelled')
    closeFlyout()
  }

  function handleDelete(id: string) {
    setDeletingId(id)
  }

  async function confirmDelete() {
    if (!deletingId) return
    try {
      await deleteDocument(deletingId)
      setDocs((prev) => prev.filter((d) => d.id !== deletingId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document request')
    } finally {
      setDeletingId(null)
    }
  }

  function closePanel() {
    setPanelOpen(false)
    setEditingId(null)
    setForm(emptyForm())
    setError(null)
  }

  const canModify = hasRole('admin', 'staff')

  const toolbarActions = (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        className="h-6 gap-1 rounded-md text-xs text-muted-foreground hover:text-foreground"
        onClick={() => void loadDocuments(true)}
        disabled={refreshing}
      >
        <RefreshCw className={cn('size-3', refreshing && 'animate-spin')} />
        Refresh
      </Button>
      {canModify && (
        <Button
          variant="ghost"
          size="sm"
          className="h-6 gap-0.5 rounded-md text-xs text-blue-400 hover:text-blue-300"
          onClick={openCreatePanel}
        >
          <Plus className="size-3" />
          New Request
        </Button>
      )}
    </div>
  )

  function closeFlyout() {
    setFlyoutDoc(null)
  }

  const documentsColumns: Column<ApiDocument>[] = [
    {
      key: 'control_number',
      label: 'Queue #',
      sortable: true,
      filterType: 'text',
      filterValue: (d) => `#${d.queue_number}`,
      render: (d) => `#${d.queue_number}`,
    },
    {
      key: 'resident_name',
      label: 'Resident',
      sortable: true,
      filterType: 'text',
      render: (d) => (
        <div className="flex items-center gap-1.5">
          <div className="flex size-6 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <User className="size-3" />
          </div>
          <span className="text-xs font-medium">{d.resident_name}</span>
        </div>
      ),
    },
    {
      key: 'document_type',
      label: 'Type',
      sortable: true,
      filterType: 'select',
      filterOptions: documentTypeOptions.map((o) => ({ label: o.label, value: o.value })),
      render: (d) =>
        d.document_type === 'other' && d.other_document_type
          ? d.other_document_type
          : documentTypeLabels[d.document_type] ?? d.document_type.replace(/_/g, ' '),
    },
    {
      key: 'purpose',
      label: 'Purpose',
      filterType: 'text',
      render: (d) => d.purpose || '—',
    },
    {
      key: 'status',
      label: 'Status',
      render: (d) => (
        <span
          className={`inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-semibold ${documentStatusColors[d.status] ?? ''}`}
        >
          {d.status.replace(/_/g, ' ')}
        </span>
      ),
      filterType: 'select',
      filterOptions: [
        { label: 'Pending', value: 'pending' },
        { label: 'Processing', value: 'processing' },
        { label: 'For Release', value: 'for_release' },
        { label: 'Released', value: 'released' },
        { label: 'Cancelled', value: 'cancelled' },
      ],
    },
    {
      key: 'payment_status',
      label: 'Payment',
      filterType: 'select',
      filterOptions: [
        { label: 'Paid', value: 'paid' },
        { label: 'Unpaid', value: 'unpaid' },
        { label: 'Waived', value: 'waived' },
      ],
      render: (d) => {
        const normalized =
          d.payment_status === 'paid'
            ? 'paid'
            : d.payment_status === 'waived' && FREE_DOCUMENT_TYPES.has(d.document_type)
              ? 'waived'
              : 'unpaid'
        return (
          <span
            className={cn(
              'inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-semibold',
              normalized === 'paid' && 'bg-emerald-100 text-emerald-800',
              normalized === 'unpaid' && 'bg-amber-100 text-amber-800',
              normalized === 'waived' && 'bg-muted text-muted-foreground',
            )}
          >
            {normalized === 'paid' ? 'Paid' : normalized === 'waived' ? 'Waived' : 'Unpaid'}
          </span>
        )
      },
    },
    {
      key: 'created',
      label: 'Requested',
      filterType: 'date',
      render: (d) => (d.created ? new Date(d.created).toLocaleDateString() : ''),
      hideBelow: 'md',
    },
  ]

  return (
    <>
      <div className="-mb-4 -ml-4 -mr-4 -mt-4 flex h-[calc(100vh-56px)] h-[calc(100dvh-60px)] flex-col overflow-hidden sm:-mb-6 sm:-ml-6 sm:-mr-6 sm:-mt-6 md:h-[calc(100dvh-52px)] lg:-mb-8 lg:-ml-8 lg:-mr-8 lg:-mt-8">
        {notice && (
          <div className="z-10 flex shrink-0 items-center justify-between border-b border-emerald-500/30 bg-emerald-950/90 px-4 py-2 text-xs text-emerald-200">
            <span>{notice}</span>
            <button type="button" className="ml-3 underline" onClick={() => setNotice(null)}>
              Dismiss
            </button>
          </div>
        )}

        <DataTable
          title="DOCUMENT QUEUE"
          toolbarActions={toolbarActions}
          columns={documentsColumns}
          data={docs}
          loading={loading}
          onRowClick={(d) => setFlyoutDoc(d)}
          rowClassName={(d) =>
            d.status === 'released' || d.status === 'cancelled' ? 'opacity-40' : undefined
          }
          emptyState={
            <EmptyState
              title="No document requests yet."
              action={
                canModify && docs.length === 0
                  ? { label: 'Create first request', onClick: openCreatePanel }
                  : undefined
              }
            />
          }
          toolbar
          exportable
          rowKey={(d) => d.id}
        />
      </div>

      {panelOpen && (
        <div className="fixed inset-0 z-40 flex max-md:flex-col max-md:justify-end md:justify-end">
          <div
            className="fixed inset-0 bg-black/40 motion-fade-in"
            onClick={closePanel}
            aria-hidden="true"
          />
          <div className="relative w-full overflow-y-auto bg-card font-display shadow-xl motion-fade-in motion-slide-up max-md:max-h-[85vh] max-md:rounded-t-2xl md:w-1/2 md:border-l md:border-border">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <h2 className="font-display text-sm font-semibold text-foreground">
                {editingId ? 'Edit Request' : 'New Document Request'}
              </h2>
              <button
                type="button"
                onClick={closePanel}
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Close"
              >
                <ChevronDown className="size-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-5 p-5">
              {error && (
                <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <Label>Resident *</Label>
                <ResidentNameCombobox
                  value={form.resident_name}
                  onChange={(v) => {
                    updateField('resident_name', v)
                    if (!v) updateField('resident_id', '')
                  }}
                  onSelectResident={(r) => {
                    updateField('resident_id', r.id)
                    updateField('resident_name', `${r.first_name} ${r.last_name}`)
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="panel-doc-type">Document Type *</Label>
                <Select
                  id="panel-doc-type"
                  value={form.document_type}
                  onValueChange={(v) => updateField('document_type', v)}
                >
                  <option value="">Select type</option>
                  {documentTypeOptions.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </div>

              {form.document_type === 'other' && (
                <div className="space-y-2">
                  <Label htmlFor="panel-other-type">Specify Document Type</Label>
                  <Input
                    id="panel-other-type"
                    value={form.other_document_type}
                    onChange={(e) => updateField('other_document_type', e.target.value)}
                    placeholder="Enter document type"
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="panel-purpose">Purpose *</Label>
                <textarea
                  id="panel-purpose"
                  value={form.purpose}
                  onChange={(e) => updateField('purpose', e.target.value)}
                  rows={3}
                  required
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  placeholder="State the purpose of the request..."
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="panel-notes">Notes</Label>
                <textarea
                  id="panel-notes"
                  value={form.notes}
                  onChange={(e) => updateField('notes', e.target.value)}
                  rows={2}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Saving...' : editingId ? 'Update' : 'Create Request'}
                </Button>
                <Button type="button" variant="outline" onClick={closePanel} disabled={submitting}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DetailPanel
        open={flyoutDoc !== null}
        onClose={closeFlyout}
        title={flyoutDoc ? `#${flyoutDoc.queue_number} - ${flyoutDoc.resident_name}` : ''}
        onEdit={
          canModify &&
          flyoutDoc &&
          flyoutDoc.status !== 'released' &&
          flyoutDoc.status !== 'cancelled'
            ? () => {
                openEditPanel(flyoutDoc)
                closeFlyout()
              }
            : undefined
        }
        onDelete={
          canModify &&
          flyoutDoc &&
          flyoutDoc.status !== 'released' &&
          flyoutDoc.status !== 'cancelled'
            ? () => handleDelete(flyoutDoc.id)
            : undefined
        }
      >
        {flyoutDoc && (
          <>
            <DetailSection icon={<FileText className="size-3" />} title="Document Info">
              <FieldRow label="Queue #" value={`#${flyoutDoc.queue_number}`} />
              <FieldRow
                label="Type"
                value={
                  documentTypeLabels[flyoutDoc.document_type] ??
                  flyoutDoc.document_type.replace(/_/g, ' ')
                }
              />
              {flyoutDoc.other_document_type && (
                <FieldRow label="Specified" value={flyoutDoc.other_document_type} />
              )}
              <FieldRow label="Status">
                <span
                  className={cn(
                    'inline-flex rounded-md px-3.5 py-0.5 text-xs font-bold',
                    statusColors[flyoutDoc.status],
                  )}
                >
                  {statusLabels[flyoutDoc.status] ?? flyoutDoc.status}
                </span>
              </FieldRow>
            </DetailSection>

            <DetailSection icon={<User className="size-3" />} title="Resident">
              <FieldRow label="Name" value={flyoutDoc.resident_name} />
            </DetailSection>

            <DetailSection icon={<FileText className="size-3" />} title="Purpose">
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                {flyoutDoc.purpose}
              </p>
            </DetailSection>

            <DetailSection icon={<DollarSign className="size-3" />} title="Payment">
              <FieldRow label="Status">
                <span
                  className={cn('inline-flex rounded-md px-2.5 py-0.5 text-xs font-bold', {
                    'bg-amber-100 text-amber-800': flyoutDoc.payment_status === 'unpaid',
                    'bg-emerald-100 text-emerald-800': flyoutDoc.payment_status === 'paid',
                    'bg-muted text-muted-foreground': flyoutDoc.payment_status === 'waived',
                  })}
                >
                  {flyoutDoc.payment_status === 'paid'
                    ? 'Paid'
                    : flyoutDoc.payment_status === 'waived'
                      ? 'Waived'
                      : 'Unpaid'}
                </span>
              </FieldRow>
              {flyoutDoc.payment_amount > 0 && (
                <FieldRow label="Fee" value={`₱${Number(flyoutDoc.payment_amount).toFixed(2)}`} />
              )}
              {flyoutDoc.or_no && <FieldRow label="O.R. #" value={flyoutDoc.or_no} />}
              {flyoutDoc.payment_date && (
                <FieldRow label="Date" value={formatDate(flyoutDoc.payment_date)} />
              )}
            </DetailSection>

            {flyoutDoc.notes && (
              <DetailSection title="Notes">
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                  {flyoutDoc.notes}
                </p>
              </DetailSection>
            )}

            {canModify && (
              <DetailSection icon={<RotateCcw className="size-3" />} title="Actions">
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    disabled={!canGenerateDocument(flyoutDoc)}
                    onClick={() => printDocument(flyoutDoc)}
                  >
                    <Printer className="size-3.5" />
                    Generate / Print
                  </Button>

                  {flyoutDoc.payment_status !== 'paid' && flyoutDoc.status !== 'cancelled' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => {
                        openPaymentModal(flyoutDoc)
                        closeFlyout()
                      }}
                    >
                      <Receipt className="size-3.5" />
                      Settle OR
                    </Button>
                  )}

                  {flyoutDoc.status === 'pending' && (
                    <Button
                      size="sm"
                      className="gap-1.5"
                      onClick={() => {
                        void handleStatusChange(flyoutDoc.id, 'processing')
                        closeFlyout()
                      }}
                    >
                      <CheckCircle2 className="size-3.5" />
                      Process
                    </Button>
                  )}

                  {flyoutDoc.status === 'processing' && (
                    <Button
                      size="sm"
                      className="gap-1.5"
                      onClick={() => {
                        void handleStatusChange(flyoutDoc.id, 'for_release')
                        closeFlyout()
                      }}
                    >
                      <CheckCircle2 className="size-3.5" />
                      Ready for Release
                    </Button>
                  )}

                  {flyoutDoc.status !== 'released' && flyoutDoc.status !== 'cancelled' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-destructive"
                      onClick={() => setCancellingDoc(flyoutDoc)}
                    >
                      <Ban className="size-3.5" />
                      Cancel
                    </Button>
                  )}
                </div>
                {!canGenerateDocument(flyoutDoc) && (
                  <p className="mt-2 text-[11px] text-amber-400">
                    Settle O.R. payment before generating or printing this document.
                  </p>
                )}
              </DetailSection>
            )}

            <DetailSection icon={<Clock className="size-3" />} title="Timeline">
              <FieldRow label="Requested" value={formatDateTime(flyoutDoc.requested_at)} />
              {flyoutDoc.released_at && (
                <FieldRow label="Released" value={formatDateTime(flyoutDoc.released_at)} />
              )}
            </DetailSection>

            <DetailSection title="Metadata">
              <FieldRow label="Created" value={formatDateTime(flyoutDoc.created)} />
              <FieldRow label="Updated" value={formatDateTime(flyoutDoc.updated)} />
            </DetailSection>
          </>
        )}
      </DetailPanel>

      {paymentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
            <h2 className="text-sm font-semibold text-foreground">
              Settle Payment — #{paymentTarget.queue_number}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">{paymentTarget.resident_name}</p>
            <form onSubmit={handleSettlePayment} className="mt-4 space-y-4">
              {error && (
                <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="settle-income-account">Income Account *</Label>
                <Select
                  id="settle-income-account"
                  value={incomeAccountId}
                  onValueChange={setIncomeAccountId}
                >
                  <option value="">Select income account</option>
                  {incomeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.coa_code} — {a.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="settle-fund-source">Fund Source *</Label>
                <Select
                  id="settle-fund-source"
                  value={fundSourceId}
                  onValueChange={setFundSourceId}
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
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="settle-or-no">O.R. No. *</Label>
                <Input
                  id="settle-or-no"
                  value={orNo}
                  onChange={(e) => setOrNo(e.target.value)}
                  placeholder="e.g. 2026-00142"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="settle-amount">Amount (₱) *</Label>
                <Input
                  id="settle-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPaymentTarget(null)}
                  disabled={settling}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={settling}>
                  {settling ? 'Recording...' : 'Record Payment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={cancellingDoc !== null}
        title="Cancel request"
        message={
          cancellingDoc
            ? `Are you sure you want to cancel request #${cancellingDoc.queue_number} for ${cancellingDoc.resident_name}? This will mark the request as cancelled.`
            : 'Are you sure you want to cancel this request?'
        }
        confirmLabel="Cancel Request"
        destructive
        onConfirm={() => void confirmCancelRequest()}
        onCancel={() => setCancellingDoc(null)}
      />

      <ConfirmDialog
        open={deletingId !== null}
        title="Delete request"
        message="This action cannot be undone. The document request will be permanently removed."
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeletingId(null)}
      />
    </>
  )
}