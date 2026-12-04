'use client';

import {useEffect,useRef} from 'react';
import {X} from 'lucide-react';
import {Document,EventRecord} from './api';
export function EvidenceInspector({item,onClose}:{item:EventRecord|Document|undefined;onClose:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(item&&!ref.current?.open)ref.current?.showModal();if(!item&&ref.current?.open)ref.current.close();},[item]);
  return <dialog ref={ref} className="inspector" aria-labelledby="evidence-title" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    {item&&<div className="inspector-body"><div className="panel-head"><div><div className="eyebrow">EVIDENCE INSPECTOR</div><h2 id="evidence-title">{item.id}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close evidence"><X size={20}/></button></div>
      {'code'in item?<><h3>{item.message}</h3><dl>{Object.entries({Severity:item.severity,Service:item.service,Event:item.code,Time:item.time,Transaction:item.tx,Trace:item.trace,Parent:item.parent||'—'}).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><h4>Raw event</h4><pre>{JSON.stringify(item,null,2)}</pre></>:<><h3>{item.title}</h3><span className="pill">{item.kind}</span><p>{item.text}</p><dl><div><dt>Service</dt><dd>{item.service}</dd></div><div><dt>Retrieval score</dt><dd>{item.score.toFixed(3)}</dd></div></dl></>}
    </div>}
  </dialog>;
}
