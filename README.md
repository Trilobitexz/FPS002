# FPS002

Three.js 第一人稱射擊遊戲，使用 HTML、CSS 和 JavaScript，透過 GitHub Pages 發布靜態遊戲頁。

競技場加入分層霓虹地面標記、外圍信標、星空與行星遠景，以及高樓發光窗帶；這些場景效果不改變碰撞與戰鬥規則。

## 專案結構

```text
FPS002/
├── FPS002.html       # 遊戲本體
├── index.html        # Pages 網域根目錄導向遊戲頁
├── .github/workflows/pages.yml # 只發布靜態遊戲頁
├── api/              # 舊版 PHP 排行榜程式，暫不部署
└── database/         # 舊版 MySQL 資料表定義，暫不部署
```

## 排行榜狀態

目前先停用排行榜、成績上傳和玩家名單功能。遊戲結束畫面仍會顯示本局分數與等級。`api/` 和 `database/` 保留作為舊版參考；GitHub Actions 只發布 `index.html` 和 `FPS002.html`。

## 本機預覽

可直接用瀏覽器開啟 `FPS002.html`。遊戲會從 CDN 載入 Three.js r128，因此需要網路連線與支援 WebGL 的瀏覽器。

## GitHub Pages

工作流程只會將 `index.html` 和 `FPS002.html` 發布至 GitHub Pages，不會發布 PHP、資料庫或 GitHub 來源檔。每次推送至 `main` 後會自動部署；第一次使用時，需在 GitHub 專案的 **Settings → Pages → Build and deployment** 將來源設為 **GitHub Actions**。

網站網址：<https://trilobitexz.github.io/FPS002/>。

GitHub Pages 只託管靜態檔案，不會執行 PHP，也不會連線舊 MySQL。排行榜目前停用；若日後恢復，需另外接上雲端後端與資料庫。
