'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import Sidebar from '@/components/Sidebar'

export default function CommunityManagePage() {
  const { id } = useParams()
  const router = useRouter()
  const [community, setCommunity] = useState<any>(null)
  const [members, setMembers] = useState<any[]>([])
  const [announcements, setAnnouncements] = useState<any[]>([])
  const [userId, setUserId] = useState('')
  const [tab, setTab] = useState<'announcements' | 'members'>('announcements')
  const [loading, setLoading] = useState(true)

  // Announcement form
  const [annTitle, setAnnTitle] = useState('')
  const [annContent, setAnnContent] = useState('')
  const [annExpiry, setAnnExpiry] = useState('')
  const [savingAnn, setSavingAnn] = useState(false)

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUserId(user.id)

      const { data: comm } = await supabase.from('communities').select('*').eq('id', id).single()
      setCommunity(comm)

      // Check admin
      const { data: myRole } = await supabase.from('community_members')
        .select('role').eq('community_id', id).eq('profile_id', user.id).single()
      if (myRole?.role !== 'admin') { router.push(`/communities/${id}`); return }

      const { data: mems } = await supabase.from('community_members')
        .select('*, profiles(full_name, email, roll_number, departments(name))')
        .eq('community_id', id)
      setMembers(mems || [])

      const { data: anns } = await supabase.from('announcements')
        .select('*').eq('community_id', id).order('created_at', { ascending: false })
      setAnnouncements(anns || [])

      setLoading(false)
    }
    load()
  }, [id])

  const request = async (url: string, method: string, body?: unknown) => {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Request failed.')
    return data
  }

  const handleCreateAnnouncement = async () => {
    setSavingAnn(true)
    try {
      const data = await request(`/api/communities/${id}/announcements`, 'POST', {
        title: annTitle,
        content: annContent,
        expiresAt: annExpiry,
      })
      if (data.announcement) setAnnouncements(prev => [data.announcement, ...prev])
      setAnnTitle(''); setAnnContent(''); setAnnExpiry('')
    } catch (e: any) {
      alert(e.message)
    } finally {
      setSavingAnn(false)
    }
  }

  const handleUnpin = async (annId: string) => {
    try {
      await request(`/api/communities/${id}/announcements/${annId}`, 'PATCH', { is_pinned: false })
      setAnnouncements(prev => prev.filter(a => a.id !== annId))
    } catch (e: any) {
      alert(e.message)
    }
  }

  const handleDeleteAnn = async (annId: string) => {
    try {
      await request(`/api/communities/${id}/announcements/${annId}`, 'DELETE')
      setAnnouncements(prev => prev.filter(a => a.id !== annId))
    } catch (e: any) {
      alert(e.message)
    }
  }

  const handleChangeRole = async (profileId: string, role: 'admin' | 'member') => {
    try {
      await request(`/api/communities/${id}/members/${profileId}`, 'PATCH', { role })
      setMembers(prev => prev.map(m => m.profile_id === profileId ? { ...m, role } : m))
    } catch (e: any) {
      alert(e.message)
    }
  }

  const handleRemove = async (profileId: string) => {
    try {
      await request(`/api/communities/${id}/members/${profileId}`, 'DELETE')
      setMembers(prev => prev.filter(m => m.profile_id !== profileId))
    } catch (e: any) {
      alert(e.message)
    }
  }

  if (loading) return (
    <div className="page-wrapper"><Sidebar />
      <main className="main-content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}><div className="spinner" /></main>
    </div>
  )

  return (
    <div className="page-wrapper">
      <Sidebar />
      <main className="main-content">
        <div className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h1 className="page-title">Manage · {community?.name}</h1>
            <p className="page-subtitle">Community admin panel</p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Link href={`/communities/${id}/scout`} className="btn btn-primary">🔍 Scout Members</Link>
            <Link href={`/communities/${id}/events/create`} className="btn btn-ghost">+ Create Event</Link>
            <Link href={`/communities/${id}`} className="btn btn-ghost">← Back</Link>
          </div>
        </div>

        <div className="tabs">
          <button className={`tab ${tab === 'announcements' ? 'active' : ''}`} onClick={() => setTab('announcements')}>
            Announcements ({announcements.length})
          </button>
          <button className={`tab ${tab === 'members' ? 'active' : ''}`} onClick={() => setTab('members')}>
            Members ({members.length})
          </button>
        </div>

        {tab === 'announcements' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            {/* Create announcement */}
            <div>
              <h3 style={{ marginBottom: '14px', fontSize: '13px', color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                New Announcement
              </h3>
              <div className="card">
                <div className="input-group">
                  <label className="input-label">Title *</label>
                  <input className="input" placeholder="Announcement title" value={annTitle} onChange={e => setAnnTitle(e.target.value)} />
                </div>
                <div className="input-group">
                  <label className="input-label">Content *</label>
                  <textarea className="input" placeholder="Write your announcement..." value={annContent} onChange={e => setAnnContent(e.target.value)} style={{ minHeight: '100px' }} />
                </div>
                <div className="input-group" style={{ marginBottom: '16px' }}>
                  <label className="input-label">Expires On <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(optional)</span></label>
                  <input type="date" className="input" value={annExpiry} onChange={e => setAnnExpiry(e.target.value)} />
                </div>
                <button className="btn btn-primary" onClick={handleCreateAnnouncement} disabled={savingAnn} style={{ width: '100%', justifyContent: 'center' }}>
                  {savingAnn ? 'Posting...' : 'Post Announcement'}
                </button>
              </div>
            </div>

            {/* Existing announcements */}
            <div>
              <h3 style={{ marginBottom: '14px', fontSize: '13px', color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Active Announcements
              </h3>
              {announcements.length === 0 ? (
                <div className="empty-state" style={{ padding: '32px' }}><div className="empty-title">No announcements yet</div></div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {announcements.map(ann => (
                    <div key={ann.id} className="card" style={{ padding: '14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <div style={{ fontSize: '13px', fontWeight: '600' }}>{ann.title}</div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button className="btn btn-ghost btn-sm" onClick={() => handleUnpin(ann.id)} style={{ padding: '3px 8px', fontSize: '11px' }}>Unpin</button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDeleteAnn(ann.id)} style={{ padding: '3px 8px', fontSize: '11px' }}>Delete</button>
                        </div>
                      </div>
                      <p style={{ fontSize: '12px', color: 'var(--text-3)' }}>{ann.content?.slice(0, 80)}...</p>
                      {ann.expires_at && <div style={{ fontSize: '11px', color: 'var(--yellow)', marginTop: '6px' }}>Expires {new Date(ann.expires_at).toLocaleDateString()}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'members' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {members.map(m => (
              <div key={m.profile_id} className="card" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: '500' }}>{m.profiles?.full_name}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-3)' }}>{m.profiles?.email} · {m.profiles?.departments?.name}</div>
                </div>
                <span className={`badge ${m.role === 'admin' ? 'badge-purple' : 'badge-gray'}`} style={{ fontSize: '10px' }}>
                  {m.role}
                </span>
                {m.profile_id !== userId && (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {m.role === 'member' ? (
                      <button className="btn btn-ghost btn-sm" onClick={() => handleChangeRole(m.profile_id, 'admin')} style={{ fontSize: '11px' }}>Make Admin</button>
                    ) : (
                      <button className="btn btn-ghost btn-sm" onClick={() => handleChangeRole(m.profile_id, 'member')} style={{ fontSize: '11px' }}>Demote</button>
                    )}
                    <button className="btn btn-danger btn-sm" onClick={() => handleRemove(m.profile_id)} style={{ fontSize: '11px' }}>Remove</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}