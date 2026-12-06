# test2 — Cocos Creator 3.8.8 项目

本项目目录已按 **Cocos Creator 3.8.8** 配置好，项目类型为 **Empty(2D)**，自带一个默认 2D 场景 `assets/main.scene`。

## 已配置的组件

| 组件 | 版本 | 安装位置 |
| --- | --- | --- |
| Cocos Creator | 3.8.8 (2025-12-16) | `C:\Users\33006\Cocos\Creator\3.8.8` |
| Visual Studio Community 2022 | 17.14.18 (MSVC 14.44) | `E:\vs`（原有安装，已确认含 C++ 桌面工作负载） |
| JDK | Temurin 17.0.20.1 | `C:\Users\33006\Cocos\jdk17\jdk-17.0.20.1+1` |
| Android SDK | API 29–36, Build-Tools 35/36 | `%LOCALAPPDATA%\Android\Sdk` |
| Android NDK | 22.1.7171670 (r22b) | `%LOCALAPPDATA%\Android\Sdk\ndk\22.1.7171670` |
| Android CMake | 3.22.1 | `%LOCALAPPDATA%\Android\Sdk\cmake\3.22.1` |
| Android cmdline-tools | 19.0 | `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest` |

> 本机没有管理员权限，以上组件全部为**用户级安装**，没有修改系统目录。
> 原有 `JAVA_HOME=E:\JavaJdk`（JDK 23）已保留在文档中，需要时可切回。

## 快速开始

在 VS Code 的 PowerShell 终端中，先允许本地脚本执行（只需一次）：

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

启动编辑器并打开本项目：

```powershell
.\launch-creator.ps1
```

一键检查所有组件路径与版本：

```powershell
.\verify-env.ps1
```

只想在当前终端使用环境（java / adb / sdkmanager / CocosCreator）：

```powershell
. .\env.ps1
```

## 命令行构建

Web Desktop：

```powershell
.\build-web.ps1              # debug
.\build-web.ps1 -Mode release
```

Android（需要已配置签名；默认使用调试密钥库）：

```powershell
.\build-android.ps1
```

构建退出码：`36` 成功，`32` 参数不合法，`34` 构建出错。日志在 `build\logs\`。

## 目录结构

```
test2/
├─ assets/                     # 资源（main.scene 为默认 2D 场景）
├─ native/                     # Android 构建生成的原生工程模板
├─ settings/v2/packages/       # 项目设置（engine.json：2D 模块裁剪）
├─ profiles/v2/packages/       # 编辑器界面状态
├─ .creator/                   # 资源导入默认规则
├─ env.ps1                     # 会话级环境变量
├─ verify-env.ps1              # 环境自检（路径 + 版本）
├─ launch-creator.ps1          # 启动 Creator 并打开项目
├─ build-web.ps1               # Web 构建
├─ build-android.ps1           # Android 构建
├─ build-config-android.json   # Android 构建参数（包名/ABI/API 级别等）
├─ package.json                # 项目标识（uuid + creator.version=3.8.8）
├─ docs/ENVIRONMENT.md         # 详细环境说明
└─ tsconfig.json
```

## 已验证（本机实测）

| 命令 | 结果 | 耗时 |
| --- | --- | --- |
| `.\build-web.ps1`（debug） | 退出码 **36**，生成 `build/web-desktop` | 约 5 秒（增量） |
| `.\build-web.ps1 -Mode release` | 退出码 **36**，生成压缩版 `build/web-desktop` | 约 49 秒 |
| `.\build-android.ps1`（build 阶段） | 退出码 **36**，生成 `build/android/proj` | 约 27 秒 |

Android 工程实际参数（来自生成的 `gradle.properties`）：

- `PROP_COMPILE_SDK_VERSION=36`
- `PROP_TARGET_SDK_VERSION=35`
- `PROP_BUILD_TOOLS_VERSION=36.0.0`
- `PROP_NDK_VERSION=22.1.7171670`
- `PROP_APP_ABI=arm64-v8a:x86_64`
- AGP `8.10.1`，Gradle Wrapper `8.11.1`

> 尚未执行 APK 编译（`make` / `assembleDebug`）。首次在 Android Studio 打开 `build/android/proj` 或运行 `gradlew.bat assembleDebug` 时，会自动下载 Gradle 8.11.1 与依赖，耗时较长。

## 课程实验

三个实验的源码、构建脚本、截图与实验报告都在 `experiments/` 下：

| 实验 | 目录 | 说明 |
| --- | --- | --- |
| 实验一：基于 GDI 的二维游戏地图场景绘制 | [experiments/lab1-isometric-map](experiments/lab1-isometric-map/README.md) | C++/MFC 等距菱形地图，附已编译的 Win32 预览版 |
| 实验二：二维游戏场景绘制 —— 英雄快跑 | [experiments/lab2-hero-run](experiments/lab2-hero-run/README.md) | Cocos Creator 3.8.8 横版跑酷，全程序化绘制，附已编译的 **Windows 原生窗口版**（另有 Web 构建） |
| 实验三：迷宫寻宝 —— A\* 寻路 | [experiments/lab3-maze-treasure](experiments/lab3-maze-treasure/README.md) | Cocos Creator 3.8.8 30×20 迷宫 + A\* 寻宝，含 Web 构建与自动化测试 |

总览与一键运行命令见 [experiments/README.md](experiments/README.md)。

## 重要说明

1. **`ELECTRON_RUN_AS_NODE` 必须清除**：VS Code 终端会注入 `ELECTRON_RUN_AS_NODE=1`，此时运行 `CocosCreator.exe --project ...` 会报 `bad option: --project`。`env.ps1` 已自动 `Remove-Item Env:ELECTRON_RUN_AS_NODE`，所以请务必用 `launch-creator.ps1` / `build-*.ps1` 启动。
2. **不要直接双击 `CocosCreator.exe` 打开项目**：直接启动时进程 PATH 里可能仍是 JDK 23。用 `launch-creator.ps1` 启动，或先 `. .\env.ps1` 再运行 `CocosCreator.exe --project .`。
3. Android 包名当前为 `com.example.tbsf`，发布前请改 `build-config-android.json` 与构建面板中的 **Game Package Name**。
4. `apiLevel` 设为 35（Google Play 2026 要求 targetSdk 35）。若 NDK 22 编译报 API 级别错误，可在构建面板降低 API 级别，或后续升级 NDK（Creator 3.8.8 官方推荐 21/22）。
5. Android 构建使用的 CMake 是 SDK 内的 3.22.1；本机另装的 CMake 4.4.2 不参与 Android 构建。
6. 项目没有用 Dashboard 创建，已直接套用 3.8.8 自带模板并写入 `creator.version`，首次打开会自动生成 `library/`、`temp/`、`local/`。
7. `build-web.ps1` 的 debug/release 输出到同一目录 `build/web-desktop`，release 会覆盖 debug。

详细环境说明与验证命令见 [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md)。
