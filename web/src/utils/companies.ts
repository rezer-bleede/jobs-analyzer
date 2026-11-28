import type { Job } from '../types/job'
import type { EmployerRecord } from '../types/employer'
import type { CompanyAlias } from '../types/companyAlias'
import type { CompanyIdentity } from '../types/companyIdentity'
import { normalizeCountry } from './jobFilters'
import { normalizeIndustry, normalizeCity, normalizeCompanyName, companyNameKey } from './normalize'

export interface CompanyInfo {
  name: string
  canonicalId?: number
  aliases: string[]
  jobCount: number
  locations: string[]
  countries: string[]
  jobTitles: string[]
  industries: string[]
  jobTypes: string[]
  remoteCount: number
  onsiteCount: number
  avgMinSalary: number | null
  avgMaxSalary: number | null
  salaryCurrency: string | null
  topTechSkills: string[]
  topDomainSkills: string[]
  latestPostingDate: string | null
  hasSalaryData: boolean
  sources: string[]
  website: string | null
  description: string | null
  employer?: EmployerRecord
}

export interface CompanyFilters {
  search: string
  industry: string
  country: string
  city: string
  jobTitle: string
  jobType: string
}

export const defaultCompanyFilters: CompanyFilters = {
  search: '',
  industry: 'All industries',
  country: 'All countries',
  city: 'All cities',
  jobTitle: 'All titles',
  jobType: 'All types',
}

type IdentityEvidence = {
  company_url?: string | null
  linkedin_company_url?: string | null
  lei?: string | null
  commercial_registration_number?: string | null
  registration_authority?: string | null
  wikidata_id?: string | null
}

const linkedinCompanyKey = (value?: string | null): string | null => {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.hostname !== 'linkedin.com' && !url.hostname.endsWith('.linkedin.com')) return null
    const match = url.pathname.match(/^\/company\/([^/]+)\/?$/i)
    return match?.[1] ? `linkedin:${decodeURIComponent(match[1]).toLowerCase()}` : null
  } catch {
    return null
  }
}

const leiKey = (value?: string | null): string | null =>
  value && /^[a-z\d]{20}$/i.test(value.trim()) ? `lei:${value.trim().toUpperCase()}` : null

const wikidataKey = (value?: string | null): string | null =>
  value && /^q\d+$/i.test(value.trim()) ? `wikidata:${value.trim().toUpperCase()}` : null

const registrationKey = (evidence: IdentityEvidence): string | null => {
  const number = evidence.commercial_registration_number?.trim().toUpperCase()
  const authority = evidence.registration_authority?.trim().toUpperCase()
  return number && authority ? `registration:${authority}:${number}` : null
}

const evidenceKeys = (evidence: IdentityEvidence): string[] => [
  linkedinCompanyKey(evidence.linkedin_company_url ?? evidence.company_url),
  leiKey(evidence.lei),
  registrationKey(evidence),
  wikidataKey(evidence.wikidata_id),
].filter((key): key is string => Boolean(key))

export const buildCompanies = (
  jobs: Job[],
  employers: EmployerRecord[] = [],
  aliases: CompanyAlias[] = [],
  identities: CompanyIdentity[] = [],
): CompanyInfo[] => {
  const nameKey = (value: string): string => companyNameKey(value)
  const aliasIdsByName = new Map<string, Set<number>>()
  const aliasesByCanonicalId = new Map<number, Set<string>>()
  const aliasLabelsById = new Map<number, string>()
  for (const alias of aliases) {
    const key = nameKey(alias.raw_value)
    if (!key || !Number.isInteger(alias.canonical_id) || alias.canonical_id <= 0 || !alias.canonical_label.trim()) continue
    const ids = aliasIdsByName.get(key) ?? new Set<number>()
    ids.add(alias.canonical_id)
    aliasIdsByName.set(key, ids)
    aliasLabelsById.set(alias.canonical_id, alias.canonical_label)
    const names = aliasesByCanonicalId.get(alias.canonical_id) ?? new Set<string>()
    names.add(alias.raw_value)
    aliasesByCanonicalId.set(alias.canonical_id, names)
  }

  const identityById = new Map(identities
    .filter(identity => Number.isInteger(identity.canonical_id) && identity.canonical_id > 0 && identity.canonical_label.trim())
    .map(identity => [identity.canonical_id, identity]))
  const identityIdsByKey = new Map<string, Set<number>>()
  for (const identity of identityById.values()) {
    for (const key of evidenceKeys(identity)) {
      const ids = identityIdsByKey.get(key) ?? new Set<number>()
      ids.add(identity.canonical_id)
      identityIdsByKey.set(key, ids)
    }
  }

  const identity = (name: string, evidence: IdentityEvidence = {}, additionalIds: Iterable<number> = []) => {
    const canonical = normalizeCompanyName(name) ?? name
    const normalized = nameKey(name)
    if (!normalized) return { key: '', canonicalId: undefined, name: canonical }
    const ids = new Set([...(aliasIdsByName.get(normalized) ?? []), ...additionalIds])
    for (const key of evidenceKeys(evidence)) {
      for (const id of identityIdsByKey.get(key) ?? []) ids.add(id)
    }
    if (ids.size !== 1) return { key: `name:${normalized}`, canonicalId: undefined, name: canonical }
    const canonicalId = ids.values().next().value as number
    const canonicalLabel = identityById.get(canonicalId)?.canonical_label ?? aliasLabelsById.get(canonicalId)
    return canonicalLabel
      ? { key: `refdata:${canonicalId}`, canonicalId, name: canonicalLabel }
      : { key: `name:${normalized}`, canonicalId: undefined, name: canonical }
  }

  const employerByName = new Map<string, EmployerRecord>()
  const employerNamesByKey = new Map<string, Set<string>>()
  const employerCanonicalIdsByName = new Map<string, Set<number>>()
  const unresolvedEmployerNames = new Set<string>()
  for (const employer of [...employers].sort((a, b) => (b.jobs_seen ?? 0) - (a.jobs_seen ?? 0))) {
    const resolved = identity(employer.company_name, employer)
    const key = resolved.key
    if (!key) continue
    const employerKey = nameKey(employer.company_name)
    if (resolved.canonicalId) {
      const ids = employerCanonicalIdsByName.get(employerKey) ?? new Set<number>()
      ids.add(resolved.canonicalId)
      employerCanonicalIdsByName.set(employerKey, ids)
    } else {
      unresolvedEmployerNames.add(employerKey)
    }
    const names = employerNamesByKey.get(key) ?? new Set<string>()
    names.add(employer.company_name)
    employerNamesByKey.set(key, names)
    const previous = employerByName.get(key)
    if (!previous) {
      employerByName.set(key, employer)
      continue
    }
    const merged = { ...employer, ...previous } as EmployerRecord
    for (const field of Object.keys(employer) as (keyof EmployerRecord)[]) {
      if (merged[field] == null) merged[field] = employer[field] as never
    }
    merged.cities = [...new Set([...(previous.cities ?? []), ...(employer.cities ?? [])])]
    merged.sources = [...new Set([...(previous.sources ?? []), ...(employer.sources ?? [])])]
    employerByName.set(key, merged)
  }
  const companyMap = new Map<string, {
    name: string
    canonicalId?: number
    aliases: Set<string>
    jobs: Job[]
    locations: Set<string>
    countries: Set<string>
    jobTitles: Set<string>
    industries: Set<string>
    jobTypes: Set<string>
    sources: Set<string>
    remoteCount: number
    onsiteCount: number
    salaries: { min: number; max: number; currency: string }[]
    techSkills: Map<string, number>
    domainSkills: Map<string, number>
    latestDate: string | null
    website: string | null
    description: string | null
  }>()

  for (const job of jobs) {
    const companyName = job.company.trim()
    if (!companyName) continue

    const employerName = nameKey(companyName)
    const employerIds = unresolvedEmployerNames.has(employerName)
      ? []
      : employerCanonicalIdsByName.get(employerName) ?? []
    const resolved = identity(companyName, { company_url: job.companyUrl }, employerIds)
    let entry = companyMap.get(resolved.key)
    if (!entry) {
      entry = {
        name: resolved.name,
        canonicalId: resolved.canonicalId,
        aliases: new Set(),
        jobs: [],
        locations: new Set(),
        countries: new Set(),
        jobTitles: new Set(),
        industries: new Set(),
        jobTypes: new Set(),
        sources: new Set(),
        remoteCount: 0,
        onsiteCount: 0,
        salaries: [],
        techSkills: new Map(),
        domainSkills: new Map(),
        latestDate: null,
        website: null,
        description: null,
      }
      companyMap.set(resolved.key, entry)
    }

    entry.aliases.add(companyName)
    entry.jobs.push(job)

    if (job.city) {
      const city = normalizeCity(job.city)
      if (city) entry.locations.add(city)
    }
    if (job.country) {
      const normalized = normalizeCountry(job.country)
      if (normalized) entry.countries.add(normalized)
    }
    const jobTitles = job.titles?.length ? job.titles : job.title ? [job.title] : []
    for (const jobTitle of jobTitles) {
      if (jobTitle) entry.jobTitles.add(jobTitle)
    }
    const jobIndustries = job.industries?.length ? job.industries : job.industry ? [job.industry] : []
    for (const jobIndustry of jobIndustries) {
      if (jobIndustry) entry.industries.add(jobIndustry)
    }
    if (job.jobType) entry.jobTypes.add(job.jobType)
    if (job.source) entry.sources.add(job.source)
    entry.website ??= job.companyUrl ?? null
    entry.description ??= job.companyDescription ?? null

    if (job.isRemote === true) entry.remoteCount++
    else if (job.isRemote === false) entry.onsiteCount++

    if (job.minSalary && job.maxSalary && job.currency) {
      entry.salaries.push({ min: job.minSalary, max: job.maxSalary, currency: job.currency })
    }

    for (const skill of job.techSkills) {
      entry.techSkills.set(skill, (entry.techSkills.get(skill) || 0) + 1)
    }
    for (const skill of job.domainSkills) {
      entry.domainSkills.set(skill, (entry.domainSkills.get(skill) || 0) + 1)
    }

    if (job.postingDate) {
      if (!entry.latestDate || job.postingDate > entry.latestDate) {
        entry.latestDate = job.postingDate
      }
    }
  }

  const companies: CompanyInfo[] = []

  for (const [key, data] of companyMap) {
    let avgMinSalary: number | null = null
    let avgMaxSalary: number | null = null
    let salaryCurrency: string | null = null

    if (data.salaries.length > 0) {
      const firstCurrency = data.salaries[0].currency
      const sameCurrency = data.salaries.every(s => s.currency === firstCurrency)
      
      if (sameCurrency) {
        avgMinSalary = data.salaries.reduce((sum, s) => sum + s.min, 0) / data.salaries.length
        avgMaxSalary = data.salaries.reduce((sum, s) => sum + s.max, 0) / data.salaries.length
        salaryCurrency = firstCurrency
      }
    }

    const topTechSkills = [...data.techSkills.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([skill]) => skill)

    const topDomainSkills = [...data.domainSkills.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([skill]) => skill)

    const employer = employerByName.get(key)
    const employerAliases = employerNamesByKey.get(key) ?? []
    const mappedAliases = data.canonicalId == null ? [] : aliasesByCanonicalId.get(data.canonicalId) ?? []
    const employerCities = (employer?.cities ?? [])
      .map(city => normalizeCity(city))
      .filter((city): city is string => Boolean(city))
    companies.push({
      name: data.name,
      canonicalId: data.canonicalId,
      aliases: [...new Set([...data.aliases, ...employerAliases, ...mappedAliases])],
      jobCount: data.jobs.length,
      locations: [...new Set([...data.locations, ...employerCities])].sort(),
      countries: [...data.countries].sort(),
      jobTitles: [...data.jobTitles].sort(),
      industries: [...data.industries].sort(),
      jobTypes: [...data.jobTypes].sort(),
      remoteCount: data.remoteCount,
      onsiteCount: data.onsiteCount,
      avgMinSalary,
      avgMaxSalary,
      salaryCurrency,
      topTechSkills,
      topDomainSkills,
      latestPostingDate: data.latestDate,
      hasSalaryData: data.salaries.length > 0,
      sources: [...new Set([...data.sources, ...(employer?.sources ?? [])])].sort(),
      website: employer?.company_url || (employer?.domain ? `https://${employer.domain}` : null) || data.website,
      description: data.description,
      employer,
    })
  }

  const includedKeys = new Set(companyMap.keys())
  for (const [key, employer] of employerByName) {
    if (includedKeys.has(key)) continue
    const resolved = identity(employer.company_name)
    companies.push({
      name: resolved.name,
      canonicalId: resolved.canonicalId,
      aliases: [...new Set([
        ...(employerNamesByKey.get(key) ?? []),
        ...(resolved.canonicalId == null ? [] : aliasesByCanonicalId.get(resolved.canonicalId) ?? []),
      ])],
      jobCount: 0,
      locations: (employer.cities ?? [])
        .map(city => normalizeCity(city))
        .filter((city): city is string => Boolean(city)),
      countries: ['Saudi Arabia'],
      jobTitles: [],
      industries: employer.industry ? [normalizeIndustry(employer.industry)] : [],
      jobTypes: [],
      remoteCount: 0,
      onsiteCount: 0,
      avgMinSalary: null,
      avgMaxSalary: null,
      salaryCurrency: null,
      topTechSkills: [],
      topDomainSkills: [],
      latestPostingDate: null,
      hasSalaryData: false,
      sources: employer.sources ?? [],
      website: employer.company_url || (employer.domain ? `https://${employer.domain}` : null),
      description: null,
      employer,
    })
  }

  return companies.sort((a, b) => b.jobCount - a.jobCount)
}

const GCC_COUNTRIES = new Set(['Saudi Arabia', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain', 'Oman'])

/** Compact company location: country + city, country (many cities), or region. */
export const formatLocations = (company: CompanyInfo): string => {
  const countries = company.countries
  const cities = company.locations
  if (countries.length === 0) return cities[0] ?? '—'

  if (countries.length > 1) {
    return countries.every(country => GCC_COUNTRIES.has(country)) ? 'GCC' : 'Multiple regions'
  }

  const country = countries[0]
  if (cities.length === 0) return country
  return cities.length === 1 ? `${country} · ${cities[0]}` : country
}

export const topJobTitles = (jobs: Job[], limit = 5): string[] => {
  const counts = new Map<string, number>()
  for (const job of jobs) {
    if (job.title) {
      counts.set(job.title, (counts.get(job.title) ?? 0) + 1)
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([title]) => title)
}

export const filterCompanies = (companies: CompanyInfo[], filters: CompanyFilters): CompanyInfo[] => {
  return companies.filter(company => {
    if (filters.search) {
      const query = filters.search.toLowerCase()
      const matchesSearch = 
        company.name.toLowerCase().includes(query) ||
        company.industries.some(i => i.toLowerCase().includes(query)) ||
        company.locations.some(l => l.toLowerCase().includes(query)) ||
        company.jobTitles.some(t => t.toLowerCase().includes(query)) ||
        company.topTechSkills.some(s => s.toLowerCase().includes(query))
      if (!matchesSearch) return false
    }

    if (filters.industry !== 'All industries') {
      if (!company.industries.includes(filters.industry)) return false
    }

    if (filters.country !== 'All countries') {
      if (!company.countries.includes(filters.country)) return false
    }

    if (filters.city !== 'All cities') {
      const cityQuery = filters.city.toLowerCase()
      if (!company.locations.some(l => l.toLowerCase().includes(cityQuery))) return false
    }

    if (filters.jobTitle !== 'All titles') {
      if (!company.jobTitles.includes(filters.jobTitle)) return false
    }

    if (filters.jobType !== 'All types') {
      if (!company.jobTypes.includes(filters.jobType)) return false
    }

    return true
  })
}

export const deriveFilterOptions = (companies: CompanyInfo[]) => ({
  industries: ['All industries', ...new Set(companies.flatMap(c => c.industries))].sort(),
  countries: ['All countries', ...new Set(companies.flatMap(c => c.countries))].sort(),
  cities: ['All cities', ...new Set(companies.flatMap(c => c.locations))].sort(),
  jobTitles: ['All titles', ...new Set(companies.flatMap(c => c.jobTitles))].sort(),
  jobTypes: ['All types', ...new Set(companies.flatMap(c => c.jobTypes))].sort(),
})
