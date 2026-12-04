'use client';
import {useEffect,useMemo,useState} from 'react';
import {Download, Search} from 'lucide-react';
import {api,Benchmark,pct,Prediction} from './api';
import {EvidenceInspector} from './evidence';
import {Timeline} from './trace';
import {Notice,PageTitle} from './ui';

const colors:Record<string,string>={'Direct diagnosis':'#687b83','Conventional RAG':'#9c9480','PInTrace':'#eda26f','Without verification':'#759a87'};
export function ResearchLab(){
  const [data,setData]=useState<Benchmark|null>();
  const [error,setError]=useState('');
  const [category,setCategory]=useState('all');
  const [approach,setApproach]=useState('PInTrace');
  const [search,setSearch]=useState('');
  const [shown,setShown]=useState(12);
  const [prediction,setPrediction]=useState<Prediction>();
  const [ref,setRef]=useState<string>();
  useEffect(()=>{api<Benchmark|null>('/api/research').then(setData).catch(e=>setError(e.message));},[]);
  const rows=useMemo(()=>data?.predictions.filter(r=>r.approach===approach&&(category==='all'||r.expected===category)&&(!search||
    [r.case,r.profile,data.labels[r.expected],r.prediction?data.labels[r.prediction]:'abstained'].some(s=>s.toLowerCase().includes(search.trim().toLowerCase()))))||[],[data,approach,category,search]);
  const entries=Object.entries(data?.summary||{});
  const maxLatency=Math.max(0.001,...entries.map(([,m])=>m.latencyMs));
  const events=prediction&&data?.inputs[prediction.case]?.events;
  return <>
    <PageTitle kicker="PAIRED BENCHMARK" title="Research Lab" detail="Compare diagnostic accuracy, evidence grounding and latency on identical incident fixtures."
      action={data&&<div className="inline"><a className="button secondary" href="/api/research/export/csv"><Download size={15}/> CSV</a><a className="button secondary" href="/api/research/export/json"><Download size={15}/> JSON</a></div>}/>
    {error||data===undefined||data===null?<Notice error={Boolean(error)}>{error||(data===null?'No benchmark recorded. Run python -m research.benchmark to generate results.':'Loading measured results…')}</Notice>:<div className="stack">
      <div className="dataset panel"><div><span className="pill amber">{data.profile==='offline'?'Offline benchmark':data.profile==='ollama'?'Local LLM benchmark':'Groq benchmark'}</span><b>{data.cases} synthetic incidents</b><span className="muted">Seed {data.seed} · {data.model} · {data.embedding} embeddings</span></div>{data.profile==='offline'&&<small>All approaches use the same deterministic offline candidate model.</small>}</div>
      <div className="overview-charts"><section className="panel chart"><div className="panel-head"><div><h2>Top-1 accuracy</h2><p>Abstentions count as incorrect</p></div></div><div className="bars">{entries.map(([name,m])=><div key={name}><span>{name}</span><i><b style={{width:pct(m.top1),background:colors[name]}}/></i><code>{pct(m.top1)}</code></div>)}</div></section>
      <section className="panel chart"><div className="panel-head"><div><h2>Investigation latency</h2><p>Median wall-clock time per incident</p></div></div><div className="bars">{entries.map(([name,m])=><div key={name}><span>{name}</span><i><b style={{width:pct(m.latencyMs/maxLatency),background:colors[name]}}/></i><code>{m.latencyMs.toFixed(2)} ms</code></div>)}</div></section></div>
      <section className="panel table-panel"><div className="panel-head"><div><h2>Evaluation metrics</h2><p>Coverage and unsupported rate use issued diagnoses as their denominator.</p></div></div>
        <div className="scroll-table"><table><thead><tr>{['Approach','Top 1','Top 3','Macro F1','Evidence validity','Coverage','Unsupported','Abstained','P95 (ms)'].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>{entries.map(([name,m])=><tr key={name}><td><strong>{name}</strong></td><td>{pct(m.top1)}</td><td>{pct(m.top3)}</td><td>{m.macroF1.toFixed(3)}</td><td>{pct(m.validity)}</td><td>{pct(m.coverage)}</td><td>{pct(m.unsupported)}</td><td>{m.abstained}</td><td>{m.p95Ms.toFixed(2)}</td></tr>)}</tbody></table></div>
      </section>
      <section className="panel table-panel"><div className="panel-head"><div><h2>Accuracy by fault</h2><p>Top-1 accuracy for each injected root cause</p></div></div>
        <div className="scroll-table"><table><thead><tr><th>Root cause</th>{entries.map(([name])=><th key={name}>{name}</th>)}</tr></thead><tbody>{Object.entries(data.labels).map(([key,label])=><tr className={category===key?'row-selected':''} key={key}><td><button className="text-button" onClick={()=>{setCategory(key);setShown(12);setPrediction(undefined);document.getElementById('prediction-inspector')?.scrollIntoView({block:'start'});}}>{label}</button></td>{entries.map(([name,m])=><td key={name}>{pct(m.byCategory[key])}</td>)}</tr>)}</tbody></table></div>
      </section>
      <section className="panel table-panel" id="prediction-inspector"><div className="panel-head"><div><h2>Prediction inspector</h2><p>{rows.length} matching predictions</p></div><div className="table-controls"><label className="search"><Search size={15}/><input aria-label="Search predictions" placeholder="Search predictions" value={search} onChange={e=>{setSearch(e.target.value);setShown(12);}}/></label>
        <select aria-label="Approach" value={approach} onChange={e=>{setApproach(e.target.value);setShown(12);setPrediction(undefined);}}>{entries.map(([name])=><option key={name}>{name}</option>)}</select>
        <select aria-label="Fault" value={category} onChange={e=>{setCategory(e.target.value);setShown(12);setPrediction(undefined);}}><option value="all">All faults</option>{Object.entries(data.labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div></div>
        {!rows.length?<Notice>No matching predictions.</Notice>:<div className="scroll-table"><table><thead><tr><th>Fixture</th><th>Telemetry</th><th>Ground truth</th><th>Prediction</th><th>Outcome</th></tr></thead><tbody>{rows.slice(0,shown).map(r=><tr key={r.case} className={prediction?.case===r.case?'row-selected':''}><td><button className="text-button mono" onClick={()=>setPrediction(r)}>{r.case}</button></td><td>{r.profile}</td><td>{data.labels[r.expected]}</td><td>{r.prediction?data.labels[r.prediction]:'Abstained'}</td><td><span className={'pill '+(r.correct?'mint':'amber')}>{r.correct?'Correct':r.prediction?'Incorrect':'Abstained'}</span></td></tr>)}</tbody></table></div>}
        {shown<rows.length&&<div className="result-row"><button className="button secondary" onClick={()=>setShown(s=>s+12)}>Show more</button></div>}
      </section>
      {prediction&&<section className="panel"><div className="panel-head"><div><h2>{prediction.case}</h2><p>{prediction.approach} · {prediction.latencyMs.toFixed(2)} ms</p></div><button className="button secondary" onClick={()=>setPrediction(undefined)}>Close detail</button></div><div className="prediction-detail"><p>Top candidates · {prediction.top3.map(c=>data.labels[c]).join(' / ')||'None'}</p><div className="chip-row">{prediction.cited.map(id=><button className={'ref '+(prediction.valid.includes(id)?'support':'contradiction')} key={id} onClick={()=>setRef(id)} disabled={!events?.some(e=>e.id===id)}>{id}</button>)}{!prediction.cited.length&&<span className="muted">No cited evidence</span>}</div></div>{events&&<Timeline events={events} onEvent={setRef}/>}</section>}
      <EvidenceInspector item={events?.find(e=>e.id===ref)} onClose={()=>setRef(undefined)}/>
    </div>}
  </>;
}
