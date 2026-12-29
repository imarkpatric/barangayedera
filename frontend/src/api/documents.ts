import type { RecordModel } from 'pocketbase'
import { getClient } from './client'
import { handleApiError } from './errorHandler'
import { createActivity } from './activity'
import { createRevenue } from './revenues'
import type { PaginatedResult } from '@/lib/utils'

const COLLECTION = 'document_requests'

export interface DocumentData {
  queue_number?: string
  resident_id?: string
  resident_name?: string
  document_type: string
  other_document_type?: string
  purpose: string
  status?: string
  assigned_to?: string
  notes?: string
  released_at?: string
  received_by?: string
  payment_status?: string
  payment_date?: string
  payment_amount?: number
  or_no?: string
}

export interface ApiDocument extends RecordModel {
  queue_number: string
  resident_id: string
  resident_name: string
  document_type: string
  other_document_type: string
  purpose: string
  status: string
  assigned_to: string
  notes: string
  requested_at: string
  released_at: string
  received_by: string
  payment_status: string
  payment_amount: number
  or_no: string
  payment_date: string
  updated: string
}

export async function getDocuments(): Promise<ApiDocument[]> {
  try {
    return await getClient().collection(COLLECTION).getFullList<ApiDocument>({ sort: '-requested_at' })
  } catch (err) {
    throw handleApiError(err)
  }
}

export async function getDocument(id: string): Promise<ApiDocument> {
  try {
    return await getClient().collection(COLLECTION).getOne<ApiDocument>(id)
  } catch (err) {
    throw handleApiError(err)
  }
}

export async function createDocument(data: DocumentData): Promise<ApiDocument> {
  try {
    const result = await getClient().collection(COLLECTION).create<ApiDocument>(data)
    createActivity('create', COLLECTION, result.id, `Created document request: ${result.queue_number} — ${result.document_type}`)
    return result
  } catch (err) {
    throw handleApiError(err)
  }
}

export async function updateDocument(id: string, data: Partial<DocumentData>): Promise<ApiDocument> {
  try {
    const result = await getClient().collection(COLLECTION).update<ApiDocument>(id, data)
    createActivity(
      'update',
      COLLECTION,
      id,
      `Updated document request: ${result.queue_number} — status: ${data.status ?? result.status}`,
    )
    return result
  } catch (err) {
    throw handleApiError(err)
  }
}

export async function deleteDocument(id: string): Promise<boolean> {
  try {
    await getClient().collection(COLLECTION).delete(id)
    createActivity('delete', COLLECTION, id, 'Deleted document request')
    return true
  } catch (err) {
    throw handleApiError(err)
  }
}

export async function getDocumentsPage(
  page = 1,
  perPage = 25,
  options: { search?: string; status?: string; documentType?: string } = {},
): Promise<PaginatedResult<ApiDocument>> {
  try {
    const filters: string[] = []
    if (options.search) {
      filters.push(getClient().filter('(resident_name ~ {:q} || queue_number ~ {:q})', { q: options.search }))
    }
    if (options.status) filters.push(getClient().filter('status = {:s}', { s: options.status }))
    if (options.documentType) filters.push(getClient().filter('document_type = {:t}', { t: options.documentType }))
    const query: Record<string, unknown> = { sort: '-requested_at' }
    if (filters.length > 0) query.filter = filters.join(' && ')
    const result = await getClient().collection(COLLECTION).getList<ApiDocument>(page, perPage, query)
    return { items: result.items, totalItems: result.totalItems, totalPages: result.totalPages }
  } catch (err) {
    throw handleApiError(err)
  }
}

export async function getDocumentFee(documentType: string): Promise<number> {
  try {
    const { getFinanceConfig } = await import('./settings')
    const config = await getFinanceConfig()
    if (!config?.document_fees) return 0
    const fee = (config.document_fees as unknown as Record<string, number>)[documentType]
    return Number(fee) || 0
  } catch {
    return 0
  }
}

export async function getDailyQueueNumber(): Promise<string> {
  try {
    const today = new Date()
    const yyyy = today.getFullYear()
    const mm = String(today.getMonth() + 1).padStart(2, '0')
    const dd = String(today.getDate()).padStart(2, '0')
    const startOfDay = `${yyyy}-${mm}-${dd} 00:00:00`
    const existing = await getClient().collection(COLLECTION).getFullList<ApiDocument>({
      filter: getClient().filter('requested_at >= {:start}', { start: startOfDay }),
      requestKey: 'daily-queue',
    })
    const next = existing.length + 1
    return String(next).padStart(3, '0')
  } catch {
    return '001'
  }
}

export async function createDocumentRequestWithFee(
  data: Omit<DocumentData, 'queue_number' | 'status' | 'payment_status' | 'payment_amount'>,
  options: { fundSourceId?: string; incomeAccountId?: string } = {},
): Promise<{ document: ApiDocument; fee: number; revenueCreated: boolean }> {
  const queueNumber = await getDailyQueueNumber()
  const fee = await getDocumentFee(data.document_type)

  const doc = await createDocument({
    ...data,
    queue_number: queueNumber,
    status: 'pending',
    payment_status: fee > 0 ? 'unpaid' : 'waived',
    payment_amount: fee,
  })

  if (fee <= 0) {
    return { document: doc, fee, revenueCreated: false }
  }

  // Idempotency guard: skip creating a duplicate pending revenue row for the same request.
  const existing = await getClient().collection('revenues').getList(1, 1, {
    filter: getClient().filter('document_request = {:id}', { id: doc.id }),
  })

  if (existing.totalItems === 0) {
    const category = data.document_type === 'cedula' ? 'tax_receipt' : 'document_fee'
    await createRevenue({
      revenue_date: new Date().toISOString().slice(0, 10),
      income_account: options.incomeAccountId || '',
      fund_source: options.fundSourceId || '',
      category,
      source: `${doc.resident_name || 'Resident'} — #${doc.queue_number}`,
      amount: fee,
      or_no: '',
      remarks: `PENDING payment for ${data.document_type} (Queue #${doc.queue_number})`,
      document_request: doc.id,
    } as never)
  }

  return { document: doc, fee, revenueCreated: true }
}

export async function settleDocumentPayment(
  docId: string,
  payment: { or_no: string; amount: number; payment_date?: string; fund_source?: string; income_account?: string },
): Promise<ApiDocument> {
  const paymentDate = payment.payment_date || new Date().toISOString().slice(0, 10)
  const updated = await updateDocument(docId, {
    payment_status: 'paid',
    payment_amount: payment.amount,
    or_no: payment.or_no,
    payment_date: paymentDate,
  })

  const linked = await getClient().collection('revenues').getList(1, 1, {
    filter: getClient().filter('document_request = {:id}', { id: docId }),
  })

  if (linked.items.length > 0) {
    const rev = linked.items[0]
    await getClient().collection('revenues').update(rev.id, {
      amount: payment.amount,
      or_no: payment.or_no,
      revenue_date: paymentDate,
      ...(payment.fund_source ? { fund_source: payment.fund_source } : {}),
      ...(payment.income_account ? { income_account: payment.income_account } : {}),
      remarks: `PAID (OR #${payment.or_no}) — ${updated.document_type} (Queue #${updated.queue_number})`,
    })
  } else {
    await createRevenue({
      revenue_date: paymentDate,
      income_account: payment.income_account || '',
      fund_source: payment.fund_source || '',
      category: updated.document_type === 'cedula' ? 'tax_receipt' : 'document_fee',
      source: `${updated.resident_name || 'Resident'} — #${updated.queue_number}`,
      amount: payment.amount,
      or_no: payment.or_no,
      remarks: `PAID (OR #${payment.or_no}) — ${updated.document_type} (Queue #${updated.queue_number})`,
      document_request: updated.id,
    } as never)
  }

  return updated
}