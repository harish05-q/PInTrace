/** Relay local browser requests in environments with isolated browser loopback. */
export async function relay(call,base,params){
  const {request,requestId}=params;
  try {
    const headers=new Headers(request.headers);
    headers.delete('host');
    headers.delete('connection');
    headers.delete('content-length');
    const response=await fetch(base+new URL(request.url).pathname+new URL(request.url).search,{
      method:request.method,headers,body:request.postData,redirect:'manual',signal:AbortSignal.timeout(15000),
    });
    const responseHeaders=[...response.headers].filter(([name])=>!['content-encoding','content-length','transfer-encoding','connection'].includes(name));
    const body=Buffer.from(await response.arrayBuffer()).toString('base64');
    await call('Fetch.fulfillRequest',{requestId,responseCode:response.status,body,
      responseHeaders:responseHeaders.map(([name,value])=>({name,value}))});
  } catch (error) {
    console.error('Local browser relay:',error.message);
    await call('Fetch.failRequest',{requestId,errorReason:'Failed'});
  }
}
