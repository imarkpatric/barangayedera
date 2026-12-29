import { useEffect, useMemo, useState } from 'react'
import {
  Upload,
  Download,
  Home,
  Users,
  CheckCircle2,
  AlertTriangle,
  Copy,
  RefreshCw,
} from 'lucide-react'
import { getClient } from '@/api/client'
import { handleApiError } from '@/api/errorHandler'
import { createActivity } from '@/api/activity'
import {
  getResidents,
  createResident,
  type ApiResident,
  type InhabitantData,
} from '@/api/residents'
import { searchHouseholds, type ApiHousehold } from '@/api/households'
import { hasRole } from '@/auth/session'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'

type ImportTab = 'households' | 'residents'
type RowFilter = 'all' | 'ready' | 'duplicate' | 'invalid'
type RowStatus = 'ready' | 'duplicate_db' | 'duplicate_csv' | 'invalid'

interface ParsedCsv {
  headers: string[]
  rows: Record<string, string>[]
}

interface ReviewRow {
  id: string
  rowNumber: number
  raw: Record<string, string>
  status: RowStatus
  reason?: string
  matchedId?: string
  selected: boolean
}

interface ImportSummary {
  created: number
  updated: number
  skipped: number
  failed: number
  errors: Array<{ row: number; message: string }>
}

const HOUSEHOLD_HEADERS = [
  'household_number',
  'household_name',
  'sitio_purok',
  'household_unit',
  'household_complete_address',
  'household_type',
  'tenure_status',
  'data_set',
  'region',
  'province',
  'city_municipality',
  'barangay',
  'remarks',
]

const RESIDENT_HEADERS = [
  'first_name',
  'last_name',
  'middle_name',
  'ext_name',
  'date_of_birth',
  'place_of_birth',
  'sex',
  'civil_status',
  'type_of_resident',
  'sitio_purok',
  'barangay',
  'city_municipality',
  'province',
  'region',
  'mobile_number',
  'philsys_card_no',
  'household_number',
  'household_id',
  'registered_voter',
  'senior_citizen',
  'pwd',
  'data_privacy_consent',
]

const HOUSEHOLD_TYPE_OPTIONS = [
  'Nuclear Family',
  'Extended Family',
  'Single/Solo Parent Family',
  'Childless Family',
  'Blended/Stepfamily',
  'Single Person Household',
  'Non-related Family',
  'Others',
]

const TENURE_STATUS_OPTIONS = [
  'Owner',
  'Renter',
  'Others',
]

const HOUSEHOLD_UNIT_OPTIONS = [
  'Single House',
  'Duplex',
  'Townhouse/Rowhouse',
  'Condominium',
  'Apartment',
  'Others',
]

const SELECT_ALIASES: Record<string, string> = {
  single: 'Single House',
  single_house: 'Single House',
  duplex: 'Duplex',
  townhouse: 'Townhouse/Rowhouse',
  rowhouse: 'Townhouse/Rowhouse',
  townhouse_rowhouse: 'Townhouse/Rowhouse',
  condominium: 'Condominium',
  apartment: 'Apartment',
  nuclear: 'Nuclear Family',
  nuclear_family: 'Nuclear Family',
  extended: 'Extended Family',
  extended_family: 'Extended Family',
  single_parent: 'Single/Solo Parent Family',
  solo_parent: 'Single/Solo Parent Family',
  single_solo_parent_family: 'Single/Solo Parent Family',
  childless: 'Childless Family',
  childless_family: 'Childless Family',
  blended: 'Blended/Stepfamily',
  stepfamily: 'Blended/Stepfamily',
  blended_stepfamily: 'Blended/Stepfamily',
  one_person: 'Single Person Household',
  single_person: 'Single Person Household',
  single_person_household: 'Single Person Household',
  non_related: 'Non-related Family',
  non_related_family: 'Non-related Family',
  owned: 'Owner',
  owner: 'Owner',
  rented: 'Renter',
  rent_free: 'Others',
  renter: 'Renter',
  others: 'Others',
  other: 'Others',
}

function norm(v: string | undefined | null): string {
  return (v ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
}

function normalizeHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function parseBool(v: string | undefined): boolean {
  const s = norm(v)
  return s === 'true' || s === '1' || s === 'yes' || s === 'y'
}

function detectDelimiter(headerLine: string): string {
  let inQuotes = false
  let commas = 0
  let semis = 0
  let tabs = 0
  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i]
    if (ch === '"') {
      if (inQuotes && headerLine[i + 1] === '"') {
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (!inQuotes) {
      if (ch === ',') commas++
      else if (ch === ';') semis++
      else if (ch === '\t') tabs++
    }
  }
  if (tabs > commas && tabs >= semis) return '\t'
  if (semis > commas && semis > tabs) return ';'
  return ','
}

function parseCsv(text: string): ParsedCsv {
  const cleanText = text.replace(/^\uFEFF/, '')
  const records: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  const firstLineEnd = cleanText.search(/\r?\n/)
  const firstLine = firstLineEnd === -1 ? cleanText : cleanText.slice(0, firstLineEnd)
  const delimiter = detectDelimiter(firstLine)

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i]
    const next = cleanText[i + 1]

    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(cell.trim())
      cell = ''
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++
      row.push(cell.trim())
      if (row.some((v) => v.length > 0)) {
        records.push(row)
      }
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim())
    if (row.some((v) => v.length > 0)) {
      records.push(row)
    }
  }

  if (records.length === 0) return { headers: [], rows: [] }

  const headers = records[0].map(normalizeHeader)
  const expectedCount = headers.length

  const rows = records.slice(1).map((vals) => {
    const obj: Record<string, string> = {}
    headers.forEach((h, idx) => {
      if (!h) return
      obj[h] = vals[idx] ?? ''
    })
    if (vals.length > expectedCount) {
      obj.__extra_columns = vals.slice(expectedCount).join(' | ')
    }
    return obj
  })

  return { headers, rows }
}

function downloadTemplate(tab: ImportTab) {
  const headers = tab === 'households' ? HOUSEHOLD_HEADERS : RESIDENT_HEADERS
  const sample =
    tab === 'households'
      ? [
          'HH-ED-001',
          'Franz Adriane Eupeña Household',
          'Purok 1',
          'Single House',
          'Brgy. Edera, Basilisa, Dinagat Islands',
          'Nuclear Family',
          'Owner',
          'bims',
          'Caraga',
          'Dinagat Islands',
          'Basilisa',
          'Edera',
          '',
        ]
      : [
          'Almagen',
          'Turtoga',
          'V.',
          '',
          '2000-01-15',
          'Basilisa',
          'Female',
          'Single',
          'Non-migrant',
          'Purok 1',
          'Edera',
          'Basilisa',
          'Dinagat Islands',
          'Caraga',
          '09170000000',
          '',
          'HH-ED-001',
          '',
          'true',
          'false',
          'false',
          'true',
        ]
  const csv = `${headers.join(',')}\n${sample.map((v) => `"${v}"`).join(',')}\n`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${tab}_template.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function resolveSelectOption(value: string | undefined, allowed: string[]): string | null {
  const candidate = norm(value)
  if (!candidate) return null

  const normalizedKey = candidate.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  const aliased = SELECT_ALIASES[candidate] ?? SELECT_ALIASES[normalizedKey]
  const target = norm(aliased ?? value)

  const direct = allowed.find((opt) => norm(opt) === target)
  if (direct) return direct

  const normalizedTarget = target.replace(/[^a-z0-9]+/g, '_')
  return (
    allowed.find((opt) => norm(opt).replace(/[^a-z0-9]+/g, '_') === normalizedTarget) ?? null
  )
}

function analyzeHouseholds(
  rawRows: Record<string, string>[],
  existing: ApiHousehold[],
  options: {
    fallbackDataSet: string
    fallbackType: string
    fallbackUnit: string
    fallbackTenure: string
  },
): ReviewRow[] {
  const byNumber = new Map<string, ApiHousehold>()
  const byNamePurok = new Map<string, ApiHousehold>()
  for (const h of existing) {
    if (h.household_number) byNumber.set(norm(h.household_number), h)
    const key = `${norm(h.household_name)}|${norm((h as unknown as { sitio_purok?: string }).sitio_purok)}`
    if (h.household_name) byNamePurok.set(key, h)
  }

  const seenCsvNumbers = new Set<string>()
  const seenCsvNames = new Set<string>()

  return rawRows.map((raw, idx) => {
    const rowNumber = idx + 2
    const hhNum = norm(raw.household_number)
    const hhName = norm(raw.household_name)
    const purok = norm(raw.sitio_purok)
    const nameKey = `${hhName}|${purok}`

    const issues: string[] = []
    if (raw.__extra_columns) {
      issues.push(
        `Extra unquoted columns detected (${raw.__extra_columns}) — quote address fields`,
      )
    }
    if (!hhName && !hhNum) {
      issues.push('Missing household_name and household_number')
    }

    const effectiveDataSet = (raw.data_set || options.fallbackDataSet || '').trim()
    if (!effectiveDataSet) {
      issues.push('Missing data_set')
    } else if (effectiveDataSet.length > 10) {
      issues.push(`data_set "${effectiveDataSet}" exceeds 10 chars`)
    }

    const resolvedType = resolveSelectOption(
      raw.household_type || options.fallbackType,
      HOUSEHOLD_TYPE_OPTIONS,
    )
    if (!resolvedType) {
      issues.push(`Invalid household_type "${raw.household_type || options.fallbackType}"`)
    }

    const resolvedUnit = resolveSelectOption(
      raw.household_unit || options.fallbackUnit,
      HOUSEHOLD_UNIT_OPTIONS,
    )
    if (!resolvedUnit) {
      issues.push(`Invalid household_unit "${raw.household_unit || options.fallbackUnit}"`)
    }

    const resolvedTenure = resolveSelectOption(
      raw.tenure_status || options.fallbackTenure,
      TENURE_STATUS_OPTIONS,
    )
    if (!resolvedTenure) {
      issues.push(`Invalid tenure_status "${raw.tenure_status || options.fallbackTenure}"`)
    }

    if (issues.length > 0) {
      return {
        id: `hh-${rowNumber}`,
        rowNumber,
        raw,
        status: 'invalid',
        reason: issues.join('; '),
        selected: false,
      }
    }

    if (hhNum && byNumber.has(hhNum)) {
      return {
        id: `hh-${rowNumber}`,
        rowNumber,
        raw,
        status: 'duplicate_db',
        reason: `Exists in DB (household_number: ${raw.household_number})`,
        matchedId: byNumber.get(hhNum)?.id,
        selected: false,
      }
    }

    if (hhName && byNamePurok.has(nameKey)) {
      return {
        id: `hh-${rowNumber}`,
        rowNumber,
        raw,
        status: 'duplicate_db',
        reason: 'Exists in DB (same household_name + sitio_purok)',
        matchedId: byNamePurok.get(nameKey)?.id,
        selected: false,
      }
    }

    if ((hhNum && seenCsvNumbers.has(hhNum)) || (hhName && seenCsvNames.has(nameKey))) {
      return {
        id: `hh-${rowNumber}`,
        rowNumber,
        raw,
        status: 'duplicate_csv',
        reason: 'Duplicate row inside this CSV',
        selected: false,
      }
    }

    if (hhNum) seenCsvNumbers.add(hhNum)
    if (hhName) seenCsvNames.add(nameKey)

    return {
      id: `hh-${rowNumber}`,
      rowNumber,
      raw,
      status: 'ready',
      selected: true,
    }
  })
}

function analyzeResidents(
  rawRows: Record<string, string>[],
  existing: ApiResident[],
): ReviewRow[] {
  const byPhilsys = new Map<string, ApiResident>()
  const byIdentity = new Map<string, ApiResident>()
  for (const r of existing) {
    if (r.philsys_card_no) byPhilsys.set(norm(r.philsys_card_no), r)
    const idKey = `${norm(r.first_name)}|${norm(r.last_name)}|${norm(r.date_of_birth)}`
    byIdentity.set(idKey, r)
  }

  const seenCsvPhilsys = new Set<string>()
  const seenCsvIdentity = new Set<string>()

  return rawRows.map((raw, idx) => {
    const rowNumber = idx + 2
    const first = norm(raw.first_name)
    const last = norm(raw.last_name)
    const dob = norm(raw.date_of_birth)
    const philsys = norm(raw.philsys_card_no)
    const idKey = `${first}|${last}|${dob}`

    const issues: string[] = []
    if (raw.__extra_columns) {
      issues.push(`Extra unquoted columns detected (${raw.__extra_columns})`)
    }
    if (!first || !last) {
      issues.push(!first ? 'Missing first_name' : 'Missing last_name')
    }
    if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      issues.push('date_of_birth must be YYYY-MM-DD')
    }

    if (issues.length > 0) {
      return {
        id: `res-${rowNumber}`,
        rowNumber,
        raw,
        status: 'invalid',
        reason: issues.join('; '),
        selected: false,
      }
    }

    if (philsys && byPhilsys.has(philsys)) {
      return {
        id: `res-${rowNumber}`,
        rowNumber,
        raw,
        status: 'duplicate_db',
        reason: `Exists in DB (PhilSys: ${raw.philsys_card_no})`,
        matchedId: byPhilsys.get(philsys)?.id,
        selected: false,
      }
    }

    if (byIdentity.has(idKey)) {
      return {
        id: `res-${rowNumber}`,
        rowNumber,
        raw,
        status: 'duplicate_db',
        reason: 'Exists in DB (same name + date_of_birth)',
        matchedId: byIdentity.get(idKey)?.id,
        selected: false,
      }
    }

    if ((philsys && seenCsvPhilsys.has(philsys)) || seenCsvIdentity.has(idKey)) {
      return {
        id: `res-${rowNumber}`,
        rowNumber,
        raw,
        status: 'duplicate_csv',
        reason: 'Duplicate row inside this CSV',
        selected: false,
      }
    }

    if (philsys) seenCsvPhilsys.add(philsys)
    seenCsvIdentity.add(idKey)

    return {
      id: `res-${rowNumber}`,
      rowNumber,
      raw,
      status: 'ready',
      selected: true,
    }
  })
}

export default function BulkImportPage() {
  const canImport = hasRole('admin', 'staff')
  const [tab, setTab] = useState<ImportTab>('households')
  const [filter, setFilter] = useState<RowFilter>('all')
  const [loadingDb, setLoadingDb] = useState(true)

  const [existingHouseholds, setExistingHouseholds] = useState<ApiHousehold[]>([])
  const [existingResidents, setExistingResidents] = useState<ApiResident[]>([])

  const [hhFileName, setHhFileName] = useState('')
  const [resFileName, setResFileName] = useState('')
  const [hhHeaders, setHhHeaders] = useState<string[]>([])
  const [hhRows, setHhRows] = useState<ReviewRow[]>([])
  const [resRows, setResRows] = useState<ReviewRow[]>([])

  const [fallbackDataSet, setFallbackDataSet] = useState('bims')
  const [fallbackType, setFallbackType] = useState(HOUSEHOLD_TYPE_OPTIONS[0])
  const [fallbackUnit, setFallbackUnit] = useState(HOUSEHOLD_UNIT_OPTIONS[0])
  const [fallbackTenure, setFallbackTenure] = useState(TENURE_STATUS_OPTIONS[0])

  const [updateExistingHouseholds, setUpdateExistingHouseholds] = useState(false)
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  const hhOptions = useMemo(
    () => ({
      fallbackDataSet,
      fallbackType,
      fallbackUnit,
      fallbackTenure,
    }),
    [fallbackDataSet, fallbackType, fallbackUnit, fallbackTenure],
  )

  async function loadExistingData() {
    setLoadingDb(true)
    setError(null)
    try {
      const pb = getClient()
      const [hh, res] = await Promise.all([
        pb.collection('households').getFullList<ApiHousehold>().catch(() => [] as ApiHousehold[]),
        getResidents().catch(() => [] as ApiResident[]),
      ])
      setExistingHouseholds(hh)
      setExistingResidents(res)
      if (hhRows.length > 0) {
        setHhRows((prev) => analyzeHouseholds(prev.map((r) => r.raw), hh, hhOptions))
      }
      if (resRows.length > 0) {
        setResRows((prev) => analyzeResidents(prev.map((r) => r.raw), res))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load existing records')
    } finally {
      setLoadingDb(false)
    }
  }

  useEffect(() => {
    void loadExistingData()
  }, [])

  function reanalyzeHouseholds() {
    if (hhRows.length === 0) return
    setHhRows((prev) => analyzeHouseholds(prev.map((r) => r.raw), existingHouseholds, hhOptions))
  }

  const activeRows = tab === 'households' ? hhRows : resRows
  const setActiveRows = tab === 'households' ? setHhRows : setResRows

  const counts = useMemo(() => {
    const ready = activeRows.filter((r) => r.status === 'ready').length
    const duplicate = activeRows.filter(
      (r) => r.status === 'duplicate_db' || r.status === 'duplicate_csv',
    ).length
    const invalid = activeRows.filter((r) => r.status === 'invalid').length
    const selected = activeRows.filter((r) => r.selected).length
    return { total: activeRows.length, ready, duplicate, invalid, selected }
  }, [activeRows])

  const visibleRows = useMemo(() => {
    if (filter === 'ready') return activeRows.filter((r) => r.status === 'ready')
    if (filter === 'duplicate') {
      return activeRows.filter((r) => r.status === 'duplicate_db' || r.status === 'duplicate_csv')
    }
    if (filter === 'invalid') return activeRows.filter((r) => r.status === 'invalid')
    return activeRows
  }, [activeRows, filter])

  const unknownHhHeaders = useMemo(() => {
    const known = new Set(HOUSEHOLD_HEADERS)
    return hhHeaders.filter((h) => h && !known.has(h))
  }, [hhHeaders])

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setSummary(null)
    setError(null)
    setFilter('all')
    try {
      const text = await file.text()
      const parsed = parseCsv(text)
      if (parsed.rows.length === 0) {
        setError('CSV file is empty.')
        return
      }
      if (tab === 'households') {
        setHhFileName(file.name)
        setHhHeaders(parsed.headers)
        setHhRows(analyzeHouseholds(parsed.rows, existingHouseholds, hhOptions))
      } else {
        setResFileName(file.name)
        setResRows(analyzeResidents(parsed.rows, existingResidents))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse CSV')
    }
    e.target.value = ''
  }

  function toggleRow(id: string) {
    setActiveRows((prev) => prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r)))
  }

  function selectAllReady() {
    setActiveRows((prev) => prev.map((r) => ({ ...r, selected: r.status === 'ready' })))
  }

  function clearSelection() {
    setActiveRows((prev) => prev.map((r) => ({ ...r, selected: false })))
  }

  async function handleRunImport() {
    if (!canImport) return
    const toImport = activeRows.filter((r) => r.selected && r.status !== 'invalid')
    if (toImport.length === 0) {
      setError('No rows selected for import.')
      return
    }

    setImporting(true)
    setError(null)
    setSummary(null)
    setProgress({ done: 0, total: toImport.length })

    const pb = getClient()
    let created = 0
    let updated = 0
    const skipped = activeRows.length - toImport.length
    const rowErrors: Array<{ row: number; message: string }> = []

    const hhLookup = new Map<string, string>()
    for (const h of existingHouseholds) {
      if (h.household_number) hhLookup.set(norm(h.household_number), h.id)
    }

    const chunkSize = 5
    for (let i = 0; i < toImport.length; i += chunkSize) {
      const chunk = toImport.slice(i, i + chunkSize)
      await Promise.all(
        chunk.map(async (item) => {
          const r = item.raw
          try {
            if (tab === 'households') {
              const resolvedType =
                resolveSelectOption(r.household_type || fallbackType, HOUSEHOLD_TYPE_OPTIONS) ??
                fallbackType
              const resolvedUnit =
                resolveSelectOption(r.household_unit || fallbackUnit, HOUSEHOLD_UNIT_OPTIONS) ??
                fallbackUnit
              const resolvedTenure =
                resolveSelectOption(r.tenure_status || fallbackTenure, TENURE_STATUS_OPTIONS) ??
                fallbackTenure
              const rawDataSet = (r.data_set || fallbackDataSet || 'bims').trim()
              const dataSet = rawDataSet.slice(0, 10)

              const payload = {
                household_number: r.household_number || undefined,
                household_name: r.household_name || r.household_number,
                sitio_purok: r.sitio_purok || undefined,
                household_unit: resolvedUnit,
                household_complete_address:
                  r.household_complete_address ||
                  r.address ||
                  'Brgy. Edera, Basilisa, Dinagat Islands',
                household_type: resolvedType,
                tenure_status: resolvedTenure,
                data_set: dataSet,
                region: r.region || 'Caraga',
                province: r.province || 'Dinagat Islands',
                city_municipality: r.city_municipality || 'Basilisa',
                barangay: r.barangay || 'Edera',
                remarks: r.remarks || undefined,
              }
              if (item.status === 'duplicate_db' && item.matchedId && updateExistingHouseholds) {
                await pb.collection('households').update(item.matchedId, payload)
                updated++
              } else {
                await pb.collection('households').create(payload)
                created++
              }
            } else {
              let householdId = r.household_id || undefined
              if (!householdId && r.household_number) {
                const key = norm(r.household_number)
                householdId = hhLookup.get(key)
                if (!householdId) {
                  const found = await searchHouseholds(r.household_number).catch(() => [])
                  const match = found.find((h) => norm(h.household_number) === key)
                  if (match) {
                    householdId = match.id
                    hhLookup.set(key, match.id)
                  }
                }
              }

              const payload: Record<string, unknown> = {
                first_name: r.first_name,
                last_name: r.last_name,
                middle_name: r.middle_name || undefined,
                ext_name: r.ext_name || undefined,
                date_of_birth: r.date_of_birth || undefined,
                place_of_birth: r.place_of_birth || undefined,
                sex: r.sex || undefined,
                civil_status: r.civil_status || undefined,
                type_of_resident: r.type_of_resident || 'Non-migrant',
                sitio_purok: r.sitio_purok || undefined,
                barangay: r.barangay || 'Edera',
                city_municipality: r.city_municipality || 'Basilisa',
                province: r.province || 'Dinagat Islands',
                region: r.region || 'Caraga',
                mobile_number: r.mobile_number || undefined,
                philsys_card_no: r.philsys_card_no || undefined,
                household_id: householdId,
                registered_voter: parseBool(r.registered_voter),
                senior_citizen: parseBool(r.senior_citizen),
                pwd: parseBool(r.pwd),
                data_privacy_consent: parseBool(r.data_privacy_consent),
              }

              await createResident(payload as unknown as InhabitantData)
              created++
            }
          } catch (err) {
            const handled = handleApiError(err)
            rowErrors.push({
              row: item.rowNumber,
              message: handled instanceof Error ? handled.message : 'Failed to import row',
            })
          }
        }),
      )
      setProgress({ done: Math.min(i + chunk.length, toImport.length), total: toImport.length })
    }

    setSummary({ created, updated, skipped, failed: rowErrors.length, errors: rowErrors })
    setImporting(false)
    createActivity(
      'create',
      tab,
      'bulk-import',
      `Reviewed & imported ${tab}: ${created} created, ${updated} updated, ${skipped} skipped, ${rowErrors.length} failed`,
    )
    await loadExistingData()
  }

  return (
    <div className="space-y-4">
      <PageHeader title="BULK IMPORT — HOUSEHOLDS & RESIDENTS">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => void loadExistingData()}
            disabled={loadingDb}
          >
            <RefreshCw className={cn('size-3.5', loadingDb && 'animate-spin')} />
            Refresh DB Check
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => downloadTemplate(tab)}
          >
            <Download className="size-3.5" />
            {tab === 'households' ? 'Households Template' : 'Residents Template'}
          </Button>
        </div>
      </PageHeader>

      {!canImport && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          Only Admin or Staff accounts can run bulk imports.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={tab === 'households' ? 'default' : 'outline'}
            className="gap-1.5"
            onClick={() => {
              setTab('households')
              setFilter('all')
              setSummary(null)
            }}
          >
            <Home className="size-3.5" />
            Households ({hhRows.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={tab === 'residents' ? 'default' : 'outline'}
            className="gap-1.5"
            onClick={() => {
              setTab('residents')
              setFilter('all')
              setSummary(null)
            }}
          >
            <Users className="size-3.5" />
            Residents ({resRows.length})
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Label
            htmlFor="bulk-csv-file"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent"
          >
            <Upload className="size-3.5" />
            {tab === 'households'
              ? hhFileName || 'Upload Households CSV'
              : resFileName || 'Upload Residents CSV'}
          </Label>
          <input
            id="bulk-csv-file"
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => void handleFileUpload(e)}
          />

          {tab === 'households' && (
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={updateExistingHouseholds}
                onChange={(e) => setUpdateExistingHouseholds(e.target.checked)}
              />
              Allow updating existing households if selected
            </label>
          )}
        </div>
      </div>

      {tab === 'households' && (
        <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label htmlFor="fb-dataset" className="text-[11px]">
              data_set (max 10 chars)
            </Label>
            <Input
              id="fb-dataset"
              maxLength={10}
              value={fallbackDataSet}
              onChange={(e) => setFallbackDataSet(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="fb-type" className="text-[11px]">
              Fallback household_type
            </Label>
            <Select
              id="fb-type"
              value={fallbackType}
              onValueChange={setFallbackType}
              className="h-8 text-xs"
            >
              {HOUSEHOLD_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="fb-unit" className="text-[11px]">
              Fallback household_unit
            </Label>
            <Select
              id="fb-unit"
              value={fallbackUnit}
              onValueChange={setFallbackUnit}
              className="h-8 text-xs"
            >
              {HOUSEHOLD_UNIT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="fb-tenure" className="text-[11px]">
              Fallback tenure_status
            </Label>
            <Select
              id="fb-tenure"
              value={fallbackTenure}
              onValueChange={setFallbackTenure}
              className="h-8 text-xs"
            >
              {TENURE_STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 w-full text-xs"
              onClick={reanalyzeHouseholds}
              disabled={hhRows.length === 0}
            >
              Re-validate Rows
            </Button>
          </div>
          {unknownHhHeaders.length > 0 && (
            <p className="text-[11px] text-amber-300 sm:col-span-2 lg:col-span-5">
              Unrecognized CSV columns ignored: {unknownHhHeaders.join(', ')}
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      {summary && (
        <div className="space-y-2 rounded-xl border border-border bg-card p-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
              <CheckCircle2 className="size-4" /> Created: {summary.created}
            </span>
            <span className="font-medium text-blue-400">Updated: {summary.updated}</span>
            <span className="text-muted-foreground">Skipped: {summary.skipped}</span>
            <span
              className={cn(
                'inline-flex items-center gap-1 font-medium',
                summary.failed > 0 ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              <AlertTriangle className="size-4" /> Failed: {summary.failed}
            </span>
          </div>
          {summary.errors.length > 0 && (
            <div className="max-h-36 overflow-y-auto rounded-md border border-destructive/30 bg-destructive/5 p-2 text-[11px] text-destructive">
              {summary.errors.map((e, i) => (
                <div key={i}>
                  Row {e.row}: {e.message}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              ['all', `All (${counts.total})`],
              ['ready', `Ready (${counts.ready})`],
              ['duplicate', `Duplicates (${counts.duplicate})`],
              ['invalid', `Invalid (${counts.invalid})`],
            ] as Array<[RowFilter, string]>
          ).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={filter === key ? 'default' : 'outline'}
              className="h-7 text-xs"
              onClick={() => setFilter(key)}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={selectAllReady}
            disabled={activeRows.length === 0}
          >
            Select Ready Only
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={clearSelection}
            disabled={activeRows.length === 0}
          >
            Clear Selection
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!canImport || importing || counts.selected === 0}
            onClick={() => void handleRunImport()}
          >
            {importing
              ? `Importing (${progress.done}/${progress.total})...`
              : `Import ${counts.selected} Selected`}
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b bg-muted/90 text-[11px] uppercase text-muted-foreground backdrop-blur">
              <tr>
                <th className="w-10 px-3 py-2.5">Use</th>
                <th className="px-2 py-2.5">Row</th>
                <th className="px-2 py-2.5">Check</th>
                {tab === 'households' ? (
                  <>
                    <th className="px-2 py-2.5">Household #</th>
                    <th className="px-2 py-2.5">Household Name</th>
                    <th className="px-2 py-2.5">Sitio / Purok</th>
                    <th className="px-2 py-2.5">Tenure</th>
                  </>
                ) : (
                  <>
                    <th className="px-2 py-2.5">Full Name</th>
                    <th className="px-2 py-2.5">DOB</th>
                    <th className="px-2 py-2.5">Sex</th>
                    <th className="px-2 py-2.5">Sitio / Purok</th>
                    <th className="px-2 py-2.5">Household #</th>
                  </>
                )}
                <th className="px-2 py-2.5">Note</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-xs text-muted-foreground">
                    {activeRows.length === 0
                      ? `Upload a ${tab} CSV file to review all rows and check for duplicates before importing.`
                      : 'No rows match the selected filter.'}
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr
                    key={row.id}
                    className={cn(
                      'border-b border-border/60',
                      row.status === 'duplicate_db' && 'bg-amber-500/5',
                      row.status === 'duplicate_csv' && 'bg-orange-500/5',
                      row.status === 'invalid' && 'bg-destructive/5',
                    )}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        disabled={row.status === 'invalid'}
                        onChange={() => toggleRow(row.id)}
                      />
                    </td>
                    <td className="px-2 py-2 text-muted-foreground">{row.rowNumber}</td>
                    <td className="px-2 py-2">
                      {row.status === 'ready' && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <CheckCircle2 className="size-3" /> New
                        </span>
                      )}
                      {row.status === 'duplicate_db' && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          <Copy className="size-3" /> In DB
                        </span>
                      )}
                      {row.status === 'duplicate_csv' && (
                        <span className="inline-flex items-center gap-1 rounded bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-orange-300">
                          <Copy className="size-3" /> CSV Dup
                        </span>
                      )}
                      {row.status === 'invalid' && (
                        <span className="inline-flex items-center gap-1 rounded bg-destructive/15 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">
                          <AlertTriangle className="size-3" /> Invalid
                        </span>
                      )}
                    </td>
                    {tab === 'households' ? (
                      <>
                        <td className="px-2 py-2 font-mono">{row.raw.household_number || '—'}</td>
                        <td className="px-2 py-2 font-medium">{row.raw.household_name || '—'}</td>
                        <td className="px-2 py-2">{row.raw.sitio_purok || '—'}</td>
                        <td className="px-2 py-2">{row.raw.tenure_status || fallbackTenure}</td>
                      </>
                    ) : (
                      <>
                        <td className="px-2 py-2 font-medium">
                          {row.raw.last_name}, {row.raw.first_name}
                          {row.raw.middle_name ? ` ${row.raw.middle_name}` : ''}
                        </td>
                        <td className="px-2 py-2 font-mono">{row.raw.date_of_birth || '—'}</td>
                        <td className="px-2 py-2">{row.raw.sex || '—'}</td>
                        <td className="px-2 py-2">{row.raw.sitio_purok || '—'}</td>
                        <td className="px-2 py-2 font-mono">{row.raw.household_number || '—'}</td>
                      </>
                    )}
                    <td className="px-2 py-2 text-[11px] text-muted-foreground">
                      {row.reason || 'Ready to import'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}