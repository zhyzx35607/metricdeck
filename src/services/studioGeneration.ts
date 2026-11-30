import { cloneScenarioDataset } from '../data/presets'
import type { ScenarioId } from '../types/dashboard'
import { repairDashboard } from '../utils/schemaAutoFix'

const vocabulary:Record<ScenarioId,RegExp> = {
  'smart-campus':/campus|energy|solar|carbon|grid|园区|能源|零碳/gi,
  'ai-compute':/gpu|token|inference|gateway|compute|算力|推理|网关/gi,
  'supply-chain':/port|supply|logistics|shipment|交付|履约|供应链|物流/gi,
  finance:/trade|risk|finance|order book|trading|交易|金融|风控/gi,
  'agent-eval':/agent|eval|benchmark|judge|评测|智能体|雷达/gi
}
export function inferScenario(text:string):ScenarioId{
  return (Object.keys(vocabulary) as ScenarioId[]).reduce((best,id)=>
    [...text.matchAll(vocabulary[id])].length>[...text.matchAll(vocabulary[best])].length?id:best,'smart-campus' as ScenarioId)
}
export function generateOffline(text:string){
  const scenario=inferScenario(text)
  const data=cloneScenarioDataset(scenario)
  data.title=text.trim().slice(0,90)||data.title
  data.organizationTag='METRICDECK · SYNTHETIC SCENARIO'
  return {data,changes:[] as string[],scenario}
}
export async function generateWithGateway(text:string,endpoint:string,model:string,key:string,signal?:AbortSignal){
  const url=new URL(endpoint)
  if(url.protocol!=='https:'||url.username||url.password)throw Error('Enter an HTTPS chat completions endpoint.')
  const scenario=inferScenario(text)
  const example=cloneScenarioDataset(scenario)
  const response=await fetch(url,{method:'POST',credentials:'omit',redirect:'error',signal,
    headers:{'Content-Type':'application/json',...(key?{Authorization:`Bearer ${key}`}:{})},
    body:JSON.stringify({model,messages:[
      {role:'system',content:`Return only a JSON dashboard object following this example. Use fictional data. ${JSON.stringify(example)}`},
      {role:'user',content:text}
    ]})})
  if(!response.ok)throw Error(`Gateway returned HTTP ${response.status}.`)
  const result=await response.json()
  const raw=result?.choices?.[0]?.message?.content
  if(typeof raw!=='string')throw Error('Gateway did not return a dashboard.')
  const parsed:unknown=JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi,''))
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Gateway returned an invalid dashboard object.')
  return {...repairDashboard(parsed,scenario),scenario}
}
