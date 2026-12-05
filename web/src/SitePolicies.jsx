import React from 'react'
import {useLanguage} from './language'
import {Link,PageTitle} from './ui'
import {Credits} from './Credits'

export const policyTitles={about:'Giới thiệu MamboOJ',credits:'Ghi công và nguồn',privacy:'Quyền riêng tư',terms:'Quy tắc sử dụng'}

const sections={
  about:[
    ['Mambo Online Judge','MamboOJ là dự án luyện lập trình độc lập, phi thương mại, được xây dựng cho một cộng đồng nhỏ. Khách có thể đọc đề CSES công khai. Thành viên đã được duyệt có thể nộp lời giải C++ hoặc Python và xem kết quả chấm.'],
  ],
  privacy:[
    ['Dữ liệu tài khoản','MamboOJ yêu cầu xác nhận email khi đăng ký. Bạn đăng nhập bằng tên đăng nhập. Nhiều tài khoản có thể dùng chung một email liên hệ. Để đặt lại mật khẩu, hãy cung cấp tên đăng nhập và email liên hệ của tài khoản đó. Supabase Auth xử lý mật khẩu.'],
    ['Hồ sơ và bài nộp','MamboOJ lưu hồ sơ, trạng thái duyệt và điểm xếp hạng. Khi bạn nộp bài, MamboOJ lưu mã nguồn, ngôn ngữ, thời điểm nộp, kết quả, điểm, thời gian chạy, bộ nhớ và thông báo lỗi biên dịch nếu có. Thành viên đã được duyệt có thể xem hồ sơ, hoạt động và kết quả của nhau theo quyền truy cập của từng bài. Người nộp và quản trị viên đủ quyền có thể xem mã nguồn.'],
    ['Phiên đăng nhập và CAPTCHA','Khi bật Ghi nhớ đăng nhập, trình duyệt lưu mã phiên trong localStorage. Khi tắt, mã phiên được lưu trong sessionStorage của tab. Trình duyệt cũng lưu bằng chứng đã qua CAPTCHA của cổng truy cập trong sessionStorage. MamboOJ dùng địa chỉ IP và các thông tin liên quan đến yêu cầu để giới hạn tần suất. Các giá trị dùng để nhận diện đối tượng giới hạn được băm trước khi ghi vào cơ sở dữ liệu.'],
    ['Dịch vụ xử lý dữ liệu','Supabase xác thực và lưu dữ liệu. Cloudflare phục vụ website qua Pages và xác minh CAPTCHA qua Turnstile. MamboOJ dùng Brevo để gửi thư xác nhận và khôi phục tài khoản.'],
    ['Lưu trữ và yêu cầu về dữ liệu','Bạn có thể xem và sửa thông tin được hỗ trợ trong Hồ sơ. Với yêu cầu truy cập hoặc xóa dữ liệu, hãy liên hệ riêng với quản trị viên MamboOJ.'],
  ],
  terms:[
    ['Sử dụng MamboOJ','MamboOJ là môi trường luyện tập lập trình. Chỉ nộp nội dung bạn có quyền sử dụng và tuân thủ giới hạn nộp bài. Cấm tấn công hệ thống, tìm cách vượt cơ chế cách ly hoặc truy cập dữ liệu riêng tư.'],
    ['Quyền đối với mã nguồn','Bạn giữ quyền đối với phần mã nguồn thuộc sở hữu của mình. MamboOJ lưu và chạy mã được nộp để chấm bài và hiển thị kết quả.'],
  ],
}

export function PolicyLinks(){
  const {tr,language}=useLanguage()
  return <nav className="inline site-policy-links" aria-label={tr('Thông tin trang web')}>
    {Object.entries(policyTitles).filter(([page])=>page!=='credits').map(([page,title])=><Link key={page} className="textlink" to={page}>{tr(title)}</Link>)}
    <a className="textlink" href="/utilities/privacy">{language==='en'?'Utilities privacy':'Quyền riêng tư Utilities'}</a>
  </nav>
}

export function SitePolicy({page}){
  const {tr}=useLanguage()
  return <><PageTitle title={tr(policyTitles[page])}/><article className="panel article">
    {page==='credits'?<Credits/>:sections[page].map(([title,text])=><section key={title}><h2>{tr(title)}</h2><p>{tr(text)}</p></section>)}
  </article></>
}
