'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {Activity, ArrowLeft, ChartNoAxesCombined, FlaskConical, GitBranch, LayoutDashboard} from 'lucide-react';
import {useEffect,useState} from 'react';
import {api} from './api';
import {Brand} from './brand';
import {Overview} from './overview';
import {SimulationLab} from './simulation';
import {InvestigationView} from './investigation';
import {ResearchLab} from './research';

const navigation=[
  {href:'/workspace',label:'Overview',icon:LayoutDashboard},
  {href:'/workspace/simulate',label:'Simulation Lab',icon:FlaskConical},
  {href:'/workspace/investigations',label:'Investigations',icon:GitBranch},
  {href:'/workspace/research',label:'Research Lab',icon:ChartNoAxesCombined},
];

export function Workspace(){
  const pathname=usePathname();
  const parts=pathname.split('/').filter(Boolean);
  const view=parts[1]||'';
  const active=navigation.find(n=>n.href==='/workspace'+(view?'/'+view:'')) || navigation[0];
  const [health,setHealth]=useState<{mode:string;embedding:string}>();
  useEffect(()=>{api<{mode:string;embedding:string}>('/api/health').then(setHealth).catch(()=>{});},[]);
  return <div className="workspace">
    <aside className="sidebar"><Brand/><div className="workspace-name"><span className="workspace-mark"><Activity size={15}/></span><div><b>Payment observability</b><small>Investigation workspace</small></div></div>
      <nav aria-label="Workspace navigation">{navigation.map(item=><Link key={item.href} href={item.href} aria-current={active.href===item.href?'page':undefined}><item.icon size={16}/>{item.label}</Link>)}</nav>
      <div className="sidebar-foot"><Link href="/"><ArrowLeft size={15}/> Product overview</Link><div><span className="signal-dot"/> Synthetic data</div></div>
    </aside>
    <div className="workspace-body">
      <header className="topbar"><span>Workspace <b>/ {active.label}</b></span><span><i className="signal-dot"/>{health ? health.mode==='groq'?'Groq profile':'Offline demo':'Synthetic environment'}</span></header>
      <main key={pathname}>{view==='simulate'?<SimulationLab/>:view==='research'?<ResearchLab/>:view==='investigations'&&parts[2]?<InvestigationView transaction={parts[2]}/>:<Overview listing={view==='investigations'}/>}</main>
    </div>
  </div>;
}

