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
    const text=line.trim()
    if(!text)continue
    const [,from,to,label='']=text.match(/^(\S+)(?:\s+(\S+)(?:\s+(.+))?)?$/s)
    const weight=label.length>=2&&label.startsWith('"')&&label.endsWith('"')?label.slice(1,-1):label
    const validLabel=label=>/^[\p{L}\p{N}_-]{1,12}$/u.test(label)
    if(!validLabel(from)||(to&&!validLabel(to))){
      return {error:'Dòng phải có dạng u, u v hoặc u v w.',line:index+1}
    }
    if([...weight].length>18)return {error:'Trọng số dài tối đa 18 ký tự.',line:index+1}
    vertices.add(from)
    if(to){
      vertices.add(to)
      edges.push({id:'line-'+index,from,to,weight})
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
    ...edges.map(({from,to,weight})=>{
      const edge=`${from} ${to}`
      if(!weight)return edge
      const quote=/\s/.test(weight)||(weight.startsWith('"')&&weight.endsWith('"'))
      return edge+' '+(quote?`"${weight}"`:weight)
    }),
    ...vertices.filter(node=>!connected.has(node)),
  ].join('\n')
}

const bound=(value,min,max)=>Math.max(min,Math.min(max,value))

export function moveNode(node,x,y,bounds=graphSize){
  const margin=nodeRadius+5
  node.x=bound(x,margin,bounds.width-margin)
  node.y=bound(y,margin,bounds.height-margin)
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

const naturalOrder=new Intl.Collator('en',{numeric:true}).compare

function compareVertices(a,b){
  const aNumber=/^-?\d+$/.test(a),bNumber=/^-?\d+$/.test(b)
  if(aNumber&&bNumber)return Number(a)-Number(b)||naturalOrder(a,b)
  if(aNumber!==bNumber)return aNumber?-1:1
  return naturalOrder(a,b)
}

export function treeRoot(vertices,root){
  return vertices.includes(root)?root:vertices.reduce((smallest,label)=>
    smallest==null||compareVertices(label,smallest)<0?label:smallest,null)
}

export function placeTree({vertices,edges},root){
  const adjacent=new Map(vertices.map(label=>[label,new Set()]))
  for(const {from,to} of edges){
    adjacent.get(from).add(to)
    adjacent.get(to).add(from)
  }
  const sorted=vertices.slice().sort(compareVertices)
  const roots=[treeRoot(vertices,root),...sorted].filter(label=>label!=null)
  const visited=new Set(),nodes=new Map()
  const xGap=112,yGap=114,padding=66
  let nextLeaf=0,maxDepth=0
  for(const label of roots){
    if(visited.has(label))continue
    const branch=[{label,depth:0,children:[]}]
    visited.add(label)
    // Build a spanning tree for each component and keep the other edges for rendering.
    for(const node of branch){
      for(const neighbor of [...adjacent.get(node.label)].sort(compareVertices)){
        if(visited.has(neighbor))continue
        visited.add(neighbor)
        const child={label:neighbor,depth:node.depth+1,children:[]}
        branch.push(child)
        node.children.push(child)
      }
    }
    function position(node){
      node.children.forEach(position)
      const {children,depth}=node
      const x=children.length?(nodes.get(children[0].label).x+nodes.get(children.at(-1).label).x)/2:nextLeaf++*xGap
      maxDepth=Math.max(maxDepth,depth)
      nodes.set(node.label,{x,y:depth*yGap,vx:0,vy:0})
    }
    position(branch[0])
  }
  const width=Math.max(0,nextLeaf-1)*xGap,height=maxDepth*yGap
  const bounds={width:Math.max(graphSize.width,width+2*padding),height:Math.max(graphSize.height,height+2*padding)}
  for(const node of nodes.values()){
    node.x+=(bounds.width-width)/2
    node.y+=(bounds.height-height)/2
  }
  return {nodes,bounds}
}

// Springs pull adjacent vertices together while all pairs repel.
export function tickGraph(nodes,edges,pinned,bounds=graphSize){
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
    if(label===pinned||node.locked){
      node.vx=node.vy=0
      continue
    }
    node.vx=bound((node.vx+(bounds.width/2-node.x)*.003)*.79,-14,14)
    node.vy=bound((node.vy+(bounds.height/2-node.y)*.003)*.79,-14,14)
    const x=bound(node.x+node.vx,margin,bounds.width-margin)
    const y=bound(node.y+node.vy,margin,bounds.height-margin)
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
    const endOffset=directed?18:16
    const end=`${a.x+endOffset} ${a.y-16}`
    return {
      path:`M ${start} C ${a.x-reach} ${a.y-reach} ${a.x+reach} ${a.y-reach} ${end}`,
      x:a.x+(endOffset-15)/8,y:a.y-(6*reach+31)/8,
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
    y:(start.y+2*cy+end.y)/4,
  }
}
