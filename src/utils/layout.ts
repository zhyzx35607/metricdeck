export const kinds = ['rose','alerts','spatial','trend','sankey','radar','flame','topology','box','gauge','goal'] as const
export type ChartKind = typeof kinds[number]
export interface LayoutCard { id:string; kind:ChartKind; x:number; y:number; w:number; h:number }
export const columns=12, rows=6
export const chartNames:Record<ChartKind,string>={rose:'Workload mix',alerts:'Operations log',spatial:'Capacity grid',trend:'Trend',sankey:'Routing',radar:'Benchmark',flame:'Request traces',topology:'Topology',box:'Percentiles',gauge:'SLA',goal:'Goal pacing'}
export function defaultLayout(id:string): LayoutCard[] {
  const charts:ChartKind[] = ({
    'smart-campus':['rose','gauge','spatial','topology','trend','alerts'],
    'ai-compute':['sankey','flame','box','topology','gauge','trend'],
    'supply-chain':['sankey','spatial','gauge','rose','trend','alerts'],
    finance:['flame','box','topology','sankey','trend','alerts'],
    'agent-eval':['radar','box','gauge','topology','trend','alerts']
  } as Record<string,ChartKind[]>)[id] ?? ['sankey','radar','flame','topology','box','gauge']
  return charts.map((kind,i)=>({id:`card-${i}`,kind,x:i%3*4,y:Math.floor(i/3)*3,w:4,h:3}))
}
export function overlaps(a:LayoutCard,b:LayoutCard) {
  return a.x<b.x+b.w && b.x<a.x+a.w && a.y<b.y+b.h && b.y<a.y+a.h
}
export function parseLayout(raw:unknown):LayoutCard[] {
  const value:unknown=typeof raw==='string'?JSON.parse(raw):raw
  if(!Array.isArray(value)||value.length>columns*rows) throw Error('Expected a layout array of up to 72 cards.')
  const result:LayoutCard[]=[]
  for(const c of value) {
    if(!c||typeof c.id!=='string'||!c.id||!kinds.includes(c.kind)||![c.x,c.y,c.w,c.h].every(Number.isInteger)||c.x<0||c.y<0||c.w<1||c.h<1||c.x+c.w>columns||c.y+c.h>rows) throw Error('Invalid card type or position outside the 12 × 6 grid.')
    if(result.some(other=>other.id===c.id||overlaps(other,c))) throw Error('Cards must have unique IDs and cannot overlap.')
    result.push({id:c.id,kind:c.kind,x:c.x,y:c.y,w:c.w,h:c.h})
  }
  return result
}
export class LayoutHistory {
  private past:LayoutCard[][]=[]
  private future:LayoutCard[][]=[]
  private cards:LayoutCard[]
  constructor(initial:LayoutCard[]) {this.cards=parseLayout(initial)}
  get current(){return this.cards.map(c=>({...c}))}
  get canUndo(){return !!this.past.length}
  get canRedo(){return !!this.future.length}
  commit(cards:LayoutCard[]){
    const next=parseLayout(cards)
    if(JSON.stringify(next)===JSON.stringify(this.cards)) return
    this.past.push(this.cards)
    if(this.past.length>50) this.past.shift()
    this.cards=next
    this.future=[]
  }
  undo(){const previous=this.past.pop(); if(previous){this.future.push(this.cards);this.cards=previous}}
  redo(){const next=this.future.pop(); if(next){this.past.push(this.cards);this.cards=next}}
}
