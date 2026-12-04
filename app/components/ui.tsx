export function PageTitle({kicker,title,detail,action}:{kicker:string;title:string;detail:string;action?:React.ReactNode}){
  return <div className="page-title"><div><div className="eyebrow"><span className="signal-dot"/>{kicker}</div><h1>{title}</h1><p>{detail}</p></div>{action}</div>;
}
export function Notice({children,error=false}:{children:React.ReactNode;error?:boolean}){
  return <div className={'notice '+(error?'error':'')} role={error?'alert':'status'}>{children}</div>;
}
