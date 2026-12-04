'use client';

import Link from 'next/link';
import {ArrowDown, ArrowRight, ArrowUpRight, BookOpen, CircuitBoard, GitBranch, ScanLine} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {Brand} from './components/brand';
import {Infrastructure} from './components/infra';

const chapters = [
  {name: 'Payment flow', code: 'CAPTURE_CONFIRMED', note: 'The gateway confirms the payment and hands off to the merchant callback.', icon: GitBranch},
  {name: 'Failure injection', code: 'ORDER_WRITE_ROLLBACK', note: 'The callback is delivered. The order database rolls back the update, leaving the order pending.', icon: CircuitBoard},
  {name: 'Evidence review', code: 'CAUSE_VERIFIED', note: 'A confirmed capture and delivered callback rule out upstream failures. The rollback identifies the probable cause.', icon: ScanLine},
];

export default function Landing() {
  const [phase, setPhase] = useState(0);
  const rows = useRef<(HTMLElement|null)[]>([]);
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) setPhase(Number((entry.target as HTMLElement).dataset.phase));
    }, {rootMargin: '-22% 0px -48% 0px'});
    rows.current.forEach(row => row && observer.observe(row));
    return () => observer.disconnect();
  }, []);
  const chapter = chapters[phase];
  return <div className="landing">
    <header className="landing-header"><div className="landing-inner"><Brand/><nav aria-label="Primary">
      <a href="#walkthrough">How it works</a><Link href="/workspace/research">Research</Link>
      <Link className="button secondary header-cta" href="/workspace">Open workspace <ArrowUpRight size={14}/></Link>
    </nav></div></header>
    <main className="landing-inner">
      <section className="hero">
        <div className="hero-copy"><div className="eyebrow"><span className="signal-dot"/> PAYMENT INCIDENT INTELLIGENCE</div>
          <h1>Trace the failure.<br/><span>Verify the cause.</span></h1>
          <p>Reconstruct payment incidents across services and follow the evidence from the first event to a defensible root cause.</p>
          <div className="hero-actions"><Link className="button primary" href="/workspace">Open workspace <ArrowRight size={17}/></Link><a className="button secondary" href="#walkthrough">Explore the flow <ArrowDown size={15}/></a></div>
        </div>
        <div className="scene panel">
          <div className="scene-head"><span><CircuitBoard size={16}/> PAYMENT INFRASTRUCTURE</span><span><span className="signal-dot"/> SYNTHETIC TRACE</span></div>
          <Infrastructure phase={phase}/>
          <div className="scene-readout"><span className={phase ? 'orange':'green'}>{chapter.code}</span><p>{chapter.note}</p></div>
          <div className="scene-controls" aria-label="Visualization stage">{chapters.map((c,i) => <button key={c.name} aria-pressed={phase===i} onClick={()=>setPhase(i)}>{c.name}</button>)}</div>
        </div>
      </section>
      <div className="flowstrip" aria-label="Investigation pipeline">{['Simulate','Detect','Reconstruct','Retrieve','Hypothesize','Verify','Resolve'].map((label,i)=><span key={label}>{i>0&&<ArrowRight size={13}/>}<b>{label}</b></span>)}</div>
      <section className="walkthrough" id="walkthrough">
        <div><div className="eyebrow"><span className="signal-dot"/> INCIDENT WALKTHROUGH</div><h2>One payment.<br/>Several possible causes.</h2><p>A captured payment and a pending order can describe the same transaction. Follow the service events to see where the two diverged.</p>
          <Link className="button secondary" href="/workspace/simulate">Try the Simulation Lab <ArrowUpRight size={15}/></Link>
          <div className="walk-scene"><Infrastructure phase={phase}/></div>
        </div>
        <div>{chapters.map((c,i)=><article className={'walk-step '+(phase===i?'active':'')} ref={node=>{rows.current[i]=node;}} data-phase={i} key={c.name}><c.icon size={22}/><h3>{c.name}</h3><p>{c.note}</p></article>)}</div>
      </section>
      <section className="landing-research panel"><BookOpen size={23}/><div><h2>Inspect the benchmark.</h2><p>Compare measured accuracy, evidence coverage, and latency on a reproducible synthetic dataset.</p></div><Link className="button secondary" href="/workspace/research">Open Research Lab <ArrowRight size={16}/></Link></section>
    </main>
    <footer className="landing-inner"><Brand/><span>Synthetic payments · Evidence-grounded investigation</span></footer>
  </div>;
}
