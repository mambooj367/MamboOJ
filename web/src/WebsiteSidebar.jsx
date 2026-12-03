import React from 'react'
import {useLanguage} from './language'
import {db,profilePath} from './api'
import {Icon,Link,MemberName,MemberRating,Section} from './ui'
import {JudgePowerButton} from './JudgeLauncher'

export function WebsiteSidebar({session,profile,problems,stats,health,launcher,accountTarget}){
  const {tr}=useLanguage()
  const counts=new Map()
  for(const problem of problems)for(const tag of problem.tags)counts.set(tag,(counts.get(tag)||0)+1)
  const topics=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,7)
  const status=!db?tr('Chưa kết nối'):health.data?.online?'Judge Online':health.data?'Judge Offline':tr('Chưa có tín hiệu')
  const refreshLabel=tr('Làm mới trạng thái trình chấm')
  return <aside className="site-aside" aria-label={tr('Thông tin MamboOJ')}>
    <Section title={session?<MemberName member={profile} fallback={tr('Tài khoản')}/>:tr('Chào mừng đến MamboOJ')}>
      <div className="aside-body">
        {session?<>
          {profile?.rating!=null&&<div className="aside-fact"><span>Rating</span><MemberRating value={profile.rating}/></div>}
          <div className="aside-fact"><span>{tr('Bài đã giải')}</span><strong>{stats?.solved.size??'—'}</strong></div>
          <nav className="aside-links" aria-label={tr('Tài khoản')}>
            <Link to={profilePath(profile)}>{tr('Hồ sơ')}</Link>
            <Link to="submissions">{tr('Bài nộp')}</Link>
            <Link to="account">{tr('Tài khoản')}</Link>
          </nav>
        </>:<>
          <p>{tr('Đăng nhập để lưu tiến độ và tham gia các kỳ thi.')}</p>
          <div className="inline"><Link className="button secondary" to={accountTarget}>{tr('Đăng nhập')}</Link><Link className="textlink" to="account/signup">{tr('Đăng ký')}</Link></div>
        </>}
      </div>
    </Section>
    <Section title={tr('Trình chấm')}>
      <div className="aside-body">
        <div className="site-judge-status">
          <span className={'state-dot'+(health.data?.online?' online':'')}/><span role="status">{status}</span>
          <div className="judge-actions">
            <button type="button" className="icon-btn" onClick={health.refresh} disabled={!db||health.loading} aria-label={refreshLabel} title={refreshLabel} aria-busy={health.loading&&Boolean(db)}><Icon name="refresh" size={15}/></button>
            <JudgePowerButton launcher={launcher}/>
          </div>
        </div>
        {health.error?<small role="status">{tr('Không kiểm tra được trình chấm.')}</small>:launcher.visible&&launcher.note&&<div className="judge-note"><small role="status">{tr(launcher.note)}</small><button type="button" className="icon-btn judge-note-close" onClick={launcher.dismissNote} aria-label={tr('Đóng thông báo')}><Icon name="close" size={14}/></button></div>}
      </div>
    </Section>
    {topics.length>0&&<Section title={tr('Theo chủ đề')} link={tr('Xem tất cả')} to="problems"><div className="topics">{topics.map(([tag,count])=><Link key={tag} to={'problems?topic='+encodeURIComponent(tag)}><span>{tag}</span><span className="count">{count}</span></Link>)}</div></Section>}
    <Section title={tr('Tiện ích')}><nav className="aside-body aside-links" aria-label={tr('Tiện ích')}>
      <Link to="tools/whiteboard"><Icon name="pen" size={16}/>Whiteboard</Link>
      <Link to="tools/graph"><Icon name="graph" size={16}/>Graph Editor</Link>
      <Link to="tools/workspace"><Icon name="columns" size={16}/>{tr('Không gian tiện ích')}</Link>
    </nav></Section>
  </aside>
}
