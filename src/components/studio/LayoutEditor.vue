<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { chartNames, columns, rows, kinds, defaultLayout, LayoutHistory, parseLayout, type ChartKind, type LayoutCard } from '../../utils/layout'
import { triggerFileDownload } from '../../utils/snapshot'
const props=defineProps<{ editing:boolean; scenario:string }>()
const history=shallowRef(new LayoutHistory(defaultLayout(props.scenario)))
const cards=ref(history.value.current), status=ref(''), kind=ref<ChartKind>('radar'), grid=ref<HTMLElement>()
const revision=ref(0)
const canUndo=computed(()=>{void revision.value; return history.value.canUndo})
const canRedo=computed(()=>{void revision.value; return history.value.canRedo})
function sync(){cards.value=history.value.current;revision.value++;status.value=''}
watch(()=>props.scenario,id=>{history.value=new LayoutHistory(defaultLayout(id));sync()})
function commit(next:LayoutCard[]){try{history.value.commit(next);sync()}catch(e){status.value=(e as Error).message}}
function change(card:LayoutCard, patch:Partial<LayoutCard>){commit(cards.value.map(c=>c.id===card.id?{...c,...patch}:c))}
function adjust(card:LayoutCard,key:'x'|'y'|'w'|'h',event:Event){
  const target=event.target as HTMLInputElement
  change(card,{[key]:Number(target.value)})
  if(status.value) target.value=String(card[key]+(key==='x'||key==='y'?1:0))
}
function position(card:LayoutCard,key:'x'|'y'|'w'|'h',event:Event){
  if(key==='x'||key==='y'){
    const target=event.target as HTMLInputElement
    change(card,{[key]:Number(target.value)-1})
    if(status.value) target.value=String(card[key]+1)
  }else adjust(card,key,event)
}
function add(){
  for(let y=0;y<rows;y++) for(let x=0;x<columns;x++){
    if(cards.value.some(c=>x>=c.x&&x<c.x+c.w&&y>=c.y&&y<c.y+c.h))continue
    commit([...cards.value,{id:crypto.randomUUID(),kind:kind.value,x,y,w:1,h:1}]);return
  }
  status.value='Grid is full. Remove or shrink a card first.'
}
type Drag={card:LayoutCard; sx:number;sy:number; resize:boolean; dx:number;dy:number}
const drag=ref<Drag>()
function begin(event:PointerEvent,card:LayoutCard,resize:boolean){
  if(event.button!==0)return
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  drag.value={card,sx:event.clientX,sy:event.clientY,resize,dx:0,dy:0}
}
function move(event:PointerEvent){
  if(!drag.value||!grid.value)return
  const rect=grid.value.getBoundingClientRect()
  drag.value.dx=Math.round((event.clientX-drag.value.sx)/rect.width*columns)
  drag.value.dy=Math.round((event.clientY-drag.value.sy)/rect.height*rows)
}
function finish(event:PointerEvent){
  move(event)
  const d=drag.value;drag.value=undefined
  if(d)change(d.card,d.resize?{w:d.card.w+d.dx,h:d.card.h+d.dy}:{x:d.card.x+d.dx,y:d.card.y+d.dy})
}
function style(c:LayoutCard){
  const d=drag.value?.card.id===c.id?drag.value:undefined
  const x=Math.min(columns-c.w,Math.max(0,c.x+(d&&!d.resize?d.dx:0))), y=Math.min(rows-c.h,Math.max(0,c.y+(d&&!d.resize?d.dy:0)))
  const w=Math.min(columns-x,Math.max(1,c.w+(d?.resize?d.dx:0))), h=Math.min(rows-y,Math.max(1,c.h+(d?.resize?d.dy:0)))
  return {gridColumn:`${x+1} / span ${w}`,gridRow:`${y+1} / span ${h}`,zIndex:d?2:undefined}
}
async function importFile(event:Event){
  const input=event.target as HTMLInputElement, file=input.files?.[0]
  try{if(file){if(file.size>100000)throw Error('Layout file exceeds 100 KB.');commit(parseLayout(await file.text()))}}
  catch(e){status.value=(e as Error).message}
  finally{input.value=''}
}
function shortcut(event:KeyboardEvent){
  if(!(event.ctrlKey||event.metaKey)||event.key.toLowerCase()!=='z'||(event.target as HTMLElement).matches('input,textarea,select,[contenteditable]'))return
  event.preventDefault()
  if(event.shiftKey)history.value.redo();else history.value.undo()
  sync()
}
</script>
<template>
  <section class="layout-editor" aria-label="Dashboard grid" @keydown="editing && shortcut($event)">
    <div v-if="editing" class="layout-tools" data-snapshot-exclude>
      <button :disabled="!canUndo" @click="history.undo();sync()">Undo</button>
      <button :disabled="!canRedo" @click="history.redo();sync()">Redo</button>
      <select v-model="kind" aria-label="New chart type"><option v-for="k in kinds" :key="k" :value="k">{{ chartNames[k] }}</option></select>
      <button @click="add">Add chart</button>
      <button @click="triggerFileDownload('metricdeck-layout.json',JSON.stringify(cards,null,2),'application/json')">Export layout</button>
      <label>Import layout <input type="file" accept=".json,application/json" @change="importFile" /></label>
      <output aria-live="polite">{{ status }}</output>
    </div>
    <div ref="grid" class="dashboard-grid" :class="{editing}">
      <div v-for="card in cards" :key="card.id" class="dashboard-slot" :style="style(card)" :data-card="card.kind">
        <div v-if="editing" class="card-tools" data-snapshot-exclude>
          <button aria-label="Drag to move card" @pointerdown="begin($event,card,false)" @pointermove="move" @pointerup="finish" @pointercancel="drag=undefined">↔</button>
          <select :value="card.kind" aria-label="Replace chart" @change="change(card,{kind:($event.target as HTMLSelectElement).value as ChartKind})"><option v-for="k in kinds" :key="k" :value="k">{{ chartNames[k] }}</option></select>
          <label v-for="(key,i) in (['x','y','w','h'] as const)" :key="key">{{ ['Col','Row','W','H'][i] }} <input type="number" min="1" :aria-label="['Column','Row','Width','Height'][i]" :value="card[key]+(i<2?1:0)" @change="position(card,key,$event)" /></label>
          <button aria-label="Drag to resize card" @pointerdown="begin($event,card,true)" @pointermove="move" @pointerup="finish" @pointercancel="drag=undefined">↘</button>
          <button aria-label="Remove card" @click="commit(cards.filter(c=>c.id!==card.id))">×</button>
        </div>
        <div class="chart-slot"><slot :kind="card.kind" /></div>
      </div>
    </div>
  </section>
</template>
<style scoped>
.layout-editor { display:flex; flex-direction:column; gap:8px; min-height:0; }
.dashboard-grid { flex:1; min-height:0; display:grid; grid-template-columns:repeat(12,minmax(0,1fr)); grid-template-rows:repeat(6,minmax(0,1fr)); gap:12px; }
.dashboard-grid.editing { background:var(--bg-subtle); }
.dashboard-slot { overflow:hidden; display:flex; flex-direction:column; min-height:0; min-width:0; }
.chart-slot { flex:1; min-height:0; overflow:hidden; }
.layout-tools,.card-tools { display:flex; gap:6px; align-items:center; flex-wrap:wrap; padding:5px; color:var(--text-primary); background:var(--bg-panel); }
.card-tools button { touch-action:none; }
.card-tools input { width:40px; }
</style>
