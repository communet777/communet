import{useState,useEffect,useRef}from'react'
import OfferExtraFields,{EMPTY_EXTRA,extraFromOffer,extraToFields} from '../components/OfferExtraFields'
import Icon from'../components/Icon'
import Link from'next/link'
import Nav from'../components/Nav'
import BackToTop from'../components/BackToTop'
import{useAuth}from'../lib/AuthContext'
import MyStatusBadge,{statusColor}from'../components/MyStatusBadge'
import{loadMyInterest,sortMineFirst}from'../lib/myInterest'
import{supabase}from'../lib/supabase'
import{useActiveProfile}from'../lib/ActiveProfileContext'
import TypIcon from'../components/TypIcon'
import styles from'../styles/Angebote.module.css'

const OFFER_TYPES=['Workaway','Besuch','Langzeitaufenthalt','Workshop','Volontariat','Veranstaltung','Sonstiges']

function parseDate(val){
if(!val)return null
if(/^\d{4}-\d{2}-\d{2}$/.test(val))return val
const m=val.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
if(m)return`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`
return null
}

function haversine(lat1,lon1,lat2,lon2){
const R=6371
const dLat=(lat2-lat1)*Math.PI/180
const dLon=(lon2-lon1)*Math.PI/180
const a=Math.sin(dLat/2)**2+Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2
return R*2*Math.asin(Math.sqrt(a))
}

function OfferCard({o,href}){
return(
<Link href={href}style={{textDecoration:'none'}}>
<div className={styles.card}style={{cursor:'pointer',...(o.my_status!==undefined?{borderLeft:`4px solid ${statusColor(o.my_status)}`}:{})}}>
<div className={styles.cardTop}style={{flexWrap:'wrap'}}>
<MyStatusBadge status={o.my_status}/>
<span className={styles.typBadge}>{o.typ}</span>
{o.datum&&<span className={styles.dateBadge}>📅 {new Date(o.datum).toLocaleDateString('de-DE',{day:'2-digit',month:'short'})}{o.uhrzeit?' · '+o.uhrzeit.slice(0,5)+' Uhr':''}</span>}
{!o.datum&&o.von&&<span className={styles.dateBadge}>{new Date(o.von).toLocaleDateString('de-DE',{day:'2-digit',month:'short'})}{o.bis?' – '+new Date(o.bis).toLocaleDateString('de-DE',{day:'2-digit',month:'short'}):''}</span>}
</div>
<div className={styles.cardTitle}>{o.titel}</div>
{o.kommune_name&&<div className={styles.cardKommune}><TypIcon typ={o.kommune_typ}size={13}/> {o.kommune_name}</div>}
{o.ort&&<div className={styles.cardOrt}><Icon name="standort"/> {o.ort}</div>}
{o.beschreibung&&<p className={styles.cardDesc}>{o.beschreibung.slice(0,100)}{o.beschreibung.length>100?'…':''}</p>}
</div>
</Link>
)
}

const EXAMPLE_OFFERS=[
{id:'ex1',typ:'Workaway',titel:'Mithelfen auf unserem Permakultur-Hof',kommune_name:'Ökodorf Sieben Linden',ort:'Sachsen-Anhalt',beschreibung:'Wir suchen Menschen die uns bei der Ernte und im Gemüsegarten helfen möchten.'},
{id:'ex2',typ:'Veranstaltung',datum:'2026-09-15',titel:'Gemeinschaftswochenende im Herbst',kommune_name:'ZEGG Gemeinschaft',ort:'Bad Belzig',beschreibung:'Zwei Tage Leben in Gemeinschaft kennenlernen. Offene Türen für Neugierige.'},
{id:'ex3',typ:'Workshop',titel:'Naturbauen Workshop — Lehmputz & Stroh',kommune_name:'Schloss Tempelhof',ort:'Baden-Württemberg',beschreibung:'Lerne traditionelle Bautechniken mit natürlichen Materialien.'},
]

function AngeboteGuest(){
return(
<div>
<div className={styles.guestWrap}>
<div className={styles.guestIcon}><Icon name="stern" size={48}/></div>
<h1 className={styles.guestTitle}>Angebote von Kommunen</h1>
<p className={styles.guestDesc}>Kommunen bieten Workaway-Plätze, Besuche, Workshops und mehr an.<br/>Melde dich an um alle Angebote zu sehen und direkt Kontakt aufzunehmen.</p>
<Link href="/auth/login"className={styles.btnPrimary}>Jetzt anmelden</Link>
<Link href="/auth/login"className={styles.btnSecondary}>Noch kein Account? Registrieren</Link>
</div>
<div style={{maxWidth:1000,margin:'0 auto',padding:'0 20px 48px'}}>
<h2 style={{fontSize:16,fontWeight:600,marginBottom:16,color:'var(--muted)'}}>Beispiel-Angebote — nach der Anmeldung siehst du alle</h2>
<div className={styles.grid}>
{EXAMPLE_OFFERS.map(o=>(
<div key={o.id}className={styles.card}style={{opacity:0.65,filter:'blur(0.5px)',pointerEvents:'none'}}>
<div className={styles.cardTop}><span className={styles.typBadge}>{o.typ}</span>{o.datum&&<span className={styles.dateBadge}>📅 {new Date(o.datum).toLocaleDateString('de-DE',{day:'2-digit',month:'short'})}</span>}</div>
<div className={styles.cardTitle}>{o.titel}</div>
<div className={styles.cardKommune}><TypIcon typ={o.kommune_typ||'Ökodorf'}size={13}/> {o.kommune_name}</div>
<div className={styles.cardOrt}><Icon name="standort"/> {o.ort}</div>
<p className={styles.cardDesc}>{o.beschreibung}</p>
</div>
))}
</div>
</div>
</div>
)
}

function AngebotePerson(){
const{user}=useAuth()
const[mine,setMine]=useState({})
useEffect(()=>{loadMyInterest(user?.id).then(setMine).catch(()=>{})},[user?.id])
const[offers,setOffers]=useState([])
const[kommuneMap,setKommuneMap]=useState({})
const[search,setSearch]=useState('')
const[loading,setLoading]=useState(true)
const[filter,setFilter]=useState('alle')
const[radius,setRadius]=useState(500)
const[userLoc,setUserLoc]=useState(null)
const[locSearch,setLocSearch]=useState('')
const[locSuggestions,setLocSuggestions]=useState([])
const[locOpen,setLocOpen]=useState(false)
const debounceRef=useRef(null)
const[meineGem,setMeineGem]=useState({})
const[favs,setFavs]=useState([])
const[pastOpen,setPastOpen]=useState(false)
useEffect(()=>{if(!user?.id)return
supabase.from('kommune_members').select('kommune_id,rolle').eq('user_id',user.id).then(({data})=>{const m={};(data||[]).forEach(r=>{m[r.kommune_id]=r.rolle});setMeineGem(m)})
supabase.from('favorites').select('community_id').eq('user_id',user.id).then(({data})=>setFavs((data||[]).map(r=>r.community_id)))
},[user?.id])

useEffect(()=>{
async function load(){
const{data:offs}=await supabase.from('offers').select('*').order('created_at',{ascending:false})
if(offs){
setOffers(offs)
const ids=[...new Set(offs.map(o=>o.kommune_id))]
const{data:profs}=await supabase.from('profiles').select('id,lat,lon,kommune_typ').in('id',ids)
const m={}
if(profs)profs.forEach(p=>{m[p.id]=p})
setOffers(offs.map(o=>({...o,kommune_typ:m[o.kommune_id]?.kommune_typ})))
setKommuneMap(m)
}
setLoading(false)
}
load()
},[]) 

function handleLocInput(e){
const val=e.target.value
setLocSearch(val)
clearTimeout(debounceRef.current)
if(val.length<3){setLocSuggestions([]);setLocOpen(false);return}
debounceRef.current=setTimeout(async()=>{
try{
const res=await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(val)}&format=json&limit=4`,{headers:{'Accept-Language':'de','User-Agent':'communet.net'}})
const data=await res.json()
setLocSuggestions(data);setLocOpen(data.length>0)
}catch{}
},400)
}

function selectLoc(item){
setLocSearch(item.display_name.split(',')[0])
setUserLoc({lat:parseFloat(item.lat),lon:parseFloat(item.lon)})
setLocSuggestions([]);setLocOpen(false)
}

const filtered=offers.filter(o=>{
const matchTyp=filter==='alle'||o.typ===filter
const q=search.toLowerCase()
const matchSearch=!q||(o.titel?.toLowerCase().includes(q)||o.ort?.toLowerCase().includes(q)||o.kommune_name?.toLowerCase().includes(q)||o.beschreibung?.toLowerCase().includes(q))
if(!matchTyp||!matchSearch)return false
if(userLoc){
const prof=kommuneMap[o.kommune_id]
if(prof?.lat&&prof?.lon){
const d=haversine(userLoc.lat,userLoc.lon,prof.lat,prof.lon)
if(d>radius)return false
}
}
return true
})

const heute=new Date().toISOString().slice(0,10)
const endeVon=o=>o.bis||o.datum||o.von||null
const startVon=o=>o.datum||o.von||null
const vorbei=o=>{const e=endeVon(o);return !!e&&e<heute}
const veranstaltest=o=>meineGem[o.kommune_id]==='bewohner'&&!!startVon(o)
const istDabei=o=>veranstaltest(o)||mine[o.id]==='angenommen'||mine[o.id]==='angefragt'
const ausGem=o=>!!meineGem[o.kommune_id]||favs.includes(o.kommune_id)
const nachDatum=(a,b)=>(startVon(a)||'9999').localeCompare(startVon(b)||'9999')
const dabei=offers.filter(o=>istDabei(o)&&!vorbei(o)).sort(nachDatum)
const gemListe=offers.filter(o=>!istDabei(o)&&ausGem(o)&&!vorbei(o)).sort(nachDatum)
const vergangen=offers.filter(o=>vorbei(o)&&(istDabei(o)||ausGem(o))).sort((a,b)=>endeVon(b).localeCompare(endeVon(a)))
const entdecken=filtered.filter(o=>!vorbei(o)&&!istDabei(o)&&!ausGem(o))
const kurz=d=>new Date(d).toLocaleDateString('de-DE',{day:'numeric',month:'short'})
return(
<div className={styles.personWrap} style={{maxWidth:1180}}>
<style jsx global>{`
.ang-raster{display:block}
.ang-seite{margin-bottom:28px}
@media(min-width:900px){.ang-raster{display:grid;grid-template-columns:300px minmax(0,1fr);gap:36px;align-items:start}.ang-seite{position:sticky;top:90px;margin-bottom:0}}
.ang-zeile{display:flex;gap:12px;align-items:center;background:var(--card,#fff);border-radius:10px;padding:10px 12px;margin-bottom:8px;text-decoration:none;color:inherit}
.ang-tag{min-width:44px;text-align:center;border-right:1px solid var(--border);padding-right:10px}
.ang-tag b{display:block;font-size:20px;font-weight:600;color:var(--g);line-height:1.1}
.ang-tag span{font-size:11px;color:var(--muted)}
.ang-h{font-size:18px;font-weight:600;margin:0 0 10px}
.ang-vg{display:flex;gap:10px;padding:8px 2px;border-bottom:1px solid var(--border);color:var(--muted);font-size:13px;text-decoration:none}
`}</style>
<div className={styles.header}>
<h1 className={styles.title}>Angebote</h1>
</div>
{loading&&<div className={styles.loading}>Lädt...</div>}
{!loading&&<div className="ang-raster">
<div className="ang-seite">
<div className="ang-h">Du bist dabei</div>
{dabei.length===0&&<div style={{fontSize:14,color:'var(--muted)',fontStyle:'italic',padding:'4px 2px'}}>Noch nichts eingetragen.</div>}
{dabei.map(o=>{const st=startVon(o);const d=st?new Date(st):null;return(
<Link key={o.id} href={`/angebote/${o.id}`} className="ang-zeile">
<div className="ang-tag">{d?<><b>{d.getDate()}</b><span>{d.toLocaleDateString('de-DE',{month:'short'})}</span></>:<span>offen</span>}</div>
<div style={{minWidth:0}}><div style={{fontWeight:600}}>{o.titel}</div>
<div style={{fontSize:13,color:'var(--muted)'}}>{o.kommune_name}{o.bis&&o.bis!==st?' · bis '+kurz(o.bis):''}{o.uhrzeit?' · '+o.uhrzeit.slice(0,5)+' Uhr':''}</div>
<span style={{display:'inline-block',marginTop:3,fontSize:11,borderRadius:10,padding:'1px 8px',background:veranstaltest(o)?'#e3efe5':mine[o.id]==='angefragt'?'#f2e8d6':'#e3efe5',color:veranstaltest(o)?'#2f6a40':mine[o.id]==='angefragt'?'#6b4e16':'#2f6a40'}}>{veranstaltest(o)?'du veranstaltest':mine[o.id]==='angefragt'?'angefragt':'du bist dabei'}</span></div>
</Link>)})}
{vergangen.length>0&&<div style={{marginTop:24}}>
<button onClick={()=>setPastOpen(v=>!v)} style={{background:'none',border:'none',padding:0,cursor:'pointer',fontSize:15,color:'var(--muted)',fontFamily:'inherit'}}>Vergangene Termine ({vergangen.length}) {pastOpen?'▾':'▸'}</button>
{pastOpen&&<div style={{marginTop:6}}>{vergangen.map(o=>(
<Link key={o.id} href={`/angebote/${o.id}`} className="ang-vg"><span style={{minWidth:54}}>{kurz(startVon(o))}</span><span style={{fontWeight:500}}>{o.titel}</span></Link>))}</div>}
</div>}
</div>
<div>
<div className="ang-h">Aus deinen Gemeinschaften</div>
<div style={{fontSize:13,color:'var(--muted)',margin:'-6px 0 12px'}}>Gemeinschaften, in denen du Bewohner oder Gast bist, und deine Favoriten</div>
{gemListe.length===0?<div style={{fontSize:14,color:'var(--muted)',fontStyle:'italic',background:'rgba(255,255,255,.45)',borderRadius:10,padding:14}}>Gerade nichts Neues, wo du noch nicht dabei bist.</div>
:<div className={styles.grid}>{gemListe.map(o=><OfferCard key={o.id}o={{...o,my_status:mine[o.id]||null}}href={`/angebote/${o.id}`}/>)}</div>}
<div className="ang-h" style={{marginTop:32}}>Alles entdecken</div>
<div className={styles.toolbar}>
<div className={styles.searchWrap}><span>🔍</span><input type="text" placeholder="Stichwort, Kommune..." value={search} onChange={e=>setSearch(e.target.value)} className={styles.search}/></div>
<div className={styles.pills}>
<button className={`${styles.pill} ${filter==='alle'?styles.active:''}`}onClick={()=>setFilter('alle')}>Alle</button>
{OFFER_TYPES.map(t=>(<button key={t}className={`${styles.pill} ${filter===t?styles.active:''}`}onClick={()=>setFilter(t)}>{t}</button>))}
</div>
{/* Umkreisfilter */}
<div className={styles.radiusWrap}>
<div style={{position:'relative',flex:1}}>
<input type="text" placeholder="Mein Standort..." value={locSearch} onChange={handleLocInput} className={styles.search} onFocus={()=>locSuggestions.length>0&&setLocOpen(true)}/>
{locOpen&&locSuggestions.length>0&&(
<div style={{position:'absolute',top:'100%',left:0,right:0,background:'var(--card)',border:'1.5px solid var(--border)',borderRadius:10,boxShadow:'0 8px 24px rgba(0,0,0,0.12)',zIndex:100,marginTop:4}}>
{locSuggestions.map((s,i)=>(
<div key={i}onMouseDown={()=>selectLoc(s)}style={{padding:'10px 14px',cursor:'pointer',borderBottom:'1px solid var(--border)',fontSize:13}}>
<div style={{fontWeight:500}}>{s.display_name.split(',')[0]}</div>
<div style={{fontSize:11,color:'var(--muted)'}}>{s.display_name.split(',').slice(1,3).join(',').trim()}</div>
</div>
))}
</div>
)}
</div>
<div className={styles.radiusSlider}>
<label style={{fontSize:12,color:'var(--muted)',whiteSpace:'nowrap'}}><Icon name="standort"/> {radius===500?'Alle':radius+' km'}</label>
<input type="range" min="10" max="500" step="10" value={radius} onChange={e=>setRadius(Number(e.target.value))} style={{width:160,accentColor:'var(--g)'}}/>
{userLoc&&<button onClick={()=>{setUserLoc(null);setLocSearch('');setRadius(500)}}style={{fontSize:11,color:'var(--muted)',background:'none',border:'none',cursor:'pointer'}}>zurücksetzen</button>}
</div>
</div>
</div>
{entdecken.length===0&&<div className={styles.empty}><div style={{marginBottom:12}}><Icon name="stern" size={40}/></div><p>Keine weiteren Angebote gefunden.</p></div>}
<div className={styles.grid}>{entdecken.map(o=><OfferCard key={o.id}o={{...o,my_status:mine[o.id]||null}}href={`/angebote/${o.id}`}/>)}</div>
</div>
</div>}
<BackToTop/>
</div>
)
}

function AngeboteKommune({user}){
const[offers,setOffers]=useState([])
const[profile,setProfile]=useState(null)
const[showForm,setShowForm]=useState(false)
const[saving,setSaving]=useState(false)
const[error,setError]=useState('')
const[editId,setEditId]=useState(null)
const[newOffer,setNewOffer]=useState({titel:'',beschreibung:'',typ:'Workaway',ort:'',von:'',bis:'',datum:'',uhrzeit:'',...EMPTY_EXTRA})

useEffect(()=>{
supabase.from('profiles').select('name,land,kommune_typ').eq('id',user.id).single().then(({data})=>setProfile(data))
supabase.from('offers').select('*').eq('kommune_id',user.id).order('created_at',{ascending:false}).then(({data})=>{if(data)setOffers(data)})
},[user])

async function handleAdd(e){
e.preventDefault()
if(!newOffer.titel){setError('Titel ist Pflicht.');return}
setSaving(true);setError('')
const fields={titel:newOffer.titel,beschreibung:newOffer.beschreibung||null,typ:newOffer.typ,ort:newOffer.ort||profile?.land||null,von:parseDate(newOffer.von),bis:parseDate(newOffer.bis),datum:parseDate(newOffer.datum),uhrzeit:newOffer.uhrzeit||null,...extraToFields(newOffer)}
const{data,error:err}=editId
?await supabase.from('offers').update(fields).eq('id',editId).select().single()
:await supabase.from('offers').insert({kommune_id:user.id,kommune_name:profile?.name||'',...fields}).select().single()
setSaving(false)
if(err){setError('Fehler: '+err.message);return}
setOffers(o=>editId?o.map(x=>x.id===editId?data:x):[data,...o])
setEditId(null)
setNewOffer({titel:'',beschreibung:'',typ:'Workaway',ort:'',von:'',bis:'',datum:'',uhrzeit:'',...EMPTY_EXTRA})
setShowForm(false)
}

function isoToDe(v){return v&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split('-').reverse().join('.'):(v||'')}
function startEdit(o){setNewOffer({titel:o.titel||'',beschreibung:o.beschreibung||'',typ:o.typ||'Workaway',ort:o.ort||'',von:isoToDe(o.von),bis:isoToDe(o.bis),datum:isoToDe(o.datum),uhrzeit:(o.uhrzeit||'').slice(0,5),...extraFromOffer(o)});setEditId(o.id);setError('');setShowForm(true);if(typeof window!=='undefined')window.scrollTo({top:0,behavior:'smooth'})}
function cancelForm(){setShowForm(false);setEditId(null);setError('');setNewOffer({titel:'',beschreibung:'',typ:'Workaway',ort:'',von:'',bis:'',datum:'',uhrzeit:'',...EMPTY_EXTRA})}
async function handleDelete(id){await supabase.from('offers').delete().eq('id',id);setOffers(o=>o.filter(x=>x.id!==id))}

return(
<div className={styles.personWrap}>
<div className={styles.header}>
<div><h1 className={styles.title}>Eure Angebote</h1><p className={styles.sub}>Sichtbar für alle eingeloggten Nutzer</p></div>
<button className={styles.btnPrimary}onClick={()=>showForm?cancelForm():setShowForm(true)}>{showForm?'Abbrechen':'+ Neues Angebot'}</button>
</div>
{showForm&&(
<form onSubmit={handleAdd}className={styles.form}>
<div className={styles.formRow}><div className={styles.field}><label>Titel *</label><input type="text"value={newOffer.titel}onChange={e=>setNewOffer(n=>({...n,titel:e.target.value}))}placeholder="z.B. Workaway-Platz im Sommer"/></div><div className={styles.field}><label>Typ</label><select value={newOffer.typ}onChange={e=>setNewOffer(n=>({...n,typ:e.target.value}))}>{OFFER_TYPES.map(t=><option key={t}value={t}>{t}</option>)}</select></div></div>
<div className={styles.field}><label>Beschreibung</label><textarea rows={3}value={newOffer.beschreibung}onChange={e=>setNewOffer(n=>({...n,beschreibung:e.target.value}))}placeholder="Was erwartet die Person?"/></div>
<div className={styles.formRow}><div className={styles.field}><label>Von (TT.MM.JJJJ)</label><input type="text"value={newOffer.von}onChange={e=>setNewOffer(n=>({...n,von:e.target.value}))}placeholder="optional"/></div><div className={styles.field}><label>Bis (TT.MM.JJJJ)</label><input type="text"value={newOffer.bis}onChange={e=>setNewOffer(n=>({...n,bis:e.target.value}))}placeholder="optional"/></div></div>
<div className={styles.formRow}><div className={styles.field}><label>Datum Veranstaltung</label><input type="text"value={newOffer.datum}onChange={e=>setNewOffer(n=>({...n,datum:e.target.value}))}placeholder="TT.MM.JJJJ"/></div><div className={styles.field}><label>Uhrzeit</label><input type="text"value={newOffer.uhrzeit}onChange={e=>setNewOffer(n=>({...n,uhrzeit:e.target.value}))}placeholder="z.B. 14:00"/></div></div>
<OfferExtraFields value={newOffer}onChange={v=>setNewOffer(n=>({...n,...v}))}styles={styles}rowClass={styles.formRow}/>
<div className={styles.field}><label>Ort</label><input type="text"value={newOffer.ort}onChange={e=>setNewOffer(n=>({...n,ort:e.target.value}))}placeholder={profile?.land||'Wird aus Profil übernommen'}/></div>
{error&&<p className={styles.error}>{error}</p>}
<button type="submit"className={styles.btnPrimary}disabled={saving}>{saving?'Speichert...':editId?'Änderungen speichern':'Veröffentlichen'}</button>
</form>
)}
{offers.length===0&&!showForm&&(
<div className={styles.empty}><div style={{marginBottom:12}}><Icon name="stern" size={40}/></div><p>Noch keine Angebote.</p><button className={styles.btnPrimary}onClick={()=>setShowForm(true)}>Erstes Angebot erstellen</button></div>
)}
<div className={styles.grid}>
{offers.map(o=>(
<div key={o.id}style={{position:'relative'}}>
<OfferCard o={{...o,kommune_typ:profile?.kommune_typ}}href={`/angebote/${o.id}`}/>
<button className={styles.deleteBtn}style={{position:'absolute',top:12,right:12,zIndex:1}}onClick={()=>handleDelete(o.id)}>×</button>
<button className={styles.deleteBtn}style={{position:'absolute',top:12,right:44,zIndex:1,fontSize:12,width:'auto',padding:'2px 10px'}}onClick={()=>startEdit(o)}>Bearbeiten</button>
</div>
))}
</div>
<BackToTop/>
</div>
)
}

export default function Angebote(){
const{user,loading}=useAuth()
const{active,profiles}=useActiveProfile()
if(loading)return<div><Nav/></div>
// Aktives Profil entscheidet: Kommune = Angebote verwalten, Person = Angebote entdecken
const isKommune=active?.typ==='kommune'
return(
<div><Nav/>
{!user&&<AngeboteGuest/>}
{user&&isKommune&&<AngeboteKommune key={active.id} user={{id:active.id}}/>}
{user&&!isKommune&&profiles.length>0&&<AngebotePerson/>}
</div>
)
}
