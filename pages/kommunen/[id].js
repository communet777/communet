import Pfeil from '../../components/Pfeil'
import Link from'next/link'
import Icon from'../../components/Icon'
import{useRouter}from'next/router'
import dynamic from'next/dynamic'
import Nav from'../../components/Nav'
import{useLang}from'../../lib/LanguageContext'
import{useCatalog}from'../../lib/catalog'
import{getStatusInfo,getBesucher,LAND_EN}from'../../data/communities'
import{getTypBadge}from'../../lib/typBadge'
import{useFarmLinks}from'../../lib/links'
import{ICONS}from'../../lib/typIcons'
import{FARM_COLOR}from'../../lib/typColors'
import TypIcon from'../../components/TypIcon'
import{getTypBg}from'../../lib/typColors'
import{getCommunityImage}from'../../lib/communityImages'
import styles from'../../styles/KommuneProfil.module.css'

const MiniMap=dynamic(()=>import('../../components/MiniMap'),{ssr:false,loading:()=><div className={styles.mapPlaceholder}><Icon name="karte" size={36}/></div>})

export default function KommuneProfil(){
const[COMMUNITIES,catalogLoaded]=useCatalog()
const router=useRouter()
const{t,lang}=useLang()
const{id}=router.query
const{byCommunity}=useFarmLinks()
const k=COMMUNITIES.find(c=>c.id===parseInt(id))
if(!k&&(!catalogLoaded||!router.isReady))return<div><Nav/></div>
if(!k)return<div><Nav/><div style={{padding:48,textAlign:'center',color:'var(--muted)'}}>— <Link href="/kommunen"style={{color:'var(--g)'}}><Pfeil r="links"/> {t('profile_back')}</Link></div></div>
const status=getStatusInfo(k.status)
const besucher=getBesucher(k.besucher||'unbekannt')
const isActive=k.status==='aktiv'
const isSetup=k.status==='einrichtung'
const isInactive=k.status==='nicht-registriert'
const foto=getCommunityImage(k.id)
const hoflaeden=byCommunity[k.id]||[]
return(
<div>
<Nav/>
<div className={styles.banner}style={{opacity:isInactive?0.7:1}}>
<div className={styles.bannerPattern}/>
<div className={styles.avatar}style={{background:getTypBg(k.typ)}}>{foto?<img src={foto.src} alt={k.name} className={styles.avatarFoto}/>:<TypIcon typ={k.typ}size={60}/>}</div>
<div className={styles.statusBadge}style={{background:status.bg,color:status.color}}>
{isActive?`🟢 ${t('status_active')}`:isSetup?`🟡`:` ⚫ ${t('status_inactive')}`}
</div>
</div>
<div className={styles.profileHeader}>
<div>
<h1 className={styles.name}>{k.name}</h1>
<div className={styles.meta}>
<span className={`badge ${getTypBadge(k.typ)}`}>{k.typ}</span>
<span className={styles.loc}><Icon name="standort"/> {k.ort}{k.region?`, ${k.region}`:''} · {k.land}</span>
{k.jahr&&<span className={styles.founded}>{t('profile_since')} {k.jahr}</span>}
</div>
{foto&&<a href={foto.page} target="_blank" rel="noopener noreferrer" className={styles.fotoCredit}>Foto: {foto.autor} · {foto.lizenz} · Wikimedia Commons</a>}
</div>
<div className={styles.actions}style={{display:'flex',alignItems:'center',gap:12}}>
{isActive&&<><button className="btn-secondary">✉️ {t('profile_contact')}</button><button className="btn-primary">{t('profile_contact')}</button></>}
{isSetup&&<div className={styles.setupNotice}>🟡 {t('profile_setup')}</div>}
{isInactive&&<button className={styles.inviteBtn}>✉️ {t('profile_invite')}</button>}
</div>
</div>

{isInactive&&<div className={styles.inactiveBanner}><span>⚫</span><div>{t('profile_inactive_banner')}</div><button className={styles.inviteBtn}>{t('profile_invite')}</button></div>}

<div className={styles.statsRow}>
<div className={styles.statCell}><div className={styles.statN}>{k.members??'—'}</div><div className={styles.statL}>{t('profile_members')}</div></div>
<div className={styles.statCell}><div className={styles.statN}>{k.jahr??'—'}</div><div className={styles.statL}>{t('profile_since')}</div></div>
<div className={styles.statCell}><div className={styles.statN}>{isActive?k.angebote:'—'}</div><div className={styles.statL}>{t('nav_offers')}</div></div>
<div className={styles.statCell}>
<div className={styles.statN}style={{fontSize:18}}>{besucher.icon}</div>
<div className={styles.statL}>{lang==='en'?'Visitors':'Besucher'}</div>
</div>
</div>

<div className={styles.content}>
<div className={styles.main}>
<div className={styles.section}>
<div className={styles.sectionTitle}>{t('profile_about')}</div>
<p className={styles.desc}>{lang==='en'?(k.beschreibung_en||k.beschreibung):k.beschreibung}</p>
</div>

<div className={styles.section}>
<div className={styles.sectionTitle}>{lang==='en'?'Visitors':'Besucher'}</div>
<div className={styles.besucherBadge}style={{background:besucher.bg,borderColor:besucher.color}}>
<span style={{fontSize:20}}>{besucher.icon}</span>
<div>
<div style={{fontSize:13,fontWeight:500,color:besucher.color}}>{lang==='en'?besucher.label_en:besucher.label}</div>
</div>
</div>
</div>

{hoflaeden.length>0&&<div className={styles.section}>
<div className={styles.sectionTitle}>{lang==='en'?'Farm shop':'Hofladen'}</div>
<div style={{display:'flex',flexDirection:'column',gap:8}}>
{hoflaeden.map(h=>(
<Link key={h.farm_id}href={`/hoflaeden/${encodeURIComponent(h.farm_id)}`}style={{display:'flex',alignItems:'center',gap:10,padding:'10px 12px',borderRadius:10,border:'.5px solid var(--border)',background:'var(--surface)',textDecoration:'none',color:'var(--text)',fontSize:13}}>
<TypIcon src={ICONS.korb}size={16}badge bg={FARM_COLOR}/>
<span style={{flex:1}}>{h.farm_name||(lang==='en'?'Farm shop':'Hofladen')}</span>
<span style={{color:'var(--g)',fontSize:12}}>{lang==='en'?'Open farm shop':'Zum Hofladen'} <Pfeil/></span>
</Link>
))}
</div>
</div>}

<div className={styles.section}>
<div className={styles.sectionTitle}>{t('profile_values')}</div>
<div className={styles.tags}>{k.tags.map(tag=><span key={tag}className={styles.tag}>{tag}</span>)}</div>
</div>

{isInactive&&<div className={styles.section}>
<div className={styles.sectionTitle}>{t('profile_offers')}</div>
<div className={styles.lockedBox}><div className={styles.lockedIcon}>🔒</div><div className={styles.lockedText}>{lang==='en'?'Offers are only visible for active community members.':'Angebote sind nur bei aktiven Kommunenmitgliedern sichtbar.'}<br/><button className={styles.inviteBtn}style={{marginTop:10}}>{t('profile_invite')}</button></div></div>
</div>}
</div>

<div className={styles.sidebar}>
<div className={styles.sideCard}>
{isActive&&<><div className={styles.sideTitle}>✉️ {t('profile_contact')}</div><button className="btn-primary"style={{width:'100%'}}>{t('profile_contact')}</button></>}
{isSetup&&<div className={styles.sideTitle}>🟡 {t('profile_setup')}</div>}
{isInactive&&<>
<div className={styles.sideTitle}>⚫ {t('status_inactive')}</div>
<p style={{fontSize:12,color:'var(--muted)',marginBottom:12,lineHeight:1.6}}>{t('profile_inactive_banner')}</p>
<button className={styles.inviteBtn}style={{width:'100%'}}>✉️ {t('profile_invite')}</button>
{k.website&&<a href={k.website}target="_blank"rel="noopener noreferrer"style={{display:'block',textAlign:'center',marginTop:10,fontSize:12,color:'var(--g)'}}>&#128279; {t('profile_direct')}</a>}
</>}
</div>

<div className={styles.sideCard}>
<div className={styles.sideTitle}>{lang==='en'?'🧳 Visitors':'🧳 Besucher'}</div>
<div style={{display:'flex',alignItems:'center',gap:8,padding:'8px 10px',borderRadius:8,background:besucher.bg,border:`0.5px solid ${besucher.color}22`}}>
<span style={{fontSize:18}}>{besucher.icon}</span>
<span style={{fontSize:12,color:besucher.color,fontWeight:500}}>{lang==='en'?besucher.label_en:besucher.label}</span>
</div>
{k.website&&<a href={k.website}target="_blank"rel="noopener noreferrer"style={{display:'block',textAlign:'center',marginTop:8,fontSize:12,color:'var(--g)'}}>&#128279; {lang==='en'?'Visit website':'Zur Website'}</a>}
</div>

{/* Mini-Karte */}
<div className={styles.sideCard}>
<div className={styles.sideTitle}><Icon name="standort"/> {t('profile_location')}</div>
{k.lat&&k.lon
?<MiniMap lat={k.lat} lon={k.lon} name={k.name}/>
:<div className={styles.mapPlaceholder} style={{fontSize:13,color:'var(--muted)',padding:'16px 0'}}><Icon name="standort"/> {k.ort}{k.region?`, ${k.region}`:''}</div>
}
<div style={{marginTop:8,fontSize:12,color:'var(--muted)'}}>{k.ort}{k.region?`, ${k.region}`:''}<br/>{k.land}</div>
</div>
</div>
</div>
</div>
)
}
