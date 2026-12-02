# Cập nhật icon từ Downloads.rar

Gói mới chứa cả `icon.png` (512 × 512) và `header.png` (1029 × 470). Dùng cả hai theo ngoại lệ header mới được cung cấp, giữ nguyên byte ảnh gốc. Các ảnh cũ ở cùng đường dẫn được thay thế, không giữ bản icon cũ dư thừa.

Tái sử dụng `scripts/generate-branding.py`; không đổi thuật toán, dependency, layout, theme, Product Identity, Publisher, Store ID, đường dẫn dữ liệu, Software Update hoặc quy trình ký/phát hành. Token favicon mới: `cde6ba7f0877`. Giữ nguyên phiên bản 1.1.13. Chưa merge, deploy hoặc gửi Store.

Build và kiểm tra: website, Portable, PE resource group 1 với đủ 7 frame; branding/packaging tests. Workflow Windows kiểm tra Shell/Win32, đóng gói và giải nén MSIX, đối chiếu SHA-256 và tài nguyên icon thực tế. Artifact gồm MSIX, EXE kiểm thử, ảnh trích xuất Windows và `store-listing` với đủ 300×300, 150×150, 71×71, 1080×1080, 720×1080.

Hướng dẫn tạo lại và Partner Center: [branding/README.md](../branding/README.md). Shortcut Portable dùng icon của EXE (index 0); nếu Windows còn cache, chọn lại EXE trong Properties → Change Icon hoặc bỏ ghim/ghim lại. Không sửa shortcut hay dữ liệu Windows của người dùng tự động.

## File thay đổi

- `branding/README.md`
- `branding/generated.json`
- `branding/masters/header.png`
- `branding/masters/icon.png`
- `branding/store-listing/app-tile.png`
- `branding/store-listing/box-art.png`
- `branding/store-listing/medium-logo.png`
- `branding/store-listing/poster-art.png`
- `branding/store-listing/small-logo.png`
- `desktop/msix/Assets/Square150x150Logo.png`
- `desktop/msix/Assets/Square150x150Logo.scale-100.png`
- `desktop/msix/Assets/Square150x150Logo.scale-125.png`
- `desktop/msix/Assets/Square150x150Logo.scale-150.png`
- `desktop/msix/Assets/Square150x150Logo.scale-200.png`
- `desktop/msix/Assets/Square150x150Logo.scale-400.png`
- `desktop/msix/Assets/Square44x44Logo.png`
- `desktop/msix/Assets/Square44x44Logo.scale-100.png`
- `desktop/msix/Assets/Square44x44Logo.scale-125.png`
- `desktop/msix/Assets/Square44x44Logo.scale-150.png`
- `desktop/msix/Assets/Square44x44Logo.scale-200.png`
- `desktop/msix/Assets/Square44x44Logo.scale-400.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-16.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-16_altform-unplated.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-24.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-24_altform-unplated.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-256.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-256_altform-unplated.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-32.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-32_altform-unplated.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-48.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-48_altform-unplated.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-64.png`
- `desktop/msix/Assets/Square44x44Logo.targetsize-64_altform-unplated.png`
- `desktop/msix/Assets/StoreLogo.png`
- `desktop/msix/Assets/StoreLogo.scale-100.png`
- `desktop/msix/Assets/StoreLogo.scale-125.png`
- `desktop/msix/Assets/StoreLogo.scale-150.png`
- `desktop/msix/Assets/StoreLogo.scale-200.png`
- `desktop/msix/Assets/StoreLogo.scale-400.png`
- `desktop/resources/app.ico`
- `docs/CREDITS.md`
- `docs/ICON-REFRESH.md`
- `tests/branding.test.mjs`
- `web/index.html`
- `web/public/apple-touch-icon.png`
- `web/public/assets/mambooj-header.png`
- `web/public/favicon-16x16.png`
- `web/public/favicon-32x32.png`
- `web/public/favicon.ico`
- `web/public/icon-192.png`
- `web/public/icon-512.png`
- `web/public/site.webmanifest`
- `web/src/BrandLogo.jsx`
- `web/utilities/privacy.html`
