export const splitValues = (value: string | null | undefined): string[] => {
  if (!value) return []
  const values = value
    .split(/[,|\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
  return Array.from(new Set(values))
}

const isAcronym = (word: string): boolean => /^[A-Z0-9][A-Z0-9/]*$/.test(word) && word === word.toUpperCase()

export const normalizeTitle = (value: string): string => {
  const words = value.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  return words
    .map((word) => (isAcronym(word) ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()))
    .join(' ')
}

export const normalizeIndustry = (value: string): string => {
  const words = value.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  return words
    .map((word) => (isAcronym(word) ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()))
    .join(' ')
}
