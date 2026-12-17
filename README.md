# Y3 开发助手（OhMyGame 插件）

把 Y3-Helper 在 VSCode 里最常用的那部分能力搬进 OhMyGame：运行地图、看游戏日志、在运行中的游戏里执行 Lua、搜索物编。AI 也能直接调用同一套能力，改完文件后自己启动/重启并验证。

## 面板做什么

右侧面板“Y3 开发助手”：

- **地图**：识别项目、入口关卡、地图目录、编辑器路径、是否使用云脚本。
- **运行**：启动 / 重启 / 停止游戏。启动时插件会在 `127.0.0.1` 上监听一个空闲端口，把端口写进 `<map>/script/log/helper_port.lua`，游戏启动后自己连上来（和 Y3-Helper 的协议一致）。
- **日志与终端**：助手日志（游戏 `print` / 日志等级上色前的原文）、游戏脚本日志 `script/.log/*.log`、编辑器日志 `LocalData/LocalLog/*.log`；下方输入框把 Lua 命令发进游戏控制台。
- **物编搜索**：`#关羽`、`#关羽.attack_phy`、数字 key、英文字段名；结果点开显示文件与字段值。

## AI 能用的工具

`y3_status`、`y3_launch_game`、`y3_restart_game`、`y3_stop_game`、`y3_get_logs`、`y3_exec_lua`、`y3_search_objects`。

配套 Skill `y3-map-workflow` 说明了改完物编/Lua 后为什么要重启、文件都在哪。

## 设置

| 设置 | 作用 |
| --- | --- |
| 编辑器路径 | `Editor.exe` 的完整路径；留空则读注册表 `HKLM\SOFTWARE\Classes\y3editor`。 |
| 地图目录 | 指定要运行/搜索的关卡目录；留空自动找 `<项目>/maps/` 下的入口关卡。 |
| 助手端口 | 固定端口，`0` 为自动。端口每次启动都会重新写进 `helper_port.lua`，多工程不冲突。 |

## 和 Y3-Helper 的差别

已经做到的：游戏启动、助手协议连接（日志、Lua 控制台、玩家信息）、物编搜索、脚本/编辑器日志。

没有做的（原版依赖 VSCode 的部分）：

- 树形视图 / 自定义视图、输入框弹窗、远程终端 UI——OhMyGame 里改用面板日志和控制台。
- 本地云脚本调试（`actboy168.lua-debug` 附加、写入 `debugger_path.lua`/`debugger_port.lua` 和 `main.lua` 引导）。
- VSCode 命令转发（游戏调用 `command` 的部分会被忽略）、MCP Server（OhMyGame 用插件工具代替）。
- 多开玩家、Tracy、截图、UI 预览热更。

游戏里调用 `y3.develop.helper` 的既有代码不用改：连上以后 `print`、`updatePlayer`、`prepareForRestart` 都会正常走到这里，`createTreeView` 之类的通知会被安全忽略。

一张地图同一时间只会连一个助手：如果游戏是用 VSCode 版 Y3-Helper 启动的，它连的是 VSCode，这里的日志和控制台就不会有输出；用本插件的“重启”启动一次即可。
