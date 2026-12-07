# FPS002

Three.js 第一人稱射擊遊戲，使用 HTML、CSS 和 JavaScript，部署目標為 Firebase Hosting。

## 專案結構

```text
FPS002/
├── FPS002.html       # 遊戲本體
├── index.html        # Hosting 網域根目錄導向遊戲頁
├── firebase.json     # Firebase Hosting 設定
├── api/              # 舊版 PHP 排行榜程式，暫不部署
└── database/         # 舊版 MySQL 資料表定義，暫不部署
```

## 排行榜狀態

目前先停用排行榜、成績上傳和玩家名單功能。遊戲結束畫面仍會顯示本局分數與等級。`api/` 和 `database/` 保留作為舊版參考，Firebase Hosting 設定會排除 PHP 檔案與資料庫目錄。

## 本機預覽

可直接用瀏覽器開啟 `FPS002.html`。遊戲會從 CDN 載入 Three.js r128，因此需要網路連線與支援 WebGL 的瀏覽器。

## Firebase Hosting

需要一個 Firebase 專案。設定好專案後，從此資料夾執行：

```sh
npx -y firebase-tools@latest deploy --only hosting
```

Firebase Hosting 只發布遊戲頁，不會執行 PHP，也不會連線舊 MySQL。之後若要恢復排行榜，需另行接上 Firebase Firestore 並設定安全規則。
