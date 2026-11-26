import React from 'react'
import {useLanguage} from './language'

function CreditLink({href,children}){
  return <a className="textlink" href={href} target="_blank" rel="noreferrer">{children}</a>
}

export function Credits(){
  const {tr}=useLanguage()
  return <>
    <p>{tr('MamboOJ là dự án phi thương mại phục vụ việc học lập trình trong một cộng đồng nhỏ. Mã nguồn dự án được quản lý trong kho riêng.')}</p>
    <div className="credits-grid">
      <section aria-labelledby="visual-credits">
        <h2 id="visual-credits">{tr('Nhận diện và hình ảnh')}</h2>
        <p>{tr('Một số chi tiết nhận diện lấy cảm hứng từ Uma Musume: Pretty Derby. MamboOJ hoạt động độc lập với Cygames, Inc. và dự án Uma Musume: Pretty Derby. Tên gọi, nhân vật, logo và thiết kế liên quan thuộc về các chủ sở hữu tương ứng.')}</p>
        <p>{tr('Công cụ tạo chữ dùng cho logo MamboOJ.')} <CreditLink href="https://pixelframe.design/umamusume-font-generator/">PixelFrame · Uma Musume Font Generator</CreditLink></p>
      </section>
      <section aria-labelledby="problem-credits">
        <h2 id="problem-credits">{tr('Đề bài và bản dịch')}</h2>
        <p>{tr('Đề gốc và tên tác giả, nếu có, nằm trên từng trang CSES. MamboOJ định dạng lại nội dung lấy từ bộ sưu tập của ntanthedev, gồm bản dịch tiếng Việt.')} <CreditLink href="https://cses.fi/problemset/">CSES Problem Set</CreditLink> · <CreditLink href="https://github.com/ntanthedev/CSES-Problems-set/tree/dbc77ad8d2f7438379c46975f9ecc9dcb069c251">ntanthedev</CreditLink></p>
        <p>{tr('README của bộ sưu tập ghi CC BY-SA 4.0 cho văn bản đề. Điều khoản của CSES gốc và giấy phép của dữ liệu chấm, hình minh họa vẫn cần được xác nhận từ nguồn phát hành.')} <CreditLink href="https://github.com/ntanthedev/CSES-Problems-set/blob/dbc77ad8d2f7438379c46975f9ecc9dcb069c251/README.MD">README · CC BY-SA 4.0</CreditLink></p>
        <p>{tr('Dự án MamboOJ hoạt động độc lập với CSES.')}</p>
        <p>{tr('Một số bài luyện tập tham khảo đề từ VNOJ của VNOI và bài viết hướng dẫn của VNOI Wiki.')} <CreditLink href="https://oj.vnoi.info/">VNOJ</CreditLink> · <CreditLink href="https://vnoi.info/">VNOI</CreditLink> · <CreditLink href="https://wiki.vnoi.info/">VNOI Wiki</CreditLink></p>
        <p>{tr('Các bài tham khảo từ Kattis, Codeforces và AtCoder ghi liên kết đề gốc trên trang từng bài.')} <CreditLink href="https://open.kattis.com/">Kattis</CreditLink> · <CreditLink href="https://codeforces.com/problemset">Codeforces</CreditLink> · <CreditLink href="https://atcoder.jp/">AtCoder</CreditLink></p>
      </section>
      <section aria-labelledby="font-credits">
        <h2 id="font-credits">{tr('Font chữ')}</h2>
        <p>{tr('Inter và Barlow Condensed được phân phối theo SIL Open Font License 1.1.')} <CreditLink href="/assets/fonts/Inter-OFL.txt">Inter · OFL</CreditLink> · <CreditLink href="/assets/fonts/Barlow-Condensed-OFL.txt">Barlow Condensed · OFL</CreditLink></p>
      </section>
      <section aria-labelledby="software-credits">
        <h2 id="software-credits">{tr('Phần mềm và thư viện')}</h2>
        <ul>
          <li>MIT · <CreditLink href="https://github.com/facebook/react/blob/main/LICENSE">React / React DOM</CreditLink> · <CreditLink href="https://github.com/KaTeX/KaTeX/blob/main/LICENSE">KaTeX</CreditLink> · <CreditLink href="https://github.com/markdown-it/markdown-it/blob/master/LICENSE">markdown-it</CreditLink> · <CreditLink href="https://github.com/PrismJS/prism/blob/master/LICENSE">PrismJS</CreditLink> · <CreditLink href="https://github.com/supabase/supabase-js">Supabase JS</CreditLink> · <CreditLink href="https://github.com/vitejs/vite/blob/main/LICENSE">Vite</CreditLink></li>
          <li><CreditLink href="https://github.com/cure53/DOMPurify">DOMPurify</CreditLink> · Apache-2.0 / MPL-2.0</li>
          <li><CreditLink href="https://github.com/ioi/isolate">IOI Isolate</CreditLink> · GPL-2.0-or-later</li>
        </ul>
      </section>
    </div>
  </>
}
