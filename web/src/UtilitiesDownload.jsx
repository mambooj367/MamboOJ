import React,{useEffect,useRef,useState} from 'react'
import {useLanguage} from './language'
import {Icon,PageTitle} from './ui'
import release from '../../desktop/release.json'
import './utilitiesDownload.css'

const linuxArchive='MamboOJ-Utilities-linux-x64.tar.gz'

export default function UtilitiesDownload(){
 const {language}=useLanguage(),en=language==='en'
 const [preview,setPreview]=useState(null)
 const inspectProps=title=>({role:'button',tabIndex:0,'aria-haspopup':'dialog',title:en?'Double-click to inspect':'Nhấp đúp để xem ảnh lớn',onDoubleClick:event=>setPreview({src:event.currentTarget.src,title}),onKeyDown:event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setPreview({src:event.currentTarget.src,title})}}})
 return <>
  <PageTitle title="MamboOJ Utilities" subtitle={en?'Your workspace for algorithms and ideas on Windows and Linux.':'Không gian phác thảo thuật toán và ý tưởng trên Windows và Linux.'}/>
  <section className="panel utilities-download-hero">
   <div><span className="badge subtle">Windows 10 / 11 · x64</span><h2>{en?'More room for your ideas':'Thêm không gian cho ý tưởng'}</h2>
    <p>{en?'Draw, write notes and explore graphs in a standalone desktop app. Work offline and keep your drafts on your computer.':'Vẽ, ghi chú và khám phá đồ thị trong ứng dụng riêng trên máy tính. Làm việc ngoại tuyến, lưu bản nháp ngay trên máy của bạn.'}</p>
    <div className="inline">
      <a className="button" href="/downloads/MamboOJ-Utilities-win-x64.exe" download><Icon name="download"/>{en?'Download for Windows':'Tải cho Windows'}</a>
      <a className="button" href={'/downloads/'+linuxArchive} download><Icon name="download"/>{en?'Download Linux x64':'Tải Linux x64'}</a>
      <a className="button secondary" href="https://apps.microsoft.com/detail/9P2G1TVC1ZPX" target="_blank" rel="noreferrer">Microsoft Store</a>
    </div>
    <small>{en?'Portable EXE · No installation required':'EXE Portable · Không cần cài đặt'}</small>
    <details className="utilities-linux-help">
      <summary>{en?'Run on Linux · Ubuntu 24.04 x64':'Cách chạy trên Linux · Ubuntu 24.04 x64'}</summary>
      <p>{en?'Install WebKitGTK if needed, then run these commands in the download folder.':'Cài WebKitGTK nếu máy chưa có, rồi chạy các lệnh sau tại thư mục tải về.'}</p>
      <pre><code>{'sudo apt install libwebkit2gtk-4.1-0\ntar -xzf '+linuxArchive+'\n./MamboOJ-Utilities-linux-x64/mambooj-utilities'}</code></pre>
      <a className="textlink" href={'/downloads/'+linuxArchive+'.sha256'} download>SHA-256</a>
    </details>
   </div>
   <img {...inspectProps("Whiteboard")} src={'/utilities-previews/whiteboard.png?v='+release.version+'-owner-layout-1'} alt="MamboOJ Utilities Whiteboard" width="1440" height="900"/>
  </section>
  <section className="panel home-workspace">
   <div>
    <h2>OnlyNho 3.0.0 · Windows x64</h2>
    <p>{en?'Draw, insert math symbols and edit graphs offline. Extract the ZIP and open OnlyNho.exe.':'Vẽ, chèn ký hiệu toán học và chỉnh sửa đồ thị ngoại tuyến. Giải nén tệp ZIP rồi mở OnlyNho.exe.'}</p>
   </div>
   <a className="button" href="https://raw.githubusercontent.com/mambooj367/OnlyNho/5ad54928440f22e229554d07b7f06b52169c0f7a/OnlyNho-3.0.0-Win64.zip" referrerPolicy="no-referrer"><Icon name="download"/>{en?'Download OnlyNho (ZIP)':'Tải OnlyNho (ZIP)'}</a>
  </section>
  <div className="utilities-gallery">{[
   ['whiteboard','Whiteboard',en?'Draw, edit text, insert images and export transparent PNGs.':'Vẽ, sửa chữ, chèn ảnh và xuất PNG nền trong suốt.'],
   ['graph','Graph Editor',en?'Create graphs, edit edges and change colors side by side.':'Tạo đồ thị, chỉnh danh sách cạnh và đổi màu cùng lúc.'],
   ['workspace',en?'Utilities workspace':'Không gian tiện ích',en?'Keep your whiteboard and graph together in a split workspace.':'Mở bảng trắng và đồ thị cạnh nhau trong khung chia đôi.'],
  ].map(([id,title,description])=><figure className="panel" key={id}><img {...inspectProps(title)} loading="lazy" src={'/utilities-previews/'+id+'.png?v='+release.version+'-owner-layout-1'} alt={title} width="1440" height="900"/><figcaption><h2>{title}</h2><p>{description}</p></figcaption></figure>)}</div>
  {preview&&<ImageInspector image={preview} en={en} onClose={()=>setPreview(null)}/>}
  <p className="utilities-download-note"><a className="textlink" href="/utilities/privacy">{en?'Utilities Privacy Policy':'Quyền riêng tư Utilities'}</a></p>
 </>
}

function ImageInspector({image,en,onClose}){
 const ref=useRef(null),[zoom,setZoom]=useState(1)
 useEffect(()=>{const dialog=ref.current;dialog.showModal();return()=>{if(dialog.open)dialog.close()}},[])
 return <dialog ref={ref} className="utilities-inspector panel" aria-label={en?'Image preview':'Xem ảnh lớn'} onClose={onClose} onClick={event=>{if(event.target===event.currentTarget)onClose()}}>
  <header><strong>{image.title}</strong><div className="inline">
   <button type="button" className="icon-btn" aria-label={en?'Zoom out':'Thu nhỏ'} disabled={zoom<=1} onClick={()=>setZoom(value=>Math.max(1,value-.25))}><Icon name="minus"/></button>
   <span>{Math.round(zoom*100)}%</span>
   <button type="button" className="icon-btn" aria-label={en?'Zoom in':'Phóng to'} disabled={zoom>=3} onClick={()=>setZoom(value=>Math.min(3,value+.25))}><Icon name="plus"/></button>
   <button type="button" className="icon-btn" aria-label={en?'Close':'Đóng'} onClick={onClose}><Icon name="close"/></button>
  </div></header>
  <div className="utilities-inspector-view"><img src={image.src} alt={image.title} style={{width:(zoom*100)+'%'}}/></div>
 </dialog>
}
