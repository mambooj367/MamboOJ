// The first DTQG import flattened formulae and tables to plain text. Convert only
// that format at the display boundary. Never rewrite source, samples or judge data.
import {dtqgSlugs} from './problemMetadata.js'

const formulas={
  '01C':[
    ["Nếu thực hiện của q thao tác mà ai<bi thì in ra −1 .", "Nếu ai≥bi ngay từ đầu thì in ra 0. Nếu sau cả q thao tác vẫn có ai<bi thì in ra −1."],
    ['al+1','$a_{l+1}$'],['1≤x,y≤106','1≤x≤106, 0≤y≤106']],
  '01D':[
    ["hk>hi", "hk≥hi"],["Mỗi ngọn đồi có thể nhìn thấy 100 ngọn đồi khác", "Mỗi ngọn đồi nhìn thấy tối đa 100 ngọn đồi khác"],
    ['tn−1','$t_{n-1}$'],['tN−1','$t_{N-1}$'],['1<K<N','1≤K<N'],['1<ti<109','1≤ti≤109'],['1<hi<109','1≤hi≤109']],
  '01E':[
    ['h(S)=(s1⋅Bt−1+s2⋅Bt−2+…+st)modM','$$h(S)=(s_1 B^{t-1}+s_2 B^{t-2}+\\cdots+s_t)\\bmod M$$'],
    ['k≤2n−1','$k \\le 2^n-1$'],
  ],
  '02B':[['Không có ràng buộc gì thêm #','Không có ràng buộc gì thêm']],
  '02C':[['⌊x2⌋','$\\lfloor x/2\\rfloor$'],['s≤n(n−1)2','$s \\le n(n-1)/2$']],
  '03A':[
    ['M×N<106, Q≤106','$M \\times N < 10^6$, $Q \\le 10^6$'],
    ['1≤x≤u≤M, 1≤y≤v≤N','$1 \\le x \\le u \\le M$, $1 \\le y \\le v \\le N$'],
  ],
  '03D':[['1 pos val (','- `1 pos val` ('],['. 2 l r k (','.\n- `2 l r k` ('],['tổng k -th power','tổng lũy thừa bậc k'],['(A[i]+A[j])k','$(A[i]+A[j])^k$']],
  '03E':[['Nếu một viên bi trùng với vị trí của một cái hố thì viên bi đó sẽ rơi vào hố và biến mất.',
    'Một viên bi rơi vào hố và biến mất ngay khi trùng vị trí với hố, kể cả ở thời điểm ban đầu.']],
  '03F':[['. biểu thị đèn ở ô đó đang tắt. * biểu thị đèn ở ô đó đang bật.', '- `.` biểu thị đèn tắt.\n- `*` biểu thị đèn bật.\n\n']],
  '04B':[
    ["a[j]=(x+(j−l)⋅y)mod4", "$a[j]=(x+(j-l)\\cdot y)\\bmod 4$"],["0≤x≤y≤3", "0≤x,y≤3"],
    ['ai+1','$a_{i+1}$']],
  '04F':[['trạm xạc','trạm sạc']],
  '05A':[[' L : Robot','\n\n- `L`: Robot'],[' R : Robot','\n- `R`: Robot'],['. Một điểm xuất phát','.\n\nMột điểm xuất phát']],
  '05B':[['P(l,r)=(∑i=lrai)2−c','$$P(l,r)=\\left(\\sum_{i=l}^{r} a_i\\right)^2-c$$'],[')2−5',')²−5']],
  '06A':[
    ["∑ai>0, ∑|ai|≤105", "$\\sum_i a_i > 0$, $\\sum_i |a_i| \\le 10^5$"],

    ['∑j=xi−1+1xiaj>0','- $\\sum_{j=x_{i-1}+1}^{x_i} a_j > 0$'],
    ['∑j=xi−1+1xiaj≤∑j=xi+1xi+1aj','\n- $\\sum_{j=x_{i-1}+1}^{x_i} a_j \\le \\sum_{j=x_i+1}^{x_{i+1}} a_j$'],
    ['0=x0<x1<x2<…<xk−1<xk=n','$0=x_0<x_1<x_2<\\cdots<x_{k-1}<x_k=n$'],
  ],
  '08A':[['x1+xk+1+2x2k+1+3x3k+1+…','\n\n$$x_1+x_{k+1}+2x_{2k+1}+3x_{3k+1}+\\cdots$$']],
  '08C':[['pi+1','$p_{i+1}$'],['\\lt và \\gt','`<` và `>`'],['> và <','`>` và `<`'],['ti=<','tᵢ = `<`'],['ti=>','tᵢ = `>`']],
  '08D':[['AM×N','$A_{M \\times N}$']],
  '09C':[
    ['và m tuyến đường hai chiều','và n tuyến đường hai chiều'],
    ['Dòng đầu gồm hai số nguyên n và m (4≤n≤105) , là số nút giao thông và số tuyến đường kết nối trực tiếp.',
      'Dòng đầu chứa số nguyên n (4≤n≤105), vừa là số nút giao thông vừa là số tuyến đường.'],
    ['Trong m dòng tiếp theo','Trong n dòng tiếp theo'],
  ],
  '09F':[['d(Ti,Pj)+d(Pj,Ti+1)≤2d(Ti,Ti+1)','$$d(T_i,P_j)+d(P_j,T_{i+1}) \\le 2d(T_i,T_{i+1})$$']],
  '10B':[['Số lượng ký tự a bằng số lượng ký tự b . Với mọi tiền tố','- Số lượng ký tự a bằng số lượng ký tự b.\n- Với mọi tiền tố'],['. Nói cách khác, xét','.\n\nNói cách khác, xét'],['chọn hai ký tự khác nhau trong xâu','chọn hai ký tự khác nhau đứng kề nhau trong xâu']],
  '10C':[['Ai′,j′−Ai,j≥D',"$A_{i',j'}-A_{i,j} \\ge D$"]],
  '10E':[['trung bình cộng bằng 32','trung bình cộng bằng $\\frac{3}{2}$'],['al+al+1+…+arr−l+1=a1+a2+…+ann','$$\\frac{a_l+a_{l+1}+\\cdots+a_r}{r-l+1}=\\frac{a_1+a_2+\\cdots+a_n}{n}$$'],['al+1','$a_{l+1}$']],
  '11A':[
    ['Nếu tất cả các giá trị thứ nhất đúng: được 50% số điểm của test;', '- Đúng toàn bộ cột thứ nhất được **50%** số điểm của test.'],
    [' Nếu tất cả các giá trị thứ hai đúng: được 50% số điểm của test.', '\n- Đúng toàn bộ cột thứ hai được **50%** số điểm của test.'],
  ],
  '11D':[['tmax=max1≤j≤Ktj','$t_{\\max}=\\max_{1 \\le j \\le K} t_j$'],['tmax','$t_{\\max}$']],
  '11C':[['ai+1','$a_{i+1}$'],['ai+2','$a_{i+2}$'],['aj−1','$a_{j-1}$']],
  '11E':[['Như hình trên: ','']],
  '12A':[['25<N≤106','25<N≤109']],
  '12B':[['∑i=1n(ai×bi)=a1×b1+a2×b2+⋯+an×bn','\n\n$$\\sum_{i=1}^{n} a_i b_i=a_1 b_1+a_2 b_2+\\cdots+a_n b_n$$']],
  '14C':[['d(u1,u2)+d(u2,u3)+…+d(um−1,um)','$$d(u_1,u_2)+d(u_2,u_3)+\\cdots+d(u_{m-1},u_m)$$']],
  '16B':[['testcase','bộ dữ liệu']],
  '16F':[['hai địa điểm bất kỳ có duy nhất một tuyến đường','giữa hai địa điểm bất kỳ có nhiều nhất một tuyến đường trực tiếp']],
  '16D':[['as×as+1×…×at=lcm(as,as+1,…,at)','$$a_s \\times a_{s+1} \\times \\cdots \\times a_t = \\operatorname{lcm}(a_s,a_{s+1},\\ldots,a_t)$$'],['as,as+1,…,at','$a_s,a_{s+1},\\ldots,a_t$'],['ali,ali+1,…,ari','$a_{l_i},a_{l_i+1},\\ldots,a_{r_i}$']],
  '13B':[['al+1','$a_{l+1}$'],['al+2','$a_{l+2}$'],['ar−1','$a_{r-1}$']],
  '12C':[
    ["là giá trị n nhỏ nhất sao cho n! chia hết cho", "là số nguyên không âm n nhỏ nhất sao cho n! chia hết cho"],
    ['có tới T=105 truy vấn','có tới 106 truy vấn'],['chia hết cho ak (n!:ak )','chia hết cho $a^k$'],['a^k.','$a^k$.']],
  '06C':[["có độ dài bất kì", "có độ dài nguyên dương"]],
  '06D':[["degu", "$\\deg(u)$"]],
  '07A':[["⌊ai/d⌋", "$\\lfloor a_i/d\\rfloor$"],["aimodd", "$a_i \\bmod d$"]],
  '12E':[["Ở mức năng lượng cực lớn này,", "Riêng trong subtask 5, khi cả a và b đều lớn hơn 106,"]],
  '13C':[["aai,", "$a_{a_i}$,"]],
}

// Some source files hard-wrapped the text in the middle of sentences.
const unwrap=text=>text.replace(/(?<!\n)\n(?!\n)/g,' ')

function typeset(text,code){
  text=unwrap(text)
  for(const [from,to] of formulas[code]??[])text=text.replaceAll(from,()=>to)
  return text.replaceAll(' lt;',' <').replaceAll(' gt;',' >')
    .replace(/(\$\$[^\n]+?\$\$) *\.(?=\n|$)/g,'$1')
    .replace(/(^|\s)Chú ý:/g,'$1**Chú ý:**')
    .replaceAll('s1s2…sn','$s_1 s_2 \\ldots s_n$')
    .replaceAll(',…,',', …, ')
    .replace(/,(?=\$)/g,', ')
    .replace(/ +([.,;:!?)]|$)/gm,'$1')
    .replace(/\( +/g,'(')
    .replace(/([.?!]) +(Yêu cầu:|Lưu ý:|Loại \d|Cách \d|Cụm \d|Bước \d)/g,'$1\n\n$2')
    .replace(/^(Yêu cầu|Lưu ý|Ví dụ(?: \d+)?|Giới hạn chung|Các giới hạn chung):/gm,'**$1:**')
    .replace(/(?:^|(?<=\.) )([1-5] (?:pos val|l r k|u [vk]|v k|x c|x)):/gm,'\n- `$1`:')
    .split(/(\$\$[^\n]+?\$\$|\$[^\n$]+\$|`[^`\n]*`)/g)
    .map((part,index)=>index%2?part:plainMath(part,code)).join('').trim()
}

function plainMath(text,code){
  return text
    .replace(/\b109\+7\b/g,()=>'$10^9 + 7$')
    .replace(/([αβ])([12μνlk])/g,(_,base,index)=>'$'+base+'_{'+index+'}$')
    .replace(/\b10(100|18|12|[2-9]|−4)\b/g,(_,power)=>'$10^{'+power.replace('−','-')+'}$')
    .replace(/(?<![\p{L}\d_])([AMw])([iu]),([jv]|\d+|N)(?![\p{L}\d_])/gu,'$$$1_{$2,$3}$$')
    .replace(/(?<![\p{L}\d_])([a-zA-Z])([0-9]+|[ijklrstu]|[nNmMKQ])(?![\p{L}\d_])/gu,(token,base,index,pos,source)=>{
      // Ordinary Vietnamese words and file names must stay plain.
      if(token==='an'&&/^ (toàn|ninh)/.test(source.slice(pos+2)))return token
      if(token==='ai'&&code==='04E'&&source.slice(pos+2).startsWith(' có thể'))return token
      if(token==='di'&&code!=='02C')return token
      if(token==='bi'&&code==='03E')return token
      if(token==='vi'&&!['04C','10D','10H','16C','17B','17F'].includes(code))return token
      if(!/\d/.test(index)&&!indexed.has(token))return token
      return '$'+base+'_{'+index+'}$'
    })
    .replace(/([\w\])|$]) *(≤|≥|<|>|≠|=|×|⋅|→) *(?=[\w(\[|$−])/g,'$1 $2 ')
    .replace(/([\w\])|$]),(?=[\w($])/g,'$1, ')
}

const indexed=new Set('ai aj al ar an aN ak au av dn vn pN tK xq bi bn ci cn di dj fi gi gn hi hj hk hn hN ik jk li lk pi pj pn ri rk si sj sn st sN ti tk tn ui uj ut vi vj vt wi wj wn xi xj xs xk xn yi yj ys yn us vs Ai AN At Bi Ci Di Hi HN Pi Ti Ui Vi Wi WQ'.split(' '))

function subtasks(code,line){
  if(code==='01D'){
    // This paper puts the percentage after the condition.
    return [...line.matchAll(/ (\d) (.+?) (\d+)(?= \d |$)/g)].map(([,id,condition,weight])=>({id,condition,weight}))
  }
  return [...line.matchAll(/ (\d+) (\d+)% (.+?)(?= \d+ \d+% |$)/g)].map(([,id,weight,condition])=>({id,weight,condition}))
}

function io(text){
  const body=unwrap(text).replace(/^[^\n]*?\.INP(?: có cấu trúc như sau| có cấu trúc| gồm)?[.:]?\s*/,'')
    .replace(/^[^\n]*?\.OUT(?: có cấu trúc như sau| có cấu trúc| gồm(?=:|\n))?[.:]?\s*/,'')
    .replace(/([.;:]) +(?=(?:Dòng (?:đầu|hai|ba|thứ|tiếp|\d)|[NnQqTtmMk](?:−1)? dòng (?:sau|tiếp)|Trong [NmMQn] dòng|Dữ liệu (?:đảm|bảo)|Các số trên))/g,'$1\n\n')
  return body.replace(/^([a-zà-ỹ])(?=[a-zà-ỹ])/u,c=>c.toUpperCase())
}

export function formatDtqg(problem){
  if(!dtqgSlugs.includes(problem.slug))return null
  if([problem.statement,problem.input_format,problem.output_format].some(t=>/\$\$|^#{1,6} |^\|.*\|$/m.test(t)))return null
  const code=problem.slug.slice(-3)
  const paragraphs=(problem.constraints??'').replace(' Các giới hạn chung:', '\n\nCác giới hạn chung:').split(/\n\s*\n/)
  const line=paragraphs.find(p=>p.startsWith('Subtask '))
  if(!line && !(code==='15F'&&!problem.constraints))return null
  const rows=line?subtasks(code,line):[]
  if(line&&(!rows.every((r,i)=>Number(r.id)===i+1)||rows.reduce((s,r)=>s+Number(r.weight),0)!==100))return null
  const general=[],explanation=[]
  for(const p of paragraphs){
    if(!p||p===line)continue
    if(/^(?:Các giới hạn chung:|Gọi D là)/.test(p))general.push(p)
    else explanation.push(p)
  }
  const format=text=>typeset(text,code)
  const [out,note]=(problem.output_format??'').split(/\n\n(?=Tên tệp trong đề gốc:)/)
  const input=problem.input_format??''
  // 09C repeats the entire output section at the end of its input.
  const inputBody=code==='09C'&&out&&input.endsWith(out)?input.slice(0,-out.length):input
  const [examples,scoring]=explanation.join('\n\n').split('Cách chấm:')
  return {
    statement:format(problem.statement??''),
    input_format:format(io(inputBody)),
    output_format:format(io(out)),
    constraints:format(general.join('\n\n')),
    rows:rows.map(r=>({...r,condition:format(r.condition)})),
    explanation:format(examples),
    scoring:scoring&&format(scoring),
    note,
  }
}
