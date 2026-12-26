import Pfeil from '../../components/Pfeil'
import{useRouter}from'next/router'
import Icon from'../../components/Icon'
import{useState,useEffect}from'react'
import Link from'next/link'
import dynamic from'next/dynamic'
import Nav from'../../components/Nav'
import TypIcon from'../../components/TypIcon'
import FarmCommunityLink from'../../components/FarmCommunityLink'
import{ICONS}from'../../lib/typIcons'
import{useLang}from'../../lib/LanguageContext'
import{useAuth}from'../../lib/AuthContext'
import{supabase}from'../../lib/supabase'
import{normalizeFarmShopFr,normalizeFarmShopOsm}from'../../lib/water'
import styles from'../../styles/KommuneProfil.module.css'
import supplyStyles from'../../styles/Karte.module.css'
const MiniMap=dynamic(()=>import('../../components/MiniMap'),{ssr:false,loading:()=><div className={styles.mapPlaceholder}><Icon name="karte" size={36}/></div>})

export default function HofladenProfil(){
const router=useRouter()
const{t}=useLang()
const{user}=useAuth()
const{id}=router.query
const[hof,setHof]=useState(null)
const[loading,setLoading]=useState(true)
const[deadWeb,setDeadWeb]=useState(null)

// Qualitätsprüfung: nachweislich tote Website (Domain weg, geparkt, Seite gelöscht) nicht verlinken
useEffect(()=>{
if(!user||!id)return
supabase.from('farm_quality').select('website_url,website_status,website_http,details').eq('farm_id',id).maybeSingle()
.then(({data:q})=>{
if(!q)return
const dead=q.website_status==='geparkt'||(q.website_status==='tot'&&(q.website_http===404||q.website_http===410||q.details?.website_error==='ConnectionError'))
if(dead)setDeadWeb(q.website_url)
})
},[user,id])

useEffect(()=>{
if(!user||!id)return
const isOsm=typeof id==='string'&&id.startsWith('osm_')
if(isOsm){
supabase.from('farm_shops_osm').select('*').eq('osm_id',id.slice(4)).single()
.then(({data})=>{ setHof(data?normalizeFarmShopOsm(data):null); setLoading(false) })
return
}
const isFr=typeof id==='string'&&id.startsWith('fr_')
if(isFr){
supabase.from('farm_shops_fr').select('*').eq('numero_bio',id.slice(3)).single()
.then(({data})=>{
setHof(data?normalizeFarmShopFr(data):null)
setLoading(false)
})
}else{
supabase.from('farm_shops').select('*').eq('id',id).single()
.then(({data})=>{ setHof(data); setLoading(false) })
}
},[user,id])

if(!user){
return(
<div className={supplyStyles.page}>
<Nav/>
<div style={{flex:1,display:'flex',alignItems:'center',justifyContent:'center',flexDirection:'column',gap:14,padding:24,textAlign:'center'}}>
<div style={{fontSize:40}}>🔒</div>
<h1 style={{fontFamily:'Georgia,serif',fontWeight:400,fontSize:22,margin:0}}>{t('supply_locked_title')}</h1>
<p style={{color:'var(--muted)',maxWidth:420,margin:0}}>{t('supply_locked_desc')}</p>
<Link href="/auth/login"className={supplyStyles.popupBtn}style={{padding:'10px 28px',display:'inline-block'}}>{t('supply_login_cta')} <Pfeil/></Link>
</div>
</div>
)
}

if(!loading&&!hof){
return(
<div>
<Nav/>
<div style={{padding:48,textAlign:'center',color:'var(--muted)'}}>{t('hof_not_found')} — <Link href="/versorgung"style={{color:'var(--g)'}}><Pfeil r="links"/> {t('hof_back')}</Link></div>
</div>
)
}

if(loading){
return(
<div>
<Nav/>
<div style={{padding:48,textAlign:'center',color:'var(--muted)'}}>…</div>
</div>
)
}

const host=u=>{try{return new URL(/^https?:/i.test(u)?u:'http://'+u).hostname.replace(/^www\./,'').toLowerCase()}catch{return u}}
const webOk=!!hof.website&&!(deadWeb&&host(deadWeb)===host(hof.website))
const addr=[hof.strasse,[hof.plz,hof.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ')

return(
<div>
<Nav/>
<div className={styles.banner}>
<div className={styles.avatar}><TypIcon src={ICONS.korb} size={64}/></div>
</div>
<div className={styles.profileHeader}>
<div>
<h1 className={styles.name}>{hof.name}</h1>
<div className={styles.meta}>
{hof.bio_verband&&<span className="badge">{hof.bio_verband}</span>}
<span className={styles.loc}><Icon name="standort"/> {hof.ort}{hof.ort&&hof.bundesland?' · ':''}{hof.bundesland}</span>
</div>
<FarmCommunityLink farmId={id} style={{marginTop:10,display:'inline-flex'}}/>
</div>
<Link href="/versorgung"className={styles.inviteBtn}><Pfeil r="links"/> {t('hof_back')}</Link>
</div>

<div className={styles.content}>
<div className={styles.main}>
<div className={styles.section}>
<div className={styles.sectionTitle}>{t('hof_address')}</div>
<p className={styles.desc}>{addr||'—'}</p>
</div>
{(hof.telefon||hof.email||webOk)&&
<div className={styles.section}>
<div className={styles.sectionTitle}>{t('hof_contact')}</div>
<div style={{display:'flex',flexDirection:'column',gap:8,fontSize:13}}>
{hof.telefon&&<a href={`tel:${hof.telefon}`}style={{color:'var(--g)'}}>📞 {hof.telefon}</a>}
{hof.email&&<a href={`mailto:${hof.email}`}style={{color:'var(--g)'}}>✉️ {hof.email}</a>}
{webOk&&<a href={hof.website}target="_blank"rel="noopener noreferrer"style={{color:'var(--g)'}}>🔗 {hof.website}</a>}
</div>
</div>
}
{hof.produits&&hof.produits.length>0&&
<div className={styles.section}>
<div className={styles.sectionTitle}>Sortiment</div>
<p className={styles.desc}>{hof.produits.join(' · ')}</p>
<p style={{fontSize:11,color:'var(--muted)',marginTop:-4}}>Automatisch aus der Website des Betriebs erkannt, ohne Gewähr</p>
</div>
}
{hof.oeffnungszeiten&&
<div className={styles.section}>
<div className={styles.sectionTitle}>Öffnungszeiten</div>
<p className={styles.desc}>{hof.oeffnungszeiten}</p>
</div>
}
{hof.hinweis&&
<div className={styles.section}>
<p style={{fontSize:11,color:'var(--muted)'}}>ℹ️ {hof.hinweis}</p>
</div>
}
{hof.quelle_url&&
<div className={styles.section}>
<a href={hof.quelle_url}target="_blank"rel="noopener noreferrer"style={{fontSize:11,color:'var(--muted)'}}>{t('hof_source')} <Pfeil r="extern"/></a>
</div>
}
</div>
<div className={styles.sidebar}>
<div className={styles.sideCard}>
<div className={styles.sideTitle}><Icon name="standort"/> {t('profile_location')}</div>
{hof.lat&&hof.lon
?<MiniMap lat={hof.lat} lon={hof.lon} name={hof.name}/>
:<div className={styles.mapPlaceholder}style={{fontSize:13,color:'var(--muted)',padding:'16px 0'}}><Icon name="standort"/> {hof.ort}</div>
}
<div style={{marginTop:8,fontSize:12,color:'var(--muted)'}}>{addr}</div>
</div>
</div>
</div>
</div>
)
}
