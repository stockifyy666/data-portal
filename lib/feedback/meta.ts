// Shared labels / colours for feedback categories and statuses (client + admin pages).

export type FeedbackStatus   = 'new' | 'read' | 'resolved'
export type FeedbackCategory = 'bug' | 'data' | 'idea' | 'other'

export const CATEGORY_META: Record<FeedbackCategory, { label: string; color: string }> = {
  bug:   { label: 'Bug',        color: '#dc2626' },
  data:  { label: 'Data issue', color: '#2563eb' },
  idea:  { label: 'Suggestion', color: '#d97706' },
  other: { label: 'Other',      color: '#7c3aed' },
}

// `client` = wording shown to the user who sent it; `admin` = wording in the admin panel
export const STATUS_META: Record<FeedbackStatus, { admin: string; client: string; color: string }> = {
  new:      { admin: 'New',      client: 'Received',  color: '#d97706' },
  read:     { admin: 'Read',     client: 'In review', color: '#2563eb' },
  resolved: { admin: 'Resolved', client: 'Resolved',  color: '#16a34a' },
}

export const fmtFeedbackDate = (s: string) => new Date(s).toLocaleString('en-PK', {
  timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
})
