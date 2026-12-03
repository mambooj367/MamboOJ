# Bộ header/icon ngày 03/12/2026

Dùng hai PNG trong gói IMG.rar được gửi mới nhất: header 1745×597, icon 263×276. Các file master giữ nguyên byte và SHA-256 (xem branding/README.md). Tái sử dụng script hiện có, không vẽ lại hoặc thay màu, không thêm dependency. Bộ header và icon cũ được thay tại cùng các vị trí tương ứng; favicon/manifest có token cache mới `e119c36f67d1`.

Giữ nguyên vị trí logo dưới thanh điều hướng Utilities, theme, bố cục, Product Identity/Publisher/Store ID, dữ liệu người dùng, Authentication và Software Update. Chuẩn bị Portable 1.1.16 theo quyền tự động phát hành của chủ dự án; dùng khóa ký production hiện có qua GitHub Actions. MSIX và ảnh Partner Center được xuất thành artifact, không tự gửi Store.

Kiểm tra cục bộ: build web/Portable, 13 kiểm tra branding/packaging/auth storage/legacy domain, icon PE 7 frame, trình duyệt Dark/Light 390/1440 px, vị trí logo và đường dẫn favicon mới. Kiểm tra ảnh 16/32/48/256 px giữ alpha, căn giữa và không cắt nét. Workflow Windows kiểm tra lại Portable/MSIX, Shell/Win32 và tài nguyên sau giải nén.

Hướng dẫn tạo lại và upload Partner Center: [branding/README.md](../branding/README.md).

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
- `desktop/release.json`
- `desktop/resources/app.ico`
- `docs/BRANDING-DEC3.md`
- `docs/CREDITS.md`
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
