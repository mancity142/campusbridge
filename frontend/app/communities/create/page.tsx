'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { validateCommunityInput } from '@/lib/validation'
import Sidebar from '@/components/Sidebar'

const CATEGORIES = ['Technical', 'Cultural', 'Sports', 'Social', 'Professional']

export default function CreateCommunityPage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async () => {
    const check = validateCommunityInput({ name, description, category })
    if (!check.value) { setError(check.error || 'Invalid input.'); return }
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/communities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, category }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to create community')

      router.push('/communities')
    } catch (e: any) {
      setError(e.message || 'Failed to create community')
      setSaving(false)
    }
  }

  return (
    <div className="page-wrapper">
      <Sidebar />
      <main className="main-content">
        <div className="page-header">
          <h1 className="page-title">Create Community</h1>
          <p className="page-subtitle">Your request will be reviewed by the system admin</p>
        </div>

        <div style={{ maxWidth: '520px' }}>
          <div className="card" style={{ marginBottom: '16px' }}>
            <div className="input-group">
              <label className="input-label">Community Name *</label>
              <input className="input" placeholder="e.g. IEDC AISAT, IEEE SB, Drama Club" value={name} onChange={e => setName(e.target.value)} />
            </div>

            <div className="input-group">
              <label className="input-label">Category *</label>
              <select className="input" value={category} onChange={e => setCategory(e.target.value)}>
                <option value="">Select category</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Description <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(optional)</span></label>
              <textarea
                className="input"
                placeholder="What is this community about?"
                value={description}
                onChange={e => setDescription(e.target.value)}
                style={{ minHeight: '100px' }}
              />
            </div>
          </div>

          <div className="card" style={{ marginBottom: '20px', background: 'var(--yellow-glow)', borderColor: '#f5c54220' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-2)', lineHeight: '1.6' }}>
              ⚠️ Your community request will be sent to the system admin for approval. You'll be notified once it's approved or rejected. You'll automatically become the community admin after approval.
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
              {saving ? <><div className="spinner" style={{ width: '14px', height: '14px' }} /> Submitting...</> : 'Submit for Approval'}
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
