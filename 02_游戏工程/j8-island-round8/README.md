# 最后的空中支援 · 歼-8E 海岛战役

[下载第八轮正式版](../../03_试玩包/歼8海岛战役-第八轮.html) · [下载提案同款玩法](../../03_试玩包/歼8海岛战役-第八轮-提案同款.html)。下载后用支持 WebGL 2 的桌面浏览器打开。GitHub 文件页可点 **Download raw file** 下载。游戏可离线运行。

点击「起飞出击」后，飞机自动离舰并持续前飞。用 W / S 加减速，A / D 压翼转向，↑ / ↓ 改变高度。松开按键后，飞机沿新航向恢复巡航。将黄圈对准红军编队，按空格投放，掩护蓝军夺取山顶。正式版的炸弹在黄圈内随机落下，低飞会缩小散布范围，橙圈标出实际爆炸区。提案同款使用第六轮的覆盖判定，两套玩法共用第八轮场景和仪表。飞回航母光圈并降低高度可补给。按 Esc 或切换窗口可暂停。暂停菜单可查看操作和切换音效。坠毁后仍可观战，胜负由地面战况决定。

这是独立的街机玩法，飞行操控、补给和投放均为游戏设定。歼-8E 模型沿用[团队原有模型](../wuji-fiveflight-live/assets/j8.glb)。本工程独立构建，不需要启动 Godot。

## 从源码运行

在本目录使用 Node.js 和 npm。以下步骤已在 Node.js 24 和桌面 Chrome 验证。

```sh
npm ci
npm test
npm run build
npm run test:browser
npm run build -- --classic
npm run test:browser:classic
```

构建默认写入 `../../03_试玩包/歼8海岛战役-第八轮.html`，加 `--classic` 时写入 `../../03_试玩包/歼8海岛战役-第八轮-提案同款.html`。也可以指定输出位置，例如 `npm run build -- ./artifacts/game.html`。

浏览器测试需要本机已安装 Google Chrome。设置环境变量 `J8_FULL_FLIGHT=1` 可追加存活获胜、坠毁后获胜两条完整流程。设置 `J8_CAPTURE=1` 可保存截图到 `artifacts/`。如需按正常游戏速度录制操作，先运行 `npx playwright install ffmpeg`，再运行 `node test/arcade.mjs`。可运行 `node test/check-input.mjs` 检查连续点按投放和失焦暂停。

[第八轮前端验收与复现说明](docs/第八轮前端验收.md)

![歼-8E 投放命中后，左下角显示近景](../../04_截图/j8-island-round8.jpg)
