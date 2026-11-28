export const splitValues = (value: string | null | undefined): string[] => {
  if (!value) return []
  const values = value
    .split(/[,|\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
  return Array.from(new Set(values))
}

const isAcronym = (word: string): boolean => /^[A-Z0-9][A-Z0-9/]*$/.test(word) && word === word.toUpperCase()

const TITLE_ALIASES: Record<string, string> = {
  sr: 'Senior',
  'sr.': 'Senior',
  sen: 'Senior',
  jr: 'Junior',
  'jr.': 'Junior',
  ml: 'Machine Learning',
  ai: 'Artificial Intelligence',
  mgr: 'Manager',
  dev: 'Developer',
  eng: 'Engineer',
  arch: 'Architect',
}

const titleWord = (word: string, keep: boolean): string => {
  if (keep) return word
  return isAcronym(word) ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

export const normalizeTitle = (value: string): string => {
  const words = value
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
  if (words.length === 0) return ''
  return words
    .map((word) => {
      const alias = TITLE_ALIASES[word.toLowerCase().replace(/[^a-z0-9/]/g, '')]
      return titleWord(alias ?? word, Boolean(alias))
    })
    .join(' ')
}

export const normalizeIndustry = (value: string): string => {
  const words = value.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  return words
    .map((word) => (isAcronym(word) ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()))
    .join(' ')
}

const CITY_ALIASES: Record<string, string> = {
  riyadh: 'Riyadh',
  riyad: 'Riyadh',
  الرياض: 'Riyadh',
  jeddah: 'Jeddah',
  jiddah: 'Jeddah',
  جدة: 'Jeddah',
  dammam: 'Dammam',
  'ad dammam': 'Dammam',
  'ad dammām': 'Dammam',
  الدمام: 'Dammam',
  khobar: 'Al Khobar',
  'al khobar': 'Al Khobar',
  'al-khobar': 'Al Khobar',
  الخبر: 'Al Khobar',
  dhahran: 'Dhahran',
  الظهران: 'Dhahran',
  jubail: 'Jubail',
  'al jubayl': 'Jubail',
  الجبيل: 'Jubail',
  makkah: 'Mecca',
  mecca: 'Mecca',
  مكة: 'Mecca',
  medina: 'Medina',
  madinah: 'Medina',
  'al madinah': 'Medina',
  'al madinah al munawwarah': 'Medina',
  المدينة: 'Medina',
  tabuk: 'Tabuk',
  tabūk: 'Tabuk',
  تبوك: 'Tabuk',
  abha: 'Abha',
  أبها: 'Abha',
  taif: 'Taif',
  yanbu: 'Yanbu',
  buraydah: 'Buraydah',
  'khamis mushait': 'Khamis Mushait',
  jazan: 'Jazan',
  jizan: 'Jazan',
  jīzān: 'Jazan',
  جازان: 'Jazan',
  'ras al khair': 'Ras Al Khair',
  'al hufūf': 'Al Hofuf',
  'al ahsa': 'Al Ahsa',
  'al kharj': 'Al Kharj',
  thuwal: 'Thuwal',
  rabigh: 'Rabigh',
  neom: 'NEOM',
  qatif: 'Qatif',
  dubai: 'Dubai',
  'abu dhabi': 'Abu Dhabi',
  sharjah: 'Sharjah',
  doha: 'Doha',
}

/** Display label: strip region/trademark noise, preserve brand casing and legal suffix. */
export const normalizeCompanyName = (value: string | null | undefined): string | null => {
  if (!value) return null
  const cleaned = value
    .trim()
    .replace(/[\u2122\u00ae\u00a9]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[.,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned || /[\u0600-\u06ff]/.test(cleaned)) return cleaned || null
  return cleaned
    .split(' ')
    .map((word) => {
      if (isAcronym(word) || /[A-Z]/.test(word.slice(1))) return word
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}

const COMPANY_SUFFIXES = /\b(?:llc|ltd|limited|inc|corp|corporation|co|company|group|wll|sjsc|ksa|saudi arabia)\b\.?/gi

/** Identity key: ignore legal suffixes so variants of the same company merge. */
export const companyNameKey = (value: string | null | undefined): string => {
  const label = normalizeCompanyName(value)
  if (!label) return ''
  return label.toLowerCase().replace(COMPANY_SUFFIXES, ' ').replace(/\s+/g, ' ').trim()
}

const CITY_JUNK = new Set(['none', 'n/a', 'na', 'null', 'remote', 'not mentioned', 'not specified', '-'])

export const normalizeCity = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim()
  if (!trimmed || CITY_JUNK.has(trimmed.toLowerCase())) return null
  const normalized = trimmed
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/^al[ -]/, 'al ')
  return CITY_ALIASES[normalized] ?? trimmed.replace(/\s+/g, ' ').trim()
}

/** Extract a recognizable city from a raw location string; regions/countries are ignored. */
export const cityFromLocation = (location: string | null | undefined): string | null => {
  if (!location) return null
  const parts = location.split(',').map((part) => part.trim()).filter(Boolean)
  for (const part of parts) {
    const city = normalizeCity(part)
    if (city && CITY_ALIASES[part.toLowerCase().replace(/\s+/g, ' ').trim()]) return city
  }
  const first = parts[0]?.toLowerCase().replace(/\s+/g, ' ').trim() ?? ''
  const match = Object.keys(CITY_ALIASES)
    .sort((a, b) => b.length - a.length)
    .find((alias) => first === alias || first.startsWith(`${alias} `))
  return match ? CITY_ALIASES[match] : null
}
