# 五机试飞场 · 工作区索引

> 日期：2026-12-20（比赛日）  
> 赛道：05 · AI + 航空航天科普与互动  
> 当前基础：任涵毓的 `wujishifeichang-art-fiveflight`（03_Demo/project）已由团队确认作为基础  
> 当前工程：`C:\Users\28125\Documents\deepseek-harness\default-workspace\wuji-fiveflight-live`

## 今天先看这几份

| 文件 | 作用 |
|---|---|
| [开发文档.md](./开发文档.md) | 素材处理、关卡处理、技术架构、测试与完成标准 |
| [执行步骤.md](./执行步骤.md) | 按顺序执行的 6 小时开发步骤、命令、检查点与兜底 |
| [分工文档.md](./分工文档.md) | 今天的分工、沟通协议、交接物与禁止事项 |
| [方案备选.md](./方案备选.md) | 4 个方案对比、推荐顺序与切换条件 |
| [今日改动记录.md](./今日改动记录.md) | 赛前基础 vs 今日新增的留痕；提交说明用 |
| [Codex-Web导出提示词.md](./Codex-Web导出提示词.md) | 给 Codex 6.3 旗舰/涵毓的整套 Web 导出与托管提示词 |
| [Codex-Web托管提示词.md](./Codex-Web托管提示词.md) | **当前适用**：把已构建好的 `build_web/web` 上传成公开 HTTPS 链接 |
| [项目文档.md](./项目文档.md) | 12-19 的项目背景、用户/价值/路演/五机资料（历史版本，部分安排已被本页文档取代） |

## 当前状态

- 原始 ZIP 与 `wuji-fiveflight-review` 保持不动。
- `wuji-fiveflight-live` 从 `03_Demo/project` 复制；首次无头启动缺少导入缓存，执行 `--headless --import` 后修复。
- 基线测试已通过：`AIRCRAFT=5  ANSWERS=5  ERRORS=0`。
- **B-lite 已完成（10:05 左右）**：`Flight.gd` 已加入 `MISSION` 五机五任务、专属操作与判定（CJ-6/Y-12II 的 `F` 襟翼、Y-12II 的 `C` 重载、Q-5 的 `Space` 投放、J-7/J-8E 的 `Shift` 加力/高空目标）；`mission_test.gd` 通过：`MISSIONS=5  ANSWERS=5  ERRORS=0`。
- B-lite 截图在 `wuji-fiveflight-live/qa_b/`：`flight_0.png`（初教-6 训练）、`flight_2.png`（强-5 低空目标）、`flight_3.png`（歼-7 截击目标）。
- `baseline_test.gd` 是 **base 原逻辑** 的回归脚本；B-lite 下因为新增了襟翼/重载/投放要求会按设计失败，日常验证改用 `mission_test.gd`。
- **Web 构建已打通（绕过模板方案）**：`--export-pack "Web"` 生成 `build_test/index.pck`，复用 base 的 Web 壳放在 `build_web/web/`；本地 Playwright 已加载成功，菜单/字体正常。字体缺失已用 `assets/FlightFallback.ttf`（Noto Sans SC 缺字子集，14.7KB）修复；字体许可沿用 `OFL.txt`。
- **UUMit 已发布（private）**：`https://app-8877--yuhua.uua2a.com/`（或 `https://yuhua.uua2a.com/s/app-8877/`）；当前仅本人可打开。
- 可直接分发的 Web 包：`wuji-fiveflight-live/FiveFlight_B_lite_Web.zip`（约 13.1MB；解压后可双击 `Start.cmd`，但该本地版仅供离线兜底，正式提交仍需公开链接）。
- **加载慢已处理（10:58）**：原 wasm 32MB 未压缩经 UUMit 私有隧道传输；已改用 `build_web/serve_gzip.py`（gzip：wasm→9.56MB、js→70KB、pck→1.74MB；PCK 精简到 1.77MB）。新后台 job `pwsh-472490338531457e`，仍监听 8877。本地 Playwright 加载 0.81s；外部 UUMit 需用户硬刷新验证。机器与 DSH 会话保持运行，本地服务不能停。
- 规则提醒：保留原始包与哈希；今天的改动单独记录。最终提交材料写清“团队基础 + 今日新增”，不要把赛前 Web 包当作今天的新成果。

## 关键路径

- 原始包：`C:\Users\28125\Documents\deepseek-harness\default-workspace\wuji-fiveflight-review\wujishifeichang-art-fiveflight`
- 今日工程：`C:\Users\28125\Documents\deepseek-harness\default-workspace\wuji-fiveflight-live`
- Godot 4.8：`D:\Godot\4.8-stable\Godot_v4.8-stable_win64_console.exe`
- 回归命令：

```powershell
& 'D:\Godot\4.8-stable\Godot_v4.8-stable_win64_console.exe' --headless --path 'C:\Users\28125\Documents\deepseek-harness\default-workspace\wuji-fiveflight-live' --script res://baseline_test.gd
```

```powershell
# B-lite 验收
& 'D:\Godot\4.8-stable\Godot_v4.8-stable_win64_console.exe' --headless --path 'C:\Users\28125\Documents\deepseek-harness\default-workspace\wuji-fiveflight-live' --script res://mission_test.gd
```
