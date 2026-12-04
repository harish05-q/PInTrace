'use client';
import Link from 'next/link';
import {ArrowRight, CircleCheck, FlaskConical, Play} from 'lucide-react';
import {useEffect,useState} from 'react';
import {api,CaseDetail,Catalog} from './api';
import {EvidenceInspector} from './evidence';
import {Timeline,TraceGraph} from './trace';
import {Notice,PageTitle} from './ui';

const profiles:Record<string,string>={standard:'Complete telemetry from each observed service.',noisy:'Shuffled logs and unrelated errors from competing transactions.',incomplete:'The cause-specific error is missing; the symptom still fires.',transient:'An earlier gateway timeout can recover before a later fault.'};
export function SimulationLab(){
  const [catalog,setCatalog]=useState<Catalog>();
  const [scenario,setScenario]=useState('database');
  const [profile,setProfile]=useState('transient');
  const [amount,setAmount]=useState('2499');
  const [method,setMethod]=useState('upi');
  const [current,setCurrent]=useState<CaseDetail>();
  const [ref,setRef]=useState<string>();
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{api<Catalog>('/api/scenarios').then(setCatalog).catch(e=>setError(e.message));},[]);
  async function simulate(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();setPending(true);setError('');
    try{
      const result=await api<CaseDetail>('/api/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scenario,profile,amount:Math.round(Number(amount)*100),method})});
      setCurrent(result);
    }catch(e){setError((e as Error).message);}finally{setPending(false);}
  }
  return <>
    <PageTitle kicker="CONTROLLED PAYMENT EXPERIMENTS" title="Simulation Lab" detail="Inject a payment failure, inspect the service flow and open a detected incident."/>
    {error&&<Notice error>{error}</Notice>}
    <div className="split simulation">
      <form className="panel sim-form" onSubmit={simulate}><div className="panel-head"><div><h2>Payment configuration</h2><p>Define the failure and telemetry conditions.</p></div><FlaskConical size={18}/></div>
        <div className="form-fields"><label>Failure scenario<select value={scenario} onChange={e=>setScenario(e.target.value)} disabled={!catalog}><option value="success">Successful payment</option>{catalog?.scenarios.map(s=><option value={s.key} key={s.key}>{s.label}</option>)}</select></label>
          <div className="form-pair"><label>Amount (INR)<input value={amount} onChange={e=>setAmount(e.target.value)} required type="number" min="1" max="1000000" step="0.01"/></label>
          <label>Payment method<select value={method} onChange={e=>setMethod(e.target.value)}>{(catalog?.methods||['upi']).map(m=><option value={m} key={m}>{m.toUpperCase()}</option>)}</select></label></div>
          <fieldset><legend>Telemetry profile</legend>{Object.entries(profiles).map(([key,detail])=><label className={'profile '+(profile===key?'chosen':'')} key={key}><input type="radio" name="profile" value={key} checked={profile===key} onChange={()=>setProfile(key)}/><span><b>{key}</b><small>{detail}</small></span></label>)}</fieldset>
          <button className="button primary full" disabled={pending||!catalog}><Play size={16}/>{pending?'Running simulation…':'Run simulation'}</button>
        </div>
      </form>
      <div className="stack"><section className="panel"><div className="panel-head"><div><h2>Transaction flow</h2><p>{current?current.transaction:'Service connections appear after a payment is simulated.'}</p></div>{current&&<span className={'pill '+(current.incident?'rust':'mint')}>{current.status}</span>}</div>
        {current?<><TraceGraph trace={current.traceView} onEvent={setRef}/><div className="result-row">{current.incident?<><div><strong>{current.incident.title}</strong><small>{current.incident.id} · Automatically detected</small></div><Link className="button secondary" href={'/workspace/investigations/'+current.transaction}>Investigate <ArrowRight size={15}/></Link></>:<div className="inline green"><CircleCheck size={17}/> Payment succeeded. No incident detected.</div>}</div></>:<div className="sim-empty"><FlaskConical size={28}/><p>Run a simulation to generate a trace.</p></div>}
      </section>
      {current&&<section className="panel"><div className="panel-head"><h2>Event timeline</h2><span className="pill">{current.traceView.timeline.length} events</span></div><Timeline events={current.traceView.timeline} onEvent={setRef}/></section>}</div>
    </div>
    <EvidenceInspector item={current?.events.find(e=>e.id===ref)} onClose={()=>setRef(undefined)}/>
  </>;
}
