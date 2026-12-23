import React,{useEffect,useRef,useState} from 'react'
import {useLanguage} from './language'
import {Icon,Link,PageTitle} from './ui'
import logo from './onlynho/logo.png'
import whiteboard from './onlynho/whiteboard.png'
import workspace from './onlynho/workspace.png'
import graph from './onlynho/graph.png'
import math from './onlynho/math.png'
import './onlyNhoDownload.css'

const downloads='https://raw.githubusercontent.com/mambooj367/OnlyNho/732cb450eb3eb45d5f4bf2711841b4bca954d11f'
const installer=downloads+'/OnlyNho-Setup-3.1.1-Win64.exe'
const linux=downloads+'/OnlyNho-3.1.1-preview-linux-x64.tar.gz'
const linuxSetup=linux.replace('.tar.gz','.run')
const release='https://github.com/mambooj367/OnlyNho/releases/tag/v3.1.1'

export default function OnlyNhoDownload({privacy}){
 const {language}=useLanguage(),en=language==='en'
 const [preview,setPreview]=useState(null)
 if(privacy)return <OnlyNhoPrivacy en={en}/>
 const inspect=(src,title,lazy=false)=>
  <button type="button" className="onlynho-preview" aria-haspopup="dialog"
    aria-label={(en?'Enlarge image · ':'Phóng to ảnh · ')+title} onClick={()=>setPreview({src,title})}>
    <img src={src} alt={title} loading={lazy?'lazy':'eager'} width="1440" height="900"/>
  </button>
 return <>
  <section className="panel onlynho-download-hero">
   <div className="onlynho-name">
    <div className="onlynho-brand">
     <img src={logo} alt="" width="46" height="46"/><h1>OnlyNho</h1><span className="badge subtle">3.1.1</span>
    </div>
    <a className="textlink" href={release} target="_blank" rel="noreferrer">{en?'Release notes':'Thông tin phiên bản'} <Icon name="arrow" size={15}/></a>
    <div className="onlynho-packages">
     <a className="button" href={installer} referrerPolicy="no-referrer" aria-label={en?'Download OnlyNho for Windows 10 / 11 x64':'Tải OnlyNho cho Windows 10 / 11 x64'}>
      <Icon name="download"/><span>Windows 10 / 11<small>x64 · EXE · {en?'41.1':'41,1'} MiB</small></span>
     </a>
     <a className="button secondary" href={linux} referrerPolicy="no-referrer" aria-label={en?'Download OnlyNho Linux x64 Preview':'Tải OnlyNho Linux x64 Preview'}>
      <Icon name="download"/><span>Linux Preview<small>x64 · TAR.GZ · {en?'40.1':'40,1'} MiB</small></span>
     </a>
    </div>
   </div>
   <div className="onlynho-showcase">
    {inspect(workspace,en?'Split view · Dijkstra’s algorithm':'Chia đôi · Thuật toán Dijkstra')}
    <div className="onlynho-gallery">{[
     [whiteboard,en?'Whiteboard':'Bảng vẽ',en?'Sketch a recurrence with a table and sample code. Export your work as a transparent PNG.':'Minh họa dãy Fibonacci bằng bảng số và mã mẫu. Xuất bài giải thành ảnh PNG nền trong suốt.'],
     [graph,en?'Graph editor':'Đồ thị',en?'Enter weighted edges and highlight the shortest path between two vertices.':'Nhập danh sách cạnh có trọng số và tô màu đường đi ngắn nhất giữa hai đỉnh.'],
     [math,en?'Math symbols':'Ký hiệu toán học',en?'Press Ctrl + M while editing text to choose from 164 symbols, including sums, roots and subscripts.':'Nhấn Ctrl + M khi gõ chữ để chọn trong 164 ký hiệu, gồm dấu tổng, căn và chỉ số.'],
    ].map(([src,title,description])=><figure key={src}>{inspect(src,title,true)}<figcaption><h2>{title}</h2><p>{description}</p></figcaption></figure>)}</div>
   </div>
  </section>
  {preview&&<ImageInspector image={preview} en={en} onClose={()=>setPreview(null)}/>}
  <div className="onlynho-download-note">
   <Link className="textlink" to="tools/privacy">{en?'OnlyNho privacy':'Quyền riêng tư OnlyNho'}</Link>
   <small><a className="textlink" href={linuxSetup} referrerPolicy="no-referrer">{en?'Linux installer (.run)':'Bộ cài Linux (.run)'}</a> · glibc · X11 / XWayland · <a className="textlink" href={downloads+'/SHA256SUMS.txt'} target="_blank" rel="noreferrer" aria-label="SHA-256 OnlyNho">SHA-256</a></small>
  </div>
 </>
}

function OnlyNhoPrivacy({en}){
 return <>
  <PageTitle title={en?'OnlyNho privacy':'Quyền riêng tư OnlyNho'} subtitle="OnlyNho 3.1.1 · Windows / Linux"/>
  <article className="panel article">
   <h2>{en?'Local data':'Dữ liệu trên máy'}</h2>
   <p>{en?'OnlyNho works offline without an account. Drawings, inserted images, graph data and settings are saved locally. The app does not upload them to MamboOJ.':'OnlyNho hoạt động ngoại tuyến và không yêu cầu tài khoản. Ứng dụng lưu bản vẽ, ảnh đã chèn, dữ liệu đồ thị và tùy chọn trên máy, không tải chúng lên máy chủ MamboOJ.'}</p>
   <p>{en?'On Windows, drafts are stored in ':'Trên Windows, bản nháp nằm trong '}<code>%LOCALAPPDATA%&#92;OnlyNho&#92;Preview2</code>.</p>
   <p>{en?'On Linux, the default draft folder is ':'Trên Linux, thư mục bản nháp mặc định là '}<code>~/.local/share/OnlyNho/Preview2</code>. {en?'If XDG_DATA_HOME is set, OnlyNho uses ':'Nếu bạn đã đặt XDG_DATA_HOME, OnlyNho dùng '}<code>$XDG_DATA_HOME/OnlyNho/Preview2</code>.</p>
   <p>{en?'Anyone with access to these files can read them. To remove local data, back up your work, close OnlyNho and delete the draft folder. Exported files are kept separately in the locations you chose.':'Người có quyền truy cập các tệp này có thể đọc nội dung. Để xóa dữ liệu cục bộ, hãy sao lưu tài liệu cần giữ, đóng OnlyNho rồi xóa thư mục bản nháp. Các tệp bạn đã xuất vẫn nằm ở nơi bạn chọn lưu.'}</p>
   <h2>{en?'Downloads':'Tải ứng dụng'}</h2>
   <p>{en?'GitHub hosts the download and may process connection data such as your IP address. See the ':'GitHub cung cấp tệp tải xuống và có thể xử lý dữ liệu kết nối như địa chỉ IP. Xem '}<a className="textlink" href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">{en?'GitHub Privacy Statement':'chính sách quyền riêng tư của GitHub'}</a>.</p>
   <Link className="textlink" to="tools">{en?'Back to OnlyNho':'Quay lại OnlyNho'}</Link>
  </article>
 </>
}

function ImageInspector({image,en,onClose}){
 const ref=useRef(null),[zoom,setZoom]=useState(1)
 useEffect(()=>{const dialog=ref.current;dialog.showModal();return()=>{if(dialog.open)dialog.close()}},[])
 return <dialog ref={ref} className="onlynho-inspector panel" aria-label={en?'Image preview':'Xem ảnh lớn'} onClose={onClose} onClick={event=>{if(event.target===event.currentTarget)onClose()}}>
  <header><strong>{image.title}</strong><div className="inline">
   <button type="button" className="icon-btn" aria-label={en?'Zoom out':'Thu nhỏ'} disabled={zoom<=1} onClick={()=>setZoom(value=>Math.max(1,value-.25))}><Icon name="minus"/></button>
   <span>{Math.round(zoom*100)}%</span>
   <button type="button" className="icon-btn" aria-label={en?'Zoom in':'Phóng to'} disabled={zoom>=3} onClick={()=>setZoom(value=>Math.min(3,value+.25))}><Icon name="plus"/></button>
   <button type="button" className="icon-btn" aria-label={en?'Close':'Đóng'} onClick={onClose}><Icon name="close"/></button>
  </div></header>
  <div className="onlynho-inspector-view"><img src={image.src} alt={image.title} style={{width:(zoom*100)+'%'}}/></div>
 </dialog>
}
