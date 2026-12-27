export type Locale = 'en' | 'ru' | 'es'

export type CvBlock =
  | { id: string; type: 'paragraph'; text: string }
  | { id: string; type: 'list'; items: string[] }
  | { id: string; type: 'subheading'; level: 3 | 4; text: string }

export interface CvSection {
  id: string
  title: string
  blocks: CvBlock[]
}

export interface CvLocaleProjection {
  locale: Locale
  name: string
  role: string
  headline?: string
  headerLines: string[]
  sections: CvSection[]
}

export type CvDocument = CvLocaleProjection

export type PortfolioBlock =
  | { id: string; type: 'hero'; title: string; summary: string; role?: string; assetId?: string; alt?: string }
  | { id: string; type: 'richText'; heading?: string; text: string }
  | { id: string; type: 'gallery'; heading?: string; images: Array<{ assetId: string; alt: string; caption?: string }> }
  | { id: string; type: 'featureList'; heading?: string; items: Array<{ title: string; description?: string }> }
  | { id: string; type: 'steps'; heading?: string; items: Array<{ title: string; description?: string }> }
  | { id: string; type: 'quote'; text: string; attribution?: string }
  | { id: string; type: 'metrics'; heading?: string; items: Array<{ value: string; label: string; detail?: string }> }
  | { id: string; type: 'callToAction'; heading: string; text: string; linkLabel: string; url: string }

export interface PortfolioLocaleContent {
  title: string
  description: string
  role: string
  blocks: PortfolioBlock[]
}

export interface PortfolioPage {
  schemaVersion: 1
  id: string
  slug: string
  locales: Record<Locale, PortfolioLocaleContent | null>
  published: boolean
  sortOrder: number
  canonicalSlug: string
}

export interface PortfolioPageSummary {
  id: string
  slug: string
  title: string
  description: string
  role: string
  sortOrder: number
  updatedAt: string
  revision: number
  published: boolean
  locales: Locale[]
}

export interface Recommendation {
  id: string
  authorName: string
  authorRole: string | null
  text: string
  locale: Locale
  linkedinUrl: string
  date: string | null
  visible: boolean
  sortOrder: number
  updatedAt: string
  revision: number
}
