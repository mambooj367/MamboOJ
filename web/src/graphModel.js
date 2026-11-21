export const graphSize={width:760,height:480}
export const nodeRadius=21
export const graphLimits={vertices:100,edges:400}
export const exampleGraph=`1 2
1 3
1 4
2 3
2 5
3 6
4 6
5 6
5 7
6 7`

export function parseGraph(source){
  const vertices=new Set(),edges=[]
  const lines=source.split(/\r?\n/)
  for(const [index,line] of lines.entries()){
    if(!line.trim())continue
    const [from,to,weight,...extra]=line.trim().split(/\s+/)
    const validLabel=label=>/^[\p{L}\p{N}_-]{1,12}$/u.test(label)
    if(extra.length||!validLabel(from)||(to&&!validLabel(to))||
      (weight&&(weight.length>18||!Number.isFinite(Number(weight))))){
      return {error:'Dòng phải có dạng u, u v hoặc u v w với trọng số là số.',line:index+1}
    }
    vertices.add(from)
    if(to){
      vertices.add(to)
      edges.push({id:'line-'+index,from,to,weight:weight??''})
    }
    if(vertices.size>graphLimits.vertices||edges.length>graphLimits.edges){
      return {error:'Giới hạn 100 đỉnh và 400 cạnh.',line:index+1}
    }
  }
  return {graph:{vertices:[...vertices],edges}}
}

export function graphText({vertices,edges}){
  const connected=new Set(edges.flatMap(({from,to})=>[from,to]))
  return [
    ...edges.map(({from,to,weight})=>weight?`${from} ${to} ${weight}`:`${from} ${to}`),
    ...vertices.filter(node=>!connected.has(node)),
  ].join('\n')
}

const bound=(value,min,max)=>Math.max(min,Math.min(max,value))

export function moveNode(node,x,y){
  const margin=nodeRadius+5
  node.x=bound(x,margin,graphSize.width-margin)
  node.y=bound(y,margin,graphSize.height-margin)
  node.vx=0
  node.vy=0
}

export function placeNodes(vertices,previous=new Map()){
  const radius=Math.min(157,48+vertices.length*12)
  return new Map(vertices.map((label,index)=>{
    if(previous.has(label))return [label,previous.get(label)]
    const angle=-Math.PI/2+2*Math.PI*index/vertices.length
    const x=graphSize.width/2+(vertices.length===1?0:Math.cos(angle)*radius*1.35)
    const y=graphSize.height/2+(vertices.length===1?0:Math.sin(angle)*radius)
    return [label,{x,y,vx:0,vy:0}]
  }))
}

// Springs pull adjacent vertices together while all pairs repel.
export function tickGraph(nodes,edges,pinned){
  const entries=[...nodes.values()]
  for(let i=0;i<entries.length;i++){
    for(let j=i+1;j<entries.length;j++){
      const a=entries[i],b=entries[j]
      const dx=b.x-a.x||.1,dy=b.y-a.y||.1
      const distance=Math.hypot(dx,dy)
      const force=3600/(distance*distance+380)+Math.max(0,53-distance)*.15
      const fx=force*dx/distance,fy=force*dy/distance
      a.vx-=fx
      a.vy-=fy
      b.vx+=fx
      b.vy+=fy
    }
  }
  for(const {from,to} of edges){
    if(from===to)continue
    const a=nodes.get(from),b=nodes.get(to)
    const dx=b.x-a.x,dy=b.y-a.y
    const distance=Math.max(1,Math.hypot(dx,dy))
    const force=(distance-130)*.018/distance
    a.vx+=dx*force
    a.vy+=dy*force
    b.vx-=dx*force
    b.vy-=dy*force
  }

  let motion=0
  const margin=nodeRadius+5
  for(const [label,node] of nodes){
    if(label===pinned){
      node.vx=node.vy=0
      continue
    }
    node.vx=bound((node.vx+(graphSize.width/2-node.x)*.003)*.79,-14,14)
    node.vy=bound((node.vy+(graphSize.height/2-node.y)*.003)*.79,-14,14)
    const x=bound(node.x+node.vx,margin,graphSize.width-margin)
    const y=bound(node.y+node.vy,margin,graphSize.height-margin)
    motion=Math.max(motion,Math.hypot(x-node.x,y-node.y))
    node.x=x
    node.y=y
  }
  return motion
}

export function groupEdges(edges){
  const groups=new Map()
  for(const edge of edges){
    const key=JSON.stringify([edge.from,edge.to].sort())
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(edge)
  }
  return [...groups.values()].flatMap(group=>group.map((edge,index)=>({
    ...edge,
    loop:index,
    bend:(index-(group.length-1)/2)*44*(edge.from<=edge.to?1:-1),
  })))
}

export function edgeShape(a,b,edge,directed){
  if(edge.from===edge.to){
    const reach=54+edge.loop*18
    const start=`${a.x-15} ${a.y-15}`
    const end=`${a.x+16+(directed?2:0)} ${a.y-16}`
    return {
      path:`M ${start} C ${a.x-reach} ${a.y-reach} ${a.x+reach} ${a.y-reach} ${end}`,
      x:a.x,y:a.y-reach*.78-5,
    }
  }

  const dx=b.x-a.x,dy=b.y-a.y
  const distance=Math.max(1,Math.hypot(dx,dy))
  const cx=(a.x+b.x)/2-dy/distance*edge.bend
  const cy=(a.y+b.y)/2+dx/distance*edge.bend
  function trim(node,inset){
    const vx=cx-node.x,vy=cy-node.y
    const length=Math.max(1,Math.hypot(vx,vy))
    const offset=Math.min(inset,length*.9)/length
    return {x:node.x+vx*offset,y:node.y+vy*offset}
  }
  const start=trim(a,nodeRadius+1),end=trim(b,nodeRadius+(directed?6:1))
  return {
    path:`M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`,
    x:(start.x+2*cx+end.x)/4,
    y:(start.y+2*cy+end.y)/4-8,
  }
}
