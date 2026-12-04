'use client';

import {Background,Controls,Handle,Position,ReactFlow, type Node} from '@xyflow/react';
import {MarkerType} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {CircleCheck, CircleDot, CircleX, Database, Server} from 'lucide-react';
import {EventRecord,TraceView} from './api';

type ServiceNode = Node<{label:string;status:string},'service'>;
function Service({data}:{data:ServiceNode['data']}){
  const Device=data.label==='Order DB'?Database:Server;
  const Status=data.status==='error'?CircleX:data.status==='observed'?CircleCheck:CircleDot;
  return <div className={'service-node '+data.status}><Handle type="target" position={Position.Left}/><Device size={14}/><span>{data.label}</span><Status size={13}/><Handle type="source" position={Position.Right}/></div>;
}
const nodeTypes={service:Service};

export function TraceGraph({trace,onEvent}:{trace:TraceView;onEvent:(id:string)=>void}){
  const nodes:ServiceNode[]=trace.nodes.map((n,i)=>({id:n.name,type:'service',position:{x:(i%3)*195,y:Math.floor(i/3)*104},data:{label:n.name,status:n.status},draggable:false,ariaLabel:n.name+' '+n.status}));
  const events=new Map(trace.timeline.map(e=>[e.id,e]));
  const relations=new Map<string,{source:string;target:string}>();
  trace.edges.forEach(edge=>{
    const source=events.get(edge.source)?.service,target=events.get(edge.target)?.service;
    if(source&&target&&source!==target) relations.set(source+'|'+target,{source,target});
  });
  const edges=[...relations].map(([id,edge])=>({...edge,id,animated:false,type:'smoothstep',
    markerEnd:{type:MarkerType.ArrowClosed,width:12,height:12,color:'#8ea297'}, style:{stroke:trace.nodes.find(n=>n.name===edge.target)?.status==='error'?'#d88458':'#5b7165',strokeWidth:1.5}}));
  return <div className="trace-graph"><ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} colorMode="dark" fitView fitViewOptions={{padding:.20,maxZoom:1.12}} minZoom={.27}
    nodesConnectable={false} panOnScroll={false} zoomOnScroll={false} onNodeClick={(_e,node)=>{
      const n=trace.nodes.find(s=>s.name===node.id);
      const id=n?.refs.at(-1);if(id)onEvent(id);
    }} onNodeDoubleClick={(_e,node)=>{const id=trace.nodes.find(s=>s.name===node.id)?.refs.at(-1);if(id)onEvent(id);}}>
    <Background gap={18} size={1} color="#333a37"/><Controls showInteractive={false}/>
  </ReactFlow></div>;
}

export function Timeline({events,onEvent}:{events:EventRecord[];onEvent:(id:string)=>void}){
  return <div className="timeline">{events.length?events.map(event=><button className="event-row" key={event.id} onClick={()=>onEvent(event.id)}><code>+{event.ms} ms</code><span className={'event-dot '+event.severity.toLowerCase()}/><span><b>{event.message}</b><small>{event.service} <span>·</span> {event.code}</small></span><span className={'pill event-level '+(event.severity==='ERROR'?'rust':event.severity==='WARN'?'amber':'')}>{event.severity}</span></button>):<div className="notice">No events were captured.</div>}</div>;
}
