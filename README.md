# 五机试飞场 · Five Machine Flight

> 05 赛道 · AI + 航空航天科普与互动  
> 基于郑航校园五架退役真机：初教-6、运-12II、强-5、歼-7、歼-8E  
> 当前版本：B-lite（五机五任务，可玩、已通过本地自动化验收）

## 一句话

**五架退役真机，五种任务。让退役的真机，继续上课。**

## 先看这几份

- [00_先看这里_交接说明.md](./00_先看这里_交接说明.md) — 接手队友先读：当前状态、运行方法、玩法边界、规则与下一步
- [01_进度与思路/项目描述.md](./01_进度与思路/项目描述.md) — 当前项目的完整描述（定位/玩法/已实现/边界/AI/下一步）
- [01_进度与思路/当前玩法与设计思路.md](./01_进度与思路/当前玩法与设计思路.md) — 玩法、五机任务表、设计思路
- [01_进度与思路/下一步_自由飞行与大地图_任务书.md](./01_进度与思路/下一步_自由飞行与大地图_任务书.md) — 自由飞行/大地图任务书
- [02_游戏工程/wuji-fiveflight-live](./02_游戏工程/wuji-fiveflight-live) — B-lite 源工程（Godot 4.8）
- [03_试玩包/试玩_Web_B_lite.zip](./03_试玩包/试玩_Web_B_lite.zip) — 解压后双击 `Start.cmd` 本地试玩
- [04_截图](./04_截图) — 机库、初教-6 训练、强-5 目标、歼-7 截击、Web 菜单

## 独立试玩 · 歼-8E 海岛战役（第八轮）

[下载《最后的空中支援》](./03_试玩包/歼8海岛战役.html) · [提案同款玩法](./03_试玩包/歼8海岛战役-提案同款.html) · [源码与测试说明](./02_游戏工程/j8-island/README.md)

下载 HTML 文件后用桌面 Chrome 打开即可离线游玩。W / S 加减速，A / D 压翼转向，↑ / ↓ 升降，空格投放，Esc 暂停。掩护蓝军夺取山顶，坠毁后可继续观战。该玩法独立于 B-lite 五机任务。

## 当前状态

- B-lite 五机五任务：`mission_test.gd` 通过 `MISSIONS=5  ANSWERS=5  ERRORS=0`
- Web 构建：base Web 壳 + 今日 PCK；本地 Playwright 实测加载约 0.81s（lean PCK 1.77MB、gzip wasm 9.56MB）
- 字体缺字已用 `FlightFallback.ttf` 修复
- 已知边界：单跑道固定方向、无 A/D 转向、无完整起落航线/着陆、游戏内 AI 尚未接入
- 当前版本基于团队已有赛前 base；最终提交需如实说明“团队基础 + 今日新增”

## 快速运行

```powershell
# 浏览器版：解压 03_试玩包/试玩_Web_B_lite.zip 后
Start.cmd

# 本地 Godot 4.8
D:\Godot\4.8-stable\Godot_v4.8-stable_win64.exe --path .\02_游戏工程\wuji-fiveflight-live

# 自动化验收
D:\Godot\4.8-stable\Godot_v4.8-stable_win64_console.exe --headless --path .\02_游戏工程\wuji-fiveflight-live --script res://mission_test.gd
```
