const notice=`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>MamboOJ đã chuyển địa chỉ</title><style>
:root{font-family:system-ui,sans-serif;color-scheme:dark;color:#f5effc;background:#100e19}body{margin:0;min-height:100dvh;display:grid;place-items:center}main{box-sizing:border-box;width:min(560px,calc(100% - 32px));padding:32px;border:1px solid #493764;border-radius:16px;background:#1b172a}h1{font-size:28px;line-height:1.25}p{line-height:1.6}a{display:inline-block;padding:13px 20px;border-radius:9px;background:#7244e5;color:white;font-weight:700;text-decoration:none}a:focus-visible{outline:3px solid #bda1ff;outline-offset:4px}.muted{color:#bcb0ce}@media(prefers-color-scheme:light){:root{color-scheme:light;color:#221833;background:#f5f1fc}main{background:white;border-color:#e0d6ee}.muted{color:#625672}}
</style></head><body><main><h1>MamboOJ đã chuyển sang địa chỉ mới</h1><p>Trang tại <strong>mambooj.pages.dev</strong> tạm ngừng hoạt động. Vui lòng sử dụng website chính thức:</p><p><a href="https://mambooj.io.vn">Mở mambooj.io.vn →</a></p><p class="muted">Tài khoản và bài nộp vẫn được giữ nguyên. Bạn có thể cần đăng nhập lại trên tên miền mới. Bản nháp lưu cục bộ trên tên miền cũ không tự chuyển sang tên miền mới.</p><section lang="en"><h2>We have moved</h2><p>This old address is temporarily closed. Please use <strong>mambooj.io.vn</strong>. Your account and submissions are preserved; you may need to sign in again. Local drafts on the old domain do not transfer automatically.</p></section></main></body></html>`

export default {
  async fetch(request,env){
    // Leave the custom domain and deployment previews on the existing asset pipeline.
    if(new URL(request.url).hostname!=='mambooj.pages.dev')return env.ASSETS.fetch(request)
    return new Response(request.method==='HEAD'?null:notice,{
      status:200,
      headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
        'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"},
    })
  },
}
