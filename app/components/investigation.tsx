'use client';

import Link from 'next/link';
import {useEffect,useState} from 'react';
import {ArrowLeft, BookOpen, ChevronDown, Circle, CircleCheck, CircleDashed, CircleX, Clock3, FileCheck2, Play, TriangleAlert} from 'lucide-react';
import {api,CaseDetail,Evidence,Report} from './api';
import {EvidenceInspector} from './evidence';
import {Timeline,TraceGraph} from './trace';
import {Notice,PageTitle} from './ui';

const defaultStages=['Triage & trace','Knowledge retrieval','Hypothesis generation','Evidence verification'];
function Ref({e,onOpen}:{e:Evidence;onOpen:(ref:string)=>void}){
  return <li><button className={'ref '+e.relation} onClick={()=>onOpen(e.id)}>{e.id}</button><span>{e.reason}</span><code>{e.weight>0?'+':''}{e.weight}</code></li>;
}
function Hypotheses({report,onOpen}:{report:Report;onOpen:(ref:string)=>void}){
  return <section className="panel hypotheses"><div className="panel-head"><div><h2>Ranked hypotheses</h2><p>Verification points reflect observed signals and contradictions.</p></div><span className="pill">{report.hypotheses.length} candidates</span></div>
    {report.hypotheses.length?report.hypotheses.map((h,i)=><details key={h.cause} open={i<2}>
      <summary><span className="rank">{String(i+1).padStart(2,'0')}</span><b>{h.label}</b>{h.cause===report.cause&&<span className="pill mint">Selected</span>}<code className={h.score>0?'green':h.score<0?'orange':''}>{h.score>0?'+':''}{h.score}</code><ChevronDown size={15}/></summary>
      {h.evidence.length?<ul className="refs">{h.evidence.map(e=><Ref key={e.id} e={e} onOpen={onOpen}/>)}</ul>:<p className="muted no-evidence">No relevant evidence on this trace.</p>}
    </details>):<Notice>No candidates were proposed.</Notice>}
    <div className="rubric"><b>Scoring rubric</b><span>+5 cause-specific error</span><span>+1 preceding milestone</span><span>−6 later success</span><span>0 knowledge context</span></div>
  </section>;
}
export function InvestigationView({transaction}:{transaction:string}){
  const [data,setData]=useState<CaseDetail>();
  const [error,setError]=useState('');
  const [starting,setStarting]=useState(false);
  const [ref,setRef]=useState<string>();
  useEffect(()=>{
    let stopped=false,timer:ReturnType<typeof setTimeout>;
    async function load(){
      try{
        const c=await api<CaseDetail>('/api/cases/'+encodeURIComponent(transaction));
        if(stopped)return;
        setData(c);setError('');
        if(c.investigation?.status==='queued') timer=setTimeout(load,350);
      }catch(e){if(!stopped)setError((e as Error).message);}
    }
    load();return()=>{stopped=true;clearTimeout(timer);};
  },[transaction,starting]);
  async function run(){
    setStarting(true);setError('');
    try{await api('/api/cases/'+encodeURIComponent(transaction)+'/investigate',{method:'POST'});}
    catch(e){setError((e as Error).message);}
    finally{setStarting(false);}
  }
  const state=data?.investigation;
  const report=state?.report;
  const item=report?.documents.find(d=>d.id===ref)||data?.traceView.timeline.find(e=>e.id===ref);
  const status=state?.status==='queued'?'Running':state?.status==='error'?'Error':report?.status==='verified'?'Verified':report?'Abstained':'Ready';
  const stages=state?.stages||defaultStages.map(name=>({name,status:'pending',duration:undefined,summary:undefined}));
  return <>
    <Link href="/workspace/investigations" className="back"><ArrowLeft size={15}/> Investigations</Link>
    {!data?<Notice error={Boolean(error)}>{error||'Loading investigation…'}</Notice>:<>
      <PageTitle kicker={data.incident?.id||'TRANSACTION'} title={data.incident?.title||'Payment trace'} detail={data.transaction+' · '+(data.incident?.service||'No incident detected')}
        action={data.incident&&<button className="button primary" onClick={run} disabled={starting||state?.status==='queued'}><Play size={16}/>{starting||state?.status==='queued'?'Investigation running':report?'Rerun investigation':'Run investigation'}</button>}/>
      {(error||state?.error)&&<Notice error>{error||state?.error}</Notice>}
      <div className="stack">
        {report&&<section className={'panel rca '+report.status}><div className="rca-title"><div className="rca-mark">{report.status==='verified'?<FileCheck2 size={23}/>:<TriangleAlert size={23}/>}</div><div><div className="eyebrow">FINAL RCA REPORT · {report.mode==='offline'?'OFFLINE':'GROQ'}</div><h2>{report.title}</h2></div><span className={'pill '+(report.status==='verified'?'mint':'amber')}>{status}</span></div>
          <div className="rca-content"><div><h3>Recommended next step</h3><p>{report.recommendation}</p></div><div><h3>Supporting evidence</h3><div className="chip-row">{report.evidence.length?report.evidence.map(id=><button key={id} className="ref support" onClick={()=>setRef(id)}>{id}</button>):<span className="muted">No cause-specific evidence</span>}</div></div><div><h3>Investigation duration</h3><code>{report.duration.toFixed(2)} ms</code></div></div>
        </section>}
        <div className="split investigation-grid"><section className="panel"><div className="panel-head"><div><h2>Transaction trace</h2><p>Service connections reconstructed from correlated events</p></div><span className="pill">{data.traceView.excluded} excluded</span></div>
          <TraceGraph trace={data.traceView} onEvent={setRef}/><div className="graph-legend"><span><i/> Observed</span><span><i/> Error</span><span><i/> Unobserved</span>{data.traceView.gaps.length>0&&<span>{data.traceView.gaps.length} missing parent links</span>}</div>
        </section><section className="panel"><div className="panel-head"><div><h2>Agent execution</h2><p>Persisted stage activities</p></div><span className="pill">{status}</span></div><ol className="stages">{stages.map(s=>{
          const Icon=s.status==='complete'?CircleCheck:s.status==='running'?CircleDashed:s.status==='error'?CircleX:Circle;
          return <li key={s.name}><Icon size={18} className={s.status==='complete'?'green':s.status==='running'?'orange':s.status==='error'?'orange':'muted'}/><div><b>{s.name}</b><small>{s.summary||s.status}</small></div>{s.duration!=null&&<code>{s.duration} ms</code>}</li>;
        })}</ol></section></div>
        {report&&<Hypotheses report={report} onOpen={setRef}/>}
        <div className="split investigation-grid"><section className="panel"><div className="panel-head"><div><h2>Event timeline</h2><p>Chronological trace events</p></div><Clock3 size={17}/></div><Timeline events={data.traceView.timeline} onEvent={setRef}/></section>
        <section className="panel"><div className="panel-head"><div><h2>Retrieved knowledge</h2><p>Historical incidents, runbooks and troubleshooting</p></div><BookOpen size={17}/></div>
          {report?.documents.length?<div className="document-list">{report.documents.map(d=><button key={d.id} onClick={()=>setRef(d.id)}><span><b>{d.title}</b><small>{d.kind} · {d.id}</small></span><code>{d.score.toFixed(2)}</code></button>)}</div>:<Notice>{report?'No relevant references.':'Knowledge references appear after investigation.'}</Notice>}</section></div>
      </div>
      <EvidenceInspector item={item} onClose={()=>setRef(undefined)}/>
    </>}
  </>;
}
