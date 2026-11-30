export class RingBuffer<T> {
  private data: T[]
  private cursor=0
  private count=0
  constructor(readonly capacity:number){
    if(!Number.isInteger(capacity)||capacity<1||capacity>10000)throw Error('Invalid buffer capacity.')
    this.data=new Array<T>(capacity)
  }
  push(item:T){this.data[this.cursor]=item;this.cursor=(this.cursor+1)%this.capacity;this.count=Math.min(this.capacity,this.count+1)}
  values(){return Array.from({length:this.count},(_,i)=>this.data[(this.cursor-this.count+i+this.capacity)%this.capacity]!)}
}

export type Protocol='sse'|'websocket'|'poll'
export interface TelemetrySource { protocol: Protocol; url: string }
export type ConnectionStatus='connecting'|'live'|'fallback'|'stopped'
export interface StreamOptions<T>{
  protocol:Protocol
  url:string
  decode:(payload:unknown)=>T|undefined
  sample:(sample:T)=>void
  fallback:()=>T
  status:(status:ConnectionStatus)=>void
  heartbeatMs?:number
  intervalMs?:number
  capacity?:number
}
export function backoff(attempt:number){return Math.min(30000,500*2**Math.min(16,Math.max(0,attempt)))}
export function streamUrl(protocol:Protocol, raw:string){
  const url=new URL(raw)
  if(url.username||url.password||!(protocol==='websocket'?['ws:','wss:']:['http:','https:']).includes(url.protocol))throw Error('URL does not match the transport.')
  return url.toString()
}
export function startTelemetry<T>(options:StreamOptions<T>){
  const url=streamUrl(options.protocol,options.url)
  const buffer=new RingBuffer<T>(options.capacity??120)
  const interval=options.intervalMs??2200, heartbeat=options.heartbeatMs??15000
  let stopped=false, attempt=0, version=0, live=false
  let retry:ReturnType<typeof setTimeout>|undefined, watchdog:ReturnType<typeof setTimeout>|undefined, poll:ReturnType<typeof setTimeout>|undefined
  let connection:EventSource|WebSocket|undefined, abort:AbortController|undefined
  function close(){
    version++
    clearTimeout(watchdog);clearTimeout(poll)
    if(connection){connection.onerror=null;connection.onmessage=null;if('onclose' in connection)connection.onclose=null;connection.close();connection=undefined}
    abort?.abort();abort=undefined
  }
  function fail(){
    if(stopped)return
    close();live=false;options.status('fallback')
    clearTimeout(retry);retry=setTimeout(connect,backoff(attempt++))
  }
  function pulse(){clearTimeout(watchdog);watchdog=setTimeout(fail,heartbeat)}
  function receive(value:unknown){
    if(value==='ping'||value==='pong'||(value&&typeof value==='object'&&'type' in value&&['ping','pong','heartbeat'].includes(String(value.type)))){pulse();return}
    const item=options.decode(value)
    if(item===undefined)return
    pulse();attempt=0;live=true;options.status('live');buffer.push(item);options.sample(item)
  }
  function connect(){
    if(stopped)return
    const current=++version
    options.status(attempt?'fallback':'connecting')
    pulse()
    function message(event:MessageEvent){
      if(current!==version||typeof event.data!=='string')return
      if(event.data==='ping'||event.data==='pong'){receive(event.data);return}
      let payload:unknown
      try{payload=JSON.parse(event.data)}catch{return}
      receive(payload)
    }
    async function request(){
      abort=new AbortController()
      try{
        const response=await fetch(url,{signal:abort.signal,cache:'no-store',credentials:'omit'})
        if(!response.ok)throw Error('Polling failed')
        const payload:unknown=await response.json()
        if(current!==version)return
        receive(payload)
        poll=setTimeout(request,interval)
      }catch{if(current===version)fail()}
    }
    try{
      if(options.protocol==='poll'){void request();return}
      if(options.protocol==='sse'){
        const source=new EventSource(url)
        source.addEventListener('heartbeat',()=>{if(current===version)pulse()})
        connection=source
      }else{
        const socket=new WebSocket(url)
        socket.onclose=()=>{if(current===version)fail()}
        connection=socket
      }
      connection.onmessage=message
      connection.onerror=()=>{if(current===version)fail()}
    }catch{fail()}
  }
  const fallback=setInterval(()=>{if(!live&&!stopped)options.sample(options.fallback())},interval)
  connect()
  return {buffer,stop(){if(stopped)return;stopped=true;close();clearTimeout(retry);clearInterval(fallback);options.status('stopped')}}
}
