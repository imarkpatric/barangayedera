import { getResidents } from './residents'
import { getDocuments } from './documents'
import { getBlotters } from './blotter'
import { getAssets } from './assets'
import { getVisitors } from './visitors'

// --- Demographics ---

export interface DemographicsReport {
  total: number
  bySitioPurok: Record<string, number>
  bySex: { male: number; female: number }
  byCivilStatus: Record<string, number>
  voters: number
  senior: number
  pwd: number
  fourPs: number
  ageGroups: {
    under18: number
    adult: number
    senior: number
    unknown?: number
  }
}

function computeAge(dobStr?: string, fallbackAge?: number): number | null {
  if (dobStr) {
    const trimmed = dobStr.trim()
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed)
    let dob: Date | null = null

    if (match) {
      const year = Number(match[1])
      const month = Number(match[2]) - 1
      const day = Number(match[3])
      dob = new Date(Date.UTC(year, month, day))
      if (
        dob.getUTCFullYear() !== year ||
        dob.getUTCMonth() !== month ||
        dob.getUTCDate() !== day
      ) {
        dob = null
      }
    } else {
      const parsed = new Date(trimmed.replace(' ', 'T'))
      if (!Number.isNaN(parsed.getTime())) {
        dob = parsed
      }
    }

    if (dob) {
      const now = new Date()
      let age = now.getUTCFullYear() - dob.getUTCFullYear()
      const monthDiff = now.getUTCMonth() - dob.getUTCMonth()
      if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
        age--
      }
      if (age >= 0 && age <= 130) {
        return age
      }
    }
  }

  if (
    typeof fallbackAge === 'number' &&
    Number.isFinite(fallbackAge) &&
    fallbackAge > 0 &&
    fallbackAge <= 130
  ) {
    return fallbackAge
  }

  return null
}

export async function getDemographicsReport(): Promise<DemographicsReport> {
  try {
    const residents = await getResidents()
    const bySitioPurok: Record<string, number> = {}
    const byCivilStatus: Record<string, number> = {}
    let male = 0
    let female = 0
    let voters = 0
    let seniors = 0
    let pwd = 0
    let fourPs = 0
    let under18 = 0
    let adult = 0
    let seniorCount = 0
    let unknownAge = 0

    for (const r of residents) {
      const purok = r.sitio_purok?.trim() || 'Unknown'
      bySitioPurok[purok] = (bySitioPurok[purok] || 0) + 1

      const civilStatus = r.civil_status?.trim() || 'Unspecified'
      byCivilStatus[civilStatus] = (byCivilStatus[civilStatus] || 0) + 1

      if (r.sex === 'Male') male++
      else if (r.sex === 'Female') female++

      if (r.registered_voter) voters++
      if (r.senior_citizen) seniors++
      if (r.pwd) pwd++
      if (r.government_assistance_programs?.includes('4Ps')) fourPs++

      const residentWithDob = r as typeof r & { date_of_birth?: string }
      const age = computeAge(residentWithDob.date_of_birth, r.age)
      if (age === null) unknownAge++
      else if (age < 18) under18++
      else if (age >= 60) seniorCount++
      else adult++
    }

    return {
      total: residents.length,
      bySitioPurok,
      bySex: { male, female },
      byCivilStatus,
      voters,
      senior: seniors,
      pwd,
      fourPs,
      ageGroups: {
        under18,
        adult,
        senior: seniorCount,
        unknown: unknownAge,
      },
    }
  } catch {
    return {
      total: 0,
      bySitioPurok: {},
      bySex: { male: 0, female: 0 },
      byCivilStatus: {},
      voters: 0,
      senior: 0,
      pwd: 0,
      fourPs: 0,
      ageGroups: { under18: 0, adult: 0, senior: 0, unknown: 0 },
    }
  }
}

// --- Documents ---

export interface DocumentsReport {
  total: number
  byStatus: Record<string, number>
  byType: Record<string, number>
  todayRequests: number
}

export async function getDocumentsReport(): Promise<DocumentsReport> {
  try {
    const docs = await getDocuments()
    const byStatus: Record<string, number> = {}
    const byType: Record<string, number> = {}
    const today = new Date()
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    let todayRequests = 0

    for (const d of docs) {
      const status = d.status?.trim() || 'Unknown'
      const docType = d.document_type?.trim() || 'Unknown'
      byStatus[status] = (byStatus[status] || 0) + 1
      byType[docType] = (byType[docType] || 0) + 1
      if (d.requested_at && d.requested_at.startsWith(todayStr)) {
        todayRequests++
      }
    }

    return {
      total: docs.length,
      byStatus,
      byType,
      todayRequests,
    }
  } catch {
    return {
      total: 0,
      byStatus: {},
      byType: {},
      todayRequests: 0,
    }
  }
}

// --- Blotter ---

export interface BlotterReport {
  total: number
  byStatus: Record<string, number>
  byIncidentType: Record<string, number>
}

export async function getBlotterReport(): Promise<BlotterReport> {
  try {
    const blotters = await getBlotters()
    const byStatus: Record<string, number> = {}
    const byIncidentType: Record<string, number> = {}

    for (const b of blotters) {
      const status = b.status?.trim() || 'Unknown'
      const incidentType = b.incident_type?.trim() || 'Unknown'
      byStatus[status] = (byStatus[status] || 0) + 1
      byIncidentType[incidentType] = (byIncidentType[incidentType] || 0) + 1
    }

    return {
      total: blotters.length,
      byStatus,
      byIncidentType,
    }
  } catch {
    return {
      total: 0,
      byStatus: {},
      byIncidentType: {},
    }
  }
}

// --- Assets ---

export interface AssetsReport {
  total: number
  byType: Record<string, number>
  byCondition: Record<string, number>
  byStatus: Record<string, number>
  totalValue: number
}

export async function getAssetsReport(): Promise<AssetsReport> {
  try {
    const assets = await getAssets()
    const byType: Record<string, number> = {}
    const byCondition: Record<string, number> = {}
    const byStatus: Record<string, number> = {}
    let totalValue = 0

    for (const a of assets) {
      const assetType = a.asset_type?.trim() || 'Unknown'
      const condition = a.condition?.trim() || 'Unknown'
      const status = a.status?.trim() || 'Unknown'
      byType[assetType] = (byType[assetType] || 0) + 1
      byCondition[condition] = (byCondition[condition] || 0) + 1
      byStatus[status] = (byStatus[status] || 0) + 1
      totalValue += a.current_value ?? 0
    }

    return {
      total: assets.length,
      byType,
      byCondition,
      byStatus,
      totalValue,
    }
  } catch {
    return {
      total: 0,
      byType: {},
      byCondition: {},
      byStatus: {},
      totalValue: 0,
    }
  }
}

// --- Visitors ---

export interface VisitorsReport {
  total: number
  activeVisits: number
  byPurpose: Record<string, number>
}

export async function getVisitorsReport(): Promise<VisitorsReport> {
  try {
    const visitors = await getVisitors()
    const byPurpose: Record<string, number> = {}
    let activeVisits = 0

    for (const v of visitors) {
      const purpose = v.purpose?.trim() || 'Unknown'
      byPurpose[purpose] = (byPurpose[purpose] || 0) + 1
      if (!v.time_out) {
        activeVisits++
      }
    }

    return {
      total: visitors.length,
      activeVisits,
      byPurpose,
    }
  } catch {
    return {
      total: 0,
      activeVisits: 0,
      byPurpose: {},
    }
  }
}

// --- Overview (composite) ---

export interface OverviewReport {
  demographics: DemographicsReport
  documents: DocumentsReport
  blotter: BlotterReport
  assets: AssetsReport
  visitors: VisitorsReport
}

export async function getOverviewReport(): Promise<OverviewReport> {
  const [demographics, documents, blotter, assets, visitors] = await Promise.all([
    getDemographicsReport(),
    getDocumentsReport(),
    getBlotterReport(),
    getAssetsReport(),
    getVisitorsReport(),
  ])

  return {
    demographics,
    documents,
    blotter,
    assets,
    visitors,
  }
}