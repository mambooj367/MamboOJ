import React from 'react'
import {useLanguage} from './language'
import {Icon,PageTitle} from './ui'
import release from '../../desktop/release.json'
import './utilitiesDownload.css'

export default function UtilitiesDownload(){
 const {language}=useLanguage(),en=language==='en'
 return <>
  <PageTitle title="MamboOJ Utilities" subtitle={en?'Your Windows workspace for algorithms and ideas.':'Không gian phác thảo thuật toán và ý tưởng trên Windows.'}/>
  <section className="panel utilities-download-hero">
   <div><span className="badge subtle">Windows 10 / 11 · x64</span><h2>{en?'More room for your ideas':'Thêm không gian cho ý tưởng'}</h2>
    <p>{en?'Draw, write notes and explore graphs in a standalone desktop app. Work offline and keep your drafts on your computer.':'Vẽ, ghi chú và khám phá đồ thị trong ứng dụng riêng trên máy tính. Làm việc ngoại tuyến, lưu bản nháp ngay trên máy của bạn.'}</p>
    <div className="inline"><a className="button" href="/downloads/MamboOJ-Utilities-win-x64.exe" download><Icon name="download"/>{en?'Download for Windows':'Tải cho Windows'}</a><a className="button secondary" href="https://apps.microsoft.com/detail/9P2G1TVC1ZPX" target="_blank" rel="noreferrer">Microsoft Store</a></div>
    <small>{en?'Portable EXE · No installation required':'EXE Portable · Không cần cài đặt'}</small>
   </div>
   <img src={'/utilities-previews/whiteboard.png?v='+release.version} alt="MamboOJ Utilities Whiteboard" width="1440" height="900"/>
  </section>
  <div className="utilities-gallery">{[
   ['whiteboard','Whiteboard',en?'Draw, edit text, insert images and export transparent PNGs.':'Vẽ, sửa chữ, chèn ảnh và xuất PNG nền trong suốt.'],
   ['graph','Graph Editor',en?'Create graphs, edit edges and change colors side by side.':'Tạo đồ thị, chỉnh danh sách cạnh và đổi màu cùng lúc.'],
   ['workspace',en?'Utilities workspace':'Không gian tiện ích',en?'Keep your whiteboard and graph together in a split workspace.':'Mở bảng trắng và đồ thị cạnh nhau trong khung chia đôi.'],
  ].map(([id,title,description])=><figure className="panel" key={id}><img loading="lazy" src={'/utilities-previews/'+id+'.png?v='+release.version} alt={title} width="1440" height="900"/><figcaption><h2>{title}</h2><p>{description}</p></figcaption></figure>)}</div>
  <p className="utilities-download-note"><a className="textlink" href="/utilities/privacy">{en?'Utilities Privacy Policy':'Quyền riêng tư Utilities'}</a></p>
 </>
}
