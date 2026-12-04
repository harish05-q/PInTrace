'use client';

import Link from 'next/link';
import {useEffect,useState} from 'react';
import {Activity, ArrowRight, CircleAlert, CircleCheck, FlaskConical, Search, ShieldCheck} from 'lucide-react';
import {api,CaseSummary,dateTime} from './api';
import {Notice,PageTitle} from './ui';

const statusNames:Record<string,string>={verified:'Verified',abstained:'Insufficient evidence',queued:'Running',uninvestigated:'New',error:'Error'};
function Trend({cases}:{cases:CaseSummary[]}){
  const now=new Date();
  const days=Array.from({length:7},(_,i)=>{
    const day=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-6+i));
    return {key:day.toISOString().slice(0,10),label:new Intl.DateTimeFormat('en',{weekday:'short',timeZone:'UTC'}).format(day)};
  });
  const counts=days.map(day=>cases.filter(c=>c.incident&&c.created.slice(0,10)===day.key).length);
  const max=Math.max(4,...counts);
  const coords=counts.map((count,i)=>[42+i*84,133-count/max*109]);
  const line=coords.map(([x,y])=>x+','+y).join(' ');
  return <svg className="trend" viewBox="0 0 570 171" role="img" aria-label={days.map((d,i)=>d.label+' '+counts[i]).join(', ')}>
    <defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" stopColor="#ed9963" stopOpacity=".22"/><stop offset="1" stopColor="#ed9963" stopOpacity=".01"/></linearGradient></defs>
    {[0,1,2,3,4].map(i=><g key={i}><line x1="42" y1={133-i*27.25} x2="546" y2={133-i*27.25} stroke="#2b2c2c" strokeDasharray={i?'3 4':undefined}/><text x="15" y={137-i*27.25}>{(max*i/4).toLocaleString('en',{maximumFractionDigits:1})}</text></g>)}
    <polygon points={'42,133 '+line+' 546,133'} fill="url(#area)"/><polyline points={line} fill="none" stroke="#ee9a66" strokeWidth="2.5" strokeLinejoin="round"/>
    {coords.map(([x,y],i)=><g key={days[i].key}><circle cx={x} cy={y} r="3" fill="#f1a977"><title>{days[i].key+" | "+counts[i]+" incidents"}</title></circle><text x={x} y="158" textAnchor="middle">{days[i].label}</text></g>)}
  </svg>;
}
export function Overview({listing=false}:{listing?:boolean}){
  const [cases,setCases]=useState<CaseSummary[]>();
  const [error,setError]=useState('');
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('all');
  useEffect(()=>{api<CaseSummary[]>('/api/cases').then(setCases).catch(e=>setError(e.message));},[]);
  const incidents=(cases||[]).filter(c=>c.incident);
  const categories=Object.entries(incidents.reduce<Record<string,number>>((r,c)=>{const key=c.incident!.category;r[key]=(r[key]||0)+1;return r;},{})).sort((a,b)=>b[1]-a[1]);
  const stats=[{label:'Simulated payments',value:cases?.length,icon:Activity},{label:'Detected incidents',value:cases&&incidents.length,icon:CircleAlert},{label:'Verified diagnoses',value:cases&&incidents.filter(c=>c.investigationStatus==='verified').length,icon:ShieldCheck},{label:'Successful payments',value:cases&&cases.filter(c=>c.status==='succeeded').length,icon:CircleCheck}];
  const filtered=incidents.filter(c=>(status==='all'||c.investigationStatus===status) &&
    [c.incident!.id,c.incident!.category,c.incident!.title,c.incident!.service,c.transaction,c.reportTitle].join(' ').toLowerCase().includes(search.toLowerCase()));
  return <>
    <PageTitle kicker="PAYMENT OPERATIONS" title={listing?'Investigations':'Operations overview'} detail={listing?'Find an incident and inspect its payment trace, evidence and RCA.':'Monitor synthetic payment incidents and investigate service failures.'}
      action={<Link href="/workspace/simulate" className="button primary"><FlaskConical size={16}/> New simulation</Link>}/>
    {error&&<Notice error>{error}</Notice>}
    {!listing&&<>
      <div className="metrics">{stats.map(s=><div className="panel metric" key={s.label}><span>{s.label}<s.icon size={16}/></span><strong>{s.value??'—'}</strong></div>)}</div>
      <div className="overview-charts">
        <section className="panel chart"><div className="panel-head"><div><h2>Incident activity</h2><p>Detected incidents by day</p></div><span className="pill">Last 7 days · UTC</span></div>{cases?<Trend cases={cases}/>:<div className="chart-loading" aria-hidden="true"/>}</section>
        <section className="panel chart"><div className="panel-head"><div><h2>Failure distribution</h2><p>By detected incident category</p></div></div>
          <div className="distribution">{categories.map(([name,n])=><div key={name}><span>{name}</span><i><b style={{width:(100*n/(categories[0]?.[1]||1))+'%'}}/></i><code>{n}</code></div>)}{cases&&categories.length===0&&<p>No incidents detected.</p>}</div>
        </section>
      </div>
    </>}
    <section className="panel table-panel"><div className="panel-head"><div><h2>{listing?'Incident registry':'Recent incidents'}</h2><p>{cases?filtered.length+' matching incidents':'Loading incident records…'}</p></div><div className="table-controls">
      <label className="search"><Search size={16}/><input type="search" placeholder="Search incidents" aria-label="Search incidents" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <select aria-label="Investigation status" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option>{Object.entries(statusNames).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select>
    </div></div>
    {!cases&&!error?<Notice>Loading incidents…</Notice>:filtered.length>0?<div className="scroll-table"><table><thead><tr><th>Incident</th><th>Service</th><th>Severity</th><th>Investigation</th><th>Detected (UTC)</th><th aria-label="Open incident"/></tr></thead><tbody>{filtered.map(c=><tr key={c.transaction}>
      <td><Link className="incident-link" href={'/workspace/investigations/'+c.transaction}>{c.incident!.title}</Link><small className="mono">{c.incident!.id}</small></td><td>{c.incident!.service}</td><td><span className={'pill '+(c.incident!.severity==='High'?'rust':'')}>{c.incident!.severity}</span></td><td><span className={'status '+c.investigationStatus}><i/>{statusNames[c.investigationStatus]||c.investigationStatus}</span></td>
      <td className="mono nowrap">{dateTime(c.created)}</td><td><Link className="row-arrow" aria-label={'Open '+c.incident!.id} href={'/workspace/investigations/'+c.transaction}><ArrowRight size={16}/></Link></td>
    </tr>)}</tbody></table></div>:cases&&<Notice>No incidents match your search.</Notice>}</section>
  </>;
}
