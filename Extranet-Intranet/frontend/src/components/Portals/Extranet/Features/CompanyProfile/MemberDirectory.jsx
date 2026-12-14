import { useEffect, useMemo, useState } from 'react'
import api from '../../../../../api/client'
import { useT } from '../../../../../i18n'
import { translateServer } from '../../../../../i18n/serverMessages'
import { SECTOR_LABELS, SECTOR_OPTIONS } from '../../../Shared/sectors'
import ProfileCard from './ProfileCard'
import { downloadProfilePdf } from './profilePdf'

/**
 * Member directory: verified companies that chose to share their one-page profile.
 * Only verified members (and Grupo Global staff) can open it.
 */
function MemberDirectory() {
  const t = useT()
  const [profiles, setProfiles] = useState(null)
  const [open, setOpen] = useState(null)
  const [search, setSearch] = useState('')
  const [sector, setSector] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    api.get('/organizations/directory')
      .then((response) => setProfiles(response.data.data || []))
      .catch((error) => { setProfiles([]); setNotice(error.response?.data?.message || 'Could not load the member directory.') })
  }, [])

  const shown = useMemo(() => (profiles || []).filter((profile) => {
    const text = `${profile.legal_name} ${profile.country} ${profile.settings?.summary || ''}`.toLowerCase()
    return (!search || text.includes(search.toLowerCase())) && (!sector || profile.sectors?.includes(sector))
  }), [profiles, search, sector])

  return (
    <section className="feature-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('NETWORK')}</div>
          <h1>{t('Member directory')}</h1>
          <p>{t('Verified Grupo Global members that share their company profile. Open a profile or download it as a PDF.')}</p>
        </div>
      </div>
      {notice && <div className="cp-notice" role="status"><span>{translateServer(notice)}</span></div>}

      <div className="cp-filters">
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search by name, country or description')} aria-label={t('Search')} />
        <select value={sector} onChange={(event) => setSector(event.target.value)} aria-label={t('Sectors')}>
          <option value="">{t('All sectors')}</option>
          {SECTOR_OPTIONS.map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
        </select>
      </div>

      {profiles && !shown.length && !notice && (
        <div className="feature-empty-state"><div className="empty-icon">◈</div><h3>{t('No shared profiles yet')}</h3><p>{t('Companies appear here when they choose to share their profile.')}</p></div>
      )}

      <div className="cp-grid">
        {shown.map((profile) => (
          <button type="button" key={profile.org_id} className="cp-tile" onClick={() => setOpen(profile)}>
            <strong>{profile.legal_name}</strong>
            <span>{profile.country}</span>
            {profile.settings?.summary && <p>{profile.settings.summary}</p>}
            <small>{profile.sectors?.map((code) => t(SECTOR_LABELS[code] || code)).join(' · ')}</small>
          </button>
        ))}
      </div>

      {open && (
        <div className="cp-modal" role="dialog" aria-modal="true" aria-label={open.legal_name} onClick={() => setOpen(null)}>
          <div className="cp-modal-body" onClick={(event) => event.stopPropagation()}>
            <ProfileCard profile={open} />
            <div className="cp-actions">
              <button type="button" className="primary-action" onClick={() => downloadProfilePdf(open).catch(() => setNotice('Could not create the PDF.'))}>{t('Download PDF')}</button>
              <button type="button" className="secondary-action" onClick={() => setOpen(null)}>{t('Close')}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

export default MemberDirectory
