# Phát hành MamboOJ Utilities lên Microsoft Store

Ứng dụng MSIX dùng Go, Edge WebView2 và cùng giao diện React/Vite nhúng trong EXE.
Build MSIX tạo artifact để chủ sản phẩm gửi qua Partner Center.

## Identity và phiên bản

| Thuộc tính | Giá trị |
| --- | --- |
| Product Name | MamboOJ Utilities |
| Package/Identity/Name | MamboOJ.MamboOJUtilities |
| Package/Identity/Publisher | CN=BC27F56D-AC7D-47CB-8316-EAC4B2031834 |
| PublisherDisplayName | MamboOJ |
| Store ID | 9P2G1TVC1ZPX |
| Kiến trúc | x64 |
| Hệ điều hành tối thiểu khai báo | Windows 10 build 19041 |
| Windows 11 | Thuộc Windows.Desktop, cần thử trên máy Windows 11 |

Mẫu manifest ở `desktop/msix/AppxManifest.xml`. Script thay `@VERSION@` bằng
phiên bản từ `desktop/release.json` với phần thứ tư bằng 0. Ví dụ `1.1.11` thành
`1.1.11.0`. Mỗi phần phải trong 0–65535, phần đầu phải lớn hơn 0. Tăng SemVer
trước mỗi lần gửi bản cập nhật có phiên bản cao hơn lên Store.

Icon PNG dùng biểu tượng nho kết hợp ký hiệu lập trình do chủ dự án cung cấp.
Các cỡ 44, 50, 150 px cùng scale/targetsize được tạo trong `desktop/msix/Assets`.
Nguồn ảnh, script tạo và ảnh upload Partner Center: [branding/README.md](../branding/README.md).

## Hai bản phân phối

| Nội dung | Portable | Microsoft Store |
| --- | --- | --- |
| Build | `npm run package:windows` | `npm run package:msix` |
| Đầu ra | `dist/downloads/MamboOJ-Utilities-win-x64.exe` | `build/msix/MamboOJ-Utilities-win-x64.msix` |
| Nguồn cập nhật | Manifest Ed25519 và EXE có SHA-256 trên mambooj.io.vn | Microsoft Store |
| Cài đặt trong ứng dụng | Kiểm tra, tải và cài bản portable | Nhãn Microsoft Store và nút mở Store |
| Hồ sơ WebView2 | `%APPDATA%\MamboOJ\Utilities\WebView2` | `%LOCALAPPDATA%\Packages\<PackageFamilyName>\LocalState\WebView2` |

Script build dùng cờ link `main.distributionChannel=store` cho EXE trong MSIX.
Bản này từ chối các API check/download/install/retry/cancel của updater portable
và các lệnh `--apply-update`, `--update-health`, `--update-restored`.
Khóa ký portable chỉ được dùng trong quy trình portable hiện có. Build MSIX
không đọc private key và không cần public key của updater portable.

Package family name được lấy từ Windows và giữ ổn định qua các lần nâng phiên bản.
IndexedDB chứa bản nháp Whiteboard/Graph và localStorage chứa tùy chọn đều nằm
trong hồ sơ WebView2 này. Cache cũng nằm ở hồ sơ người dùng. EXE và assets trong
thư mục cài MSIX chỉ được đọc. Các tệp người dùng chủ động lưu được đưa tới vị trí
người dùng chọn qua giao diện tải/lưu hiện có.

Bản Store có hồ sơ riêng. Khi chuyển từ Portable sang Store, dùng Lưu tệp/Mở tệp
để chuyển tài liệu cần giữ. Hai bản cùng dùng địa chỉ cục bộ cố định
`127.0.0.1:38948`, nên đóng bản đang chạy trước khi mở bản kia.
Đường dẫn và origin này cần được giữ ổn định trong các phiên bản sau.
Gỡ ứng dụng, reset ứng dụng trong Windows hoặc tự xóa hồ sơ có thể xóa dữ liệu.

## Build bằng GitHub Actions

1. Mở workflow **Build MamboOJ Utilities MSIX**.
2. Chọn **Run workflow** và nhánh cần build. Với PR ban đầu, workflow chạy khi
   mở/cập nhật PR có thay đổi liên quan. Sau khi workflow được đưa vào nhánh mặc
   định, có thể chọn nhánh bằng workflow_dispatch.
3. Workflow trên `windows-2022` chạy npm ci, kiểm thử phiên bản/identity, build
   WebView frontend và Store EXE, chạy MakeAppx và Go tests.
4. Tải artifact **MamboOJ-Utilities-MSIX-x64** chứa MSIX, manifest đã điền
   phiên bản và SHA256SUMS.txt.

Workflow build trên runner do GitHub quản lý với quyền `contents: read`. Bản build thủ công hoặc từ pull request chỉ tạo artifact. Khi version tăng trên `main`, job tiếp theo chuyển MSIX đã xác minh tới MAMBO để chuẩn bị. Dùng [quy trình Store](UTILITIES-STORE-CI.md) để chạy thử và tìm thư mục nhận gói. Deploy Portable và Cloudflare Pages chạy độc lập.

## Build trên Windows

Cần Node.js 22, Go theo `desktop/go.mod`, Windows SDK có MakeAppx x64,
và PowerShell. Cài SDK qua bộ cài Windows SDK chính thức hoặc Visual Studio
Installer, chọn thành phần Windows SDK.

```powershell
npm ci
npm run package:msix
go -C desktop test ./...
node --test tests/msix-packaging.test.mjs
```

Script chọn MakeAppx x64 của SDK mới nhất đã cài trong Windows Kits.
MakeAppx kiểm tra schema và ngữ nghĩa manifest khi đóng gói. Script giải nén
gói vừa tạo và đối chiếu SHA-256 của manifest, EXE, notices và icon.
Đầu ra chuẩn là MSIX chưa ký dành cho Store.

Trên Linux có thể kiểm tra phần chuẩn bị bằng các lệnh sau, sau khi đã cài Go.

```sh
npm run build:desktop
node scripts/package-msix.mjs --prepare
```

Lệnh này tạo layout và Store EXE trong `build/msix/layout`. Tạo MSIX thực tế
cần MakeAppx trên Windows.

## WebView2 và hoạt động ngoại tuyến

Ứng dụng kiểm tra WebView2 Runtime trước khi mở cửa sổ. Nếu thiếu, ứng dụng báo
lỗi yêu cầu cài/cập nhật Runtime. Bản này dùng Evergreen Runtime được cài trên
máy. Microsoft Edge trình duyệt thông thường không thay thế điều kiện Runtime.
Windows 11 và nhiều máy Windows 10 đã có Runtime, nhưng vẫn cần thử trên máy sạch.

Trước khi đánh giá trên máy Windows 10 thiếu Runtime, cài WebView2 Evergreen
từ nguồn Microsoft. Khi chuẩn bị máy kiểm thử ngoại tuyến, có thể dùng Evergreen
Standalone Installer tải trước từ Microsoft. Gói MSIX hiện tại yêu cầu Runtime
đã được cung cấp, và không khởi chạy một bộ cài Runtime trong ứng dụng.
Ghi điều kiện này vào phần hướng dẫn cài và ghi chú cho kiểm duyệt.

Sau khi có Runtime và cài ứng dụng, Whiteboard, Graph Editor, workspace, font,
theme và tiếng Việt/Anh đều hoạt động bằng tài nguyên nhúng. Store kiểm soát
cập nhật ứng dụng. Người dùng có thể tiếp tục sử dụng khi ngoại tuyến.

## Ký và kiểm thử cài đặt cục bộ

Microsoft Store ký gói khi phát hành qua Store. Chủ sản phẩm có thể gửi MSIX
chưa ký từ artifact vào Partner Center, không cần mua chứng chỉ thương mại.
MSIX chưa ký này cần được ký bằng chứng chỉ phát triển trước khi thử cài cục bộ.
Chỉ thực hiện trên máy/VM kiểm thử do bạn quản lý.

Ví dụ tạo chứng chỉ phát triển có Subject trùng Publisher. Các lệnh này tạo
chứng chỉ trong Windows certificate store của máy kiểm thử, ngoài repository.

```powershell
$cert = New-SelfSignedCertificate -Type Custom -Subject "CN=BC27F56D-AC7D-47CB-8316-EAC4B2031834" -KeyUsage DigitalSignature -FriendlyName "MamboOJ MSIX local test" -CertStoreLocation "Cert:\CurrentUser\My" -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3","2.5.29.19={text}")
$publicCert = Join-Path $env:TEMP "MamboOJ-MSIX-test.cer"
Export-Certificate -Cert $cert -FilePath $publicCert
# Chạy phần thêm chứng chỉ công khai bằng PowerShell Administrator trên VM kiểm thử.
Import-Certificate -FilePath $publicCert -CertStoreLocation "Cert:\LocalMachine\TrustedPeople"
signtool.exe sign /fd SHA256 /s My /sha1 $cert.Thumbprint .\build\msix\MamboOJ-Utilities-win-x64.msix
Add-AppxPackage .\build\msix\MamboOJ-Utilities-win-x64.msix
```

Dùng SignTool từ Windows SDK Developer PowerShell hoặc thêm thư mục SDK x64
vào PATH. Sau kiểm thử, xóa chứng chỉ phát triển trong CurrentUser\My và
LocalMachine\TrustedPeople theo thumbprint đã tạo. Giữ private key cục bộ,
không thêm chứng chỉ hoặc private key vào repo/artifact phát hành.

Một cách kiểm thử khác là gửi vào một flight riêng trong Partner Center để
Store ký gói và phân phối cho nhóm người kiểm thử được chủ sản phẩm chỉ định.

## Windows App Certification Kit và kiểm thử trước khi gửi

Cài Windows App Certification Kit từ Windows SDK trên máy Windows kiểm thử.
Sau khi ký gói kiểm thử, chạy Windows App Certification Kit và chọn gói ứng dụng,
hoặc dùng lệnh sau từ PowerShell Administrator.

```powershell
& "${env:ProgramFiles(x86)}\Windows Kits\10\App Certification Kit\appcert.exe" test -appxpackagepath (Resolve-Path ".\build\msix\MamboOJ-Utilities-win-x64.msix").Path -reportoutputpath "$env:TEMP\MamboOJ-WACK.xml"
```

Đọc báo cáo WACK, xử lý lỗi trước khi gửi. Giữ cơ chế SmartScreen, Defender,
kiểm tra chữ ký và các chính sách Windows trong suốt quá trình kiểm thử.

| Môi trường | Kịch bản cần thử và ghi kết quả |
| --- | --- |
| Windows 10 22H2 x64 | Cài mới, mở từ Start, kiểm tra Runtime, lưu/mở file, DPI 100/150/200% |
| Windows 11 x64 | Cài mới, mở từ Start, Dark/Light, tiếng Việt/Anh, phím tắt |
| Máy sạch thiếu WebView2 | Thông báo thiếu Runtime rõ ràng, cài Runtime Microsoft rồi mở lại |
| Ngoại tuyến | Khởi động, vẽ, Graph, undo/redo, lưu và mở tệp |
| Bản Store | Cài đặt hiển thị Microsoft Store, mở trang đúng Store ID, không tải/cài EXE portable |
| Nâng cấp MSIX | Tạo bản nháp và đổi theme/ngôn ngữ, đóng app, nâng lên version cao hơn, mở lại kiểm tra dữ liệu |
| Bản Portable | Kiểm tra Ed25519, SHA-256, tải/cài cập nhật và rollback như quy trình portable |
| Tiếp cận | Điều hướng bàn phím, focus và đọc nhãn bằng Narrator |

Build Windows và MakeAppx kiểm tra đóng gói; kết quả dùng thực tế trên Windows
10/11 và WACK cần được ghi nhận trên máy/VM có giao diện hoặc qua Store flight.
`MaxVersionTested` trong manifest là thuộc tính khai báo của package.

Các kiểm tra đã chạy trên nhánh triển khai gồm build frontend, build EXE
Portable và Store, Go race tests trên Linux, Go tests trên Windows Server 2022,
Windows SDK MakeAppx 10.0.26100.9457 pack/unpack và đối chiếu SHA-256.
Giao diện cập nhật Portable/Store đã được thử bằng Chromium, gồm tiếng Việt,
tiếng Anh và việc bản Store chỉ mở trang Store. WACK và chu trình cài/nâng cấp
trên máy Windows 10/11 có giao diện cần được hoàn thành theo bảng trên.

## Quyền hạn và nội dung dùng để gửi kiểm duyệt

Gói khai báo một restricted capability `runFullTrust`. Đây là yêu cầu cho ứng
dụng Win32 Go dùng WebView2, tiến trình desktop và HTTP server chỉ nghe trên
loopback. Ứng dụng chạy với quyền người dùng hiện tại. Khả năng đọc/ghi tệp do
người dùng chọn và lưu hồ sơ cục bộ phục vụ Whiteboard/Graph. Manifest không
khai báo các capability camera, micro, vị trí hoặc broadFileSystemAccess.

Có thể dùng đoạn tiếng Anh sau trong ghi chú restricted capability.

> MamboOJ Utilities is a packaged Win32 desktop application built with Go and
> Microsoft Edge WebView2. The runFullTrust capability is required to host the
> desktop window and WebView2, serve embedded UI assets on loopback
> 127.0.0.1:38948, and open/save documents requested by the user. The app runs at
> the current user's privilege level, stores drafts and preferences in the
> package's LocalState WebView2 profile, and supports offline use. The Store
> edition receives application updates through Microsoft Store. Its portable
> EXE updater and self-replacement commands are disabled.

Chuẩn bị mô tả sản phẩm, ảnh chụp giao diện thực tế của bản MSIX, thông tin hỗ trợ,
quyền sở hữu nội dung và questionnaire phân loại độ tuổi trong Partner Center.
Ứng dụng desktop cần URL chính sách riêng tư. Xác minh đường dẫn chính sách trên
website chính thức trước khi nhập vào Store listing.

## Gửi bản MSIX lên Partner Center

1. Mở sản phẩm có Store ID `9P2G1TVC1ZPX` và kiểm tra lại Product identity.
2. Tạo submission mới, tải `MamboOJ-Utilities-win-x64.msix` trong mục Packages.
3. Kiểm tra version, kiến trúc và restricted capability được Partner Center nhận.
4. Hoàn tất listing tiếng Việt/Anh, screenshots, chính sách riêng tư, age ratings
   và ghi chú kiểm duyệt ở trên. Đính kèm thông tin WebView2 prerequisite và
   kết quả kiểm thử phù hợp.
5. Chủ sản phẩm review và gửi certification. Quyết định thời điểm publish nằm
   trong submission của Partner Center.

Trang sản phẩm là [MamboOJ Utilities trên Microsoft Store](https://apps.microsoft.com/detail/9P2G1TVC1ZPX).
Website chính thức là [mambooj.io.vn](https://mambooj.io.vn).

## Tài liệu Microsoft

- [Đóng gói desktop app bằng manifest](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-manual-conversion).
- [MakeAppx và kiểm tra package](https://learn.microsoft.com/en-us/windows/msix/package/create-app-package-with-makeappx-tool).
- [Điều kiện sẵn sàng gửi MSIX vào Store](https://learn.microsoft.com/en-us/windows/apps/publish/store-readiness-checklist).
- [Quy tắc package/version và ký bởi Store](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/app-package-requirements?pivots=store-installer-msix).
- [WebView2 Runtime và phân phối](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution).
- [Dữ liệu của packaged desktop app](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes).
