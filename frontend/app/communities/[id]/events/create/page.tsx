'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { isValidUuid, validateEventInput } from '@/lib/validation'
import Sidebar from '@/components/Sidebar'

// Local lists to replace the deleted supabase.ts exports
const DISCOVER_CATEGORIES = ['Technical', 'Cultural', 'Sports', 'Social', 'Professional', 'Entrepreneurship', 'Leadership']
const EVENT_LEVELS = ['college', 'zonal', 'state', 'national', 'international']

export default function CreateEventPage() {
  const { id } = useParams()
  const communityId = Array.isArray(id) ? id[0] : (id || '')
  const router = useRouter()
  const [community, setCommunity] = useState<any>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [regDeadline, setRegDeadline] = useState('')
  const [venue, setVenue] = useState('')
  const [ktuCategory, setKtuCategory] = useState('')
  const [activityLevel, setActivityLevel] = useState('')
  const [suggestedPoints, setSuggestedPoints] = useState<number | ''>('')
  const [maxParticipants, setMaxParticipants] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      if (!isValidUuid(communityId)) return
      const { data: comm } = await supabase.from('communities').select('*').eq('id', communityId).single()
      setCommunity(comm)
    }
    load()
  }, [communityId])

  const handleSubmit = async () => {
    if (!isValidUuid(communityId)) { setError('Community id is not valid.'); return }
    const check = validateEventInput({
      title,
      description,
      eventDate,
      registrationDeadline: regDeadline,
      venue,
      ktuCategory,
      activityLevel,
      suggestedPoints,
      maxParticipants,
    })
    if (!check.value) { setError(check.error || 'Invalid input.'); return }
    setSaving(true)
    setError('')

    try {
      const res = await fetch(`/api/communities/${communityId}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          eventDate,
          registrationDeadline: regDeadline,
          venue,
          ktuCategory,
          activityLevel,
          suggestedPoints,
          maxParticipants,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to create event')

      router.push(`/communities/${communityId}`)
    } catch (e: any) {
      setError(e.message || 'Failed to create event')
      setSaving(false)
    }
  }

  return (
    <div className="page-wrapper">
      <Sidebar />
      <main className="main-content">
        <div className="page-header">
          <h1 className="page-title">Create Event</h1>
          <p className="page-subtitle">{community?.name}</p>
        </div>

        <div style={{ maxWidth: '560px' }}>
          <div className="card" style={{ marginBottom: '16px' }}>
            <h3 style={{ marginBottom: '16px', fontSize: '12px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Event Details</h3>
            <div className="input-group">
              <label className="input-label">Event Title *</label>
              <input className="input" placeholder="e.g. Web Dev Workshop" value={title} onChange={e => setTitle(e.target.value)} />
            </div>
            <div className="input-group">
              <label className="input-label">Description</label>
              <textarea className="input" placeholder="What's this event about?" value={description} onChange={e => setDescription(e.target.value)} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="input-group">
                <label className="input-label">Event Date *</label>
                <input type="datetime-local" className="input" value={eventDate} onChange={e => setEventDate(e.target.value)} />
              </div>
              <div className="input-group">
                <label className="input-label">Registration Deadline</label>
                <input type="datetime-local" className="input" value={regDeadline} onChange={e => setRegDeadline(e.target.value)} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Venue</label>
                <input className="input" placeholder="e.g. Seminar Hall" value={venue} onChange={e => setVenue(e.target.value)} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Max Participants</label>
                <input type="number" className="input" placeholder="Leave blank for unlimited" value={maxParticipants} onChange={e => setMaxParticipants(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="card" style={{ marginBottom: '20px' }}>
            <h3 style={{ marginBottom: '16px', fontSize: '12px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Event Categorization & Points</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="input-group">
                <label className="input-label">Event Category</label>
                <select className="input" value={ktuCategory} onChange={e => setKtuCategory(e.target.value)}>
                  <option value="">Select category</option>
                  {DISCOVER_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="input-group">
                <label className="input-label">Event Level</label>
                <select className="input" value={activityLevel} onChange={e => setActivityLevel(e.target.value)}>
                  <option value="">Select level</option>
                  {EVENT_LEVELS.map(l => <option key={l} value={l}>{l.charAt(0).toUpperCase() + l.slice(1)}</option>)}
                </select>
              </div>
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Suggested Activity Points</label>
              <input 
                type="number" 
                className="input" 
                placeholder="e.g. 15" 
                value={suggestedPoints} 
                onChange={e => setSuggestedPoints(e.target.value ? Number(e.target.value) : '')} 
              />
              <div style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '4px' }}>
                Students will see this as the estimated reward for attending.
              </div>
            </div>
          </div>

          {error && (
            <div style={{ background: 'var(--red-glow)', border: '1px solid #f8717120', borderRadius: 'var(--radius-sm)', padding: '10px 14px', fontSize: '13px', color: 'var(--red)', marginBottom: '16px' }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn btn-ghost" onClick={() => router.back()}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
              {saving ? <><div className="spinner" style={{ width: '14px', height: '14px' }} /> Creating...</> : 'Create Event'}
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
