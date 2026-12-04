export type EventRecord = {id:string; tx:string; trace:string; request:string; time:string; ms:number; service:string; code:string; message:string; severity:'ERROR'|'WARN'|'INFO'; parent:string|null};
export type Incident = {id:string; title:string; category:string; service:string; severity:string; trigger:string};
export type TraceView = {timeline:EventRecord[]; edges:{source:string;target:string}[]; gaps:string[]; nodes:{name:string;status:string;refs:string[]}[]; excluded:number};
export type CaseSummary = {transaction:string; trace:string; created:string; amount:number; method:string; currency:string; status:string; incident:Incident|null; investigationStatus:string; reportTitle:string|null};
export type Evidence = {id:string; weight:number; relation:'support'|'contradiction'|'context'; reason:string};
export type Document = {id:string; kind:string; service:string; title:string; text:string; score:number};
export type Hypothesis = {cause:string; label:string; score:number; evidence:Evidence[]; action:string; hasPrimary:boolean};
export type Report = {trace:TraceView; documents:Document[]; hypotheses:Hypothesis[]; status:'verified'|'abstained'; cause:string|null; title:string; recommendation:string; evidence:string[]; mode:string; embedding:string; duration:number};
export type Investigation = {status:string; stages:{name:string; status:string; duration?:number; summary?:string}[]; report?:Report; error?:string};
export type CaseDetail = Omit<CaseSummary,'investigationStatus'|'reportTitle'> & {traceView:TraceView; investigation:Investigation|null; events:EventRecord[]};
export type Catalog = {scenarios:{key:string;label:string;category:string}[]; profiles:string[]; methods:string[]};
export type Measure = {n:number; top1:number; top3:number; macroF1:number; validity:number|null; coverage:number|null; unsupported:number|null; abstained:number; latencyMs:number; p95Ms:number; byCategory:Record<string,number>; byProfile:Record<string,number>};
export type Prediction = {case:string; approach:string; profile:string; expected:string; prediction:string|null; top3:string[]; cited:string[]; valid:string[]; correct:boolean; latencyMs:number};
export type Benchmark = {seed:number; cases:number; profile:string; embedding:string; model:string; summary:Record<string,Measure>; predictions:Prediction[]; labels:Record<string,string>; inputs:Record<string,{events:EventRecord[]}>};

export async function api<T>(path:string, init?:RequestInit):Promise<T> {
  let response:Response;
  try { response = await fetch(path,{...init, cache:'no-store', headers:{'Content-Type':'application/json',...init?.headers}}); }
  catch { throw new Error('The API could not be reached. Verify that the backend is running.'); }
  if (!response.ok) {
    const data = await response.json().catch(()=>null);
    throw new Error(typeof data?.detail === 'string' ? data.detail : 'The API returned HTTP '+response.status+'.');
  }
  return response.json() as Promise<T>;
}

export const pct = (value:number|null|undefined) => value == null ? '—' : new Intl.NumberFormat('en',{style:'percent',maximumFractionDigits:1}).format(value);
export const dateTime = (value:string) => new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'}).format(new Date(value));

