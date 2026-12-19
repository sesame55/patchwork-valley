# 世界從接縫打開

單人 2.5D 網頁冒險。玩家是線軸小工，靠穿線、收放線與拆線改變布料地形。

第一階段為 **舊被單谷**。同一片布先搭橋，再改成通往谷底的坡道。

- [Claude 開發交接](docs/CLAUDE_HANDOFF.md)
- [主角定稿圖](art/reference/hero-final.png)
- [Blender 布橋材質測試](art/reference/cloth-bridge-material-study.png)
- [驗收結果與實玩紀錄](docs/PLAYTEST.md)
- [Codex 美術交接](docs/CODEX_HANDOFF.md)

Codex 負責美術與遊戲資產，Claude 負責網頁程式。

## 開始

需要 Node.js 20 以上（開發時用 Node 24.18、npm 11.18）。

```bash
npm install        # 安裝依賴
npm run dev        # 開發伺服器：http://localhost:5173
npm run build      # 型別檢查 + 建置到 dist/
npm run preview    # 預覽建置結果
npm test           # 遊戲邏輯測試（Vitest）
npm run playtest   # 用本機 Edge／Chrome 自動走完整關，截圖存到 docs/screenshots/
npm run art-check  # 角色近照與全景截圖，存到 art/check/（不進版控）
```

`dist/` 需要透過伺服器開啟，例如 `npm run preview`。直接雙擊 `index.html` 不會執行。

## 操作

| 按鍵 | 動作 |
| --- | --- |
| A／D、← → | 移動 |
| Space | 跳 |
| 1 | 把布穿到右岸上扣眼（也可點場景中的「上扣眼」） |
| 2 | 把布穿到背面低扣眼（翻開掛布後才出現） |
| E／Q | 收線／放線（每次 20%。不到 60% 時布橋太凹，走上去會滑到中間、過不去） |
| F | 翻開掛布（站在右岸邊緣，或谷底右側岩壁前） |
| X | 拆線，布垂回左岸 |
| V | 斜側觀察：鏡頭稍微轉向，看布的厚度與背面 |
| C | 角色近看（美術檢查用，也可在網址加 `?closeup`） |
| R | 重來 |

畫面下方的按鈕可以做到同樣的事。

## 關卡流程

1. **搭橋**：左岸的布只縫住一端。穿到右岸上扣眼，收線到 60% 以上，過橋。
2. **翻開掛布**：右岸邊緣垂著一片掛布，翻上去後露出藏在背面的青色低扣眼。
3. **拆線下谷**：拆線讓布垂回左岸，從右岸邊緣跳進谷底，碰觸青色拉環，右岸出口會打開。
4. **改接成坡**：把同一片布接到背面扣眼，形成從谷底通往左岸的斜坡，走回左岸。
5. **開門離開**：重新接上上扣眼，過橋，走進出口。完成畫面可以重試。

如果還沒翻開掛布就掉進谷底，可以在谷底右側岩壁前按 F，從下方掀開掛布，再接成坡道回去。

## 程式結構

```
src/
  level/oldSheetValley.ts   關卡資料：地面、扣眼、掛布樞軸、拉環、出口（Y 向上）
  game/cloth.ts             布片曲線：顯示網格和可踩表面共用的同一組函式
  game/game.ts              遊戲狀態、動作、角色移動與碰撞（不依賴 Three.js）
  game/guide.ts             目標與情境提示文字
  render/view.ts            Three.js 場景、正交側視鏡頭、動畫、點選扣眼
  render/clothMesh.ts       每格依曲線重建布片網格
  render/placeholders.ts    暫代美術，角色比例依 art/reference/hero-final.png（Codex 的 GLB 交付後替換）
  render/assets.ts          依 public/assets/manifest.json 條件式載入 GLB 與材質
  ui/hud.ts                 狀態徽章、扣眼標籤、提示、完成畫面
tests/flow.test.ts          整關流程、網格與碰撞同步、恢復路徑
scripts/playtest.mjs        真實瀏覽器的自動實玩與截圖
scripts/art-check.mjs       遊戲內美術檢查截圖
prototype/                  先前的單檔試作（參考用）
```

**布片同步原則**：布片的狀態只有三個數字：固定端、目前端點、下垂量。`game/cloth.ts` 用這三個數字算出曲線，網格的頂面和碰撞高度都由這條曲線來。看得到、已接好的布一律踩得住；拆線或換扣眼時布在移動，這段期間不能踩，所以不會留下看不見卻踩得到的橋。張力不到 60% 時布橋仍然撐得住角色，但凹得太深，角色會滑到中間、爬不出兩側。下垂量用彈簧計算，收放線時布會晃一下，網格和碰撞同樣讀這個值。
