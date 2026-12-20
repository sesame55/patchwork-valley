# 遊戲資產

這個資料夾放正式美術資產。遊戲啟動時讀取 `manifest.json`：每一欄填本資料夾底下的相對路徑，填 `null` 就沿用程式內建的暫代物。

```json
{
  "character": "models/spool-worker.glb",
  "scene": "models/old-sheet-valley.glb",
  "clothTexture": "textures/bridge-cloth.png"
}
```

格式、尺度、要對齊的座標、動畫名稱和自我檢查方式，都寫在 [H03 第一關交接 §04](../../docs/H03_OLD_SHEET_VALLEY_HANDOFF.md)。
