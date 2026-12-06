# Cocos Creator 3.8.8 环境说明

## 1. 版本要求 vs 本机实际

| 项目 | Cocos Creator 3.8 官方要求 | 本机实际 |
| --- | --- | --- |
| 编辑器 | 3.8.8 | 3.8.8（官方 zip 包，非 Dashboard） |
| 操作系统 | Windows 10/11 x64 | Windows x64 |
| Visual Studio | 2019 16.7+ / 2022，含「使用 C++ 的桌面开发」 | VS Community 2022 17.14.18，MSVC 14.44，Windows SDK 10.0.26100 |
| JDK（Android） | 17 | Temurin 17.0.20.1 |
| Android NDK | 21–22 | 22.1.7171670 (r22b) |
| Android CMake | 3.22.1（AGP 默认） | SDK 内 3.22.1 |
| Python | 3.x（编辑器自带 Node，不强制） | Python 3.14 / 3.13 |
| CMake（桌面原生） | 3.8+ | 4.4.2（仅桌面/自定义构建可能用到） |



## 2. 安装路径

```
C:\Users\33006\Cocos\
├─ Creator\3.8.8\                     # CocosCreator.exe（约 3.5 GB）
├─ jdk17\jdk-17.0.20.1+1\             # Temurin JDK 17
├─ downloads\                         # 安装包（可删除，约 1.3 GB）
└─ ndk-install.log                    # NDK 安装日志（可删除）

C:\Users\33006\AppData\Local\Android\Sdk\
├─ cmdline-tools\latest\              # sdkmanager 19.0
├─ ndk\22.1.7171670\
├─ cmake\3.22.1\
├─ platforms\android-29 ... android-36
└─ build-tools\35.0.0 / 36.0.0

E:\vs\                                # 原有 VS2022 Community（未改动）
```

## 3. 环境变量（用户级，已写入注册表）

| 变量 | 值 |
| --- | --- |
| `JAVA_HOME` | `C:\Users\33006\Cocos\jdk17\jdk-17.0.20.1+1` |
| `ANDROID_HOME` | `C:\Users\33006\AppData\Local\Android\Sdk` |
| `ANDROID_SDK_ROOT` | 同上 |
| `ANDROID_NDK_HOME` | `...\Android\Sdk\ndk\22.1.7171670` |
| `NDK_ROOT` | 同上 |
| `COCOS_CREATOR_HOME` | `C:\Users\33006\Cocos\Creator\3.8.8` |
| `PATH`（用户级，前置） | JDK17\bin、platform-tools、cmdline-tools\latest\bin、Creator 目录 |

**原有值备份**：`JAVA_HOME` 原为 `E:\JavaJdk`（JDK 23）。若要恢复：

```powershell
[Environment]::SetEnvironmentVariable('JAVA_HOME', 'E:\JavaJdk', 'User')
```


## 4. 验证命令

```powershell
. .\env.ps1

java -version                     # 应为 17.0.20.1
sdkmanager --version              # 应为 19.0
adb version
sdkmanager --list_installed       # 应包含 ndk;22.1.7171670、cmake;3.22.1

# 一键自检（路径 + 版本）
.\verify-env.ps1

# Creator 版本（文件版本，避免启动 GUI）
(Get-Item "$env:COCOS_CREATOR_HOME\CocosCreator.exe").VersionInfo.ProductVersion

# VS C++ 编译器
cmd /c '"E:\vs\VC\Auxiliary\Build\vcvars64.bat" >nul && cl'
```

## 5. 启动与构建

```powershell
# 打开项目（推荐，自动加载 JDK17 环境）
.\launch-creator.ps1

# 构建 Web Desktop
.\build-web.ps1
.\build-web.ps1 -Mode release

# 构建 Android
.\build-android.ps1
```

Creator 命令行退出码：`32` 参数错误、`34` 构建失败、`36` 成功。
日志位置：`build\logs\*.out.log` / `*.err.log`。

### 5.1 本机已完成的验证

| 操作 | 结果 |
| --- | --- |
| `build-web.ps1`（debug） | 退出码 36，约 5 秒（增量） |
| `build-web.ps1 -Mode release` | 退出码 36，约 49 秒 |
| `build-android.ps1`（build 阶段） | 退出码 36，约 27 秒，生成 `build\android\proj` |

Android 生成参数：compileSdk 36、targetSdk 35、build-tools 36.0.0、NDK 22.1.7171670、ABI `arm64-v8a:x86_64`、AGP 8.10.1、Gradle Wrapper 8.11.1。


### 5.2 重要：ELECTRON_RUN_AS_NODE

VS Code 的终端会注入 `ELECTRON_RUN_AS_NODE=1`。这会让 `CocosCreator.exe` 以 Node 模式运行，并报：

```
CocosCreator.exe: bad option: --project
```

`env.ps1` 已自动清除该变量；因此请通过 `launch-creator.ps1` / `build-web.ps1` / `build-android.ps1` 启动 Creator，不要直接双击 exe 或在未加载环境的终端里运行 Creator。

## 6. 在编辑器内配置 Android

首次打开 Creator 后，建议检查：

1. **偏好设置 → 程序管理器 / 外部程序**
   - Android SDK：`C:\Users\33006\AppData\Local\Android\Sdk`
   - Android NDK：`...\Sdk\ndk\22.1.7171670`
   - JDK：`C:\Users\33006\Cocos\jdk17\jdk-17.0.20.1+1`
2. **项目 → 构建发布 → Android**
   - Game Package Name：`com.example.tbsf`（自行修改）
   - Target API Level：35
   - APP ABI：`arm64-v8a`（真机）/ `x86_64`（模拟器）
   - 使用调试密钥库：勾选（仅调试）
3. 首次 Android 编译若提示缺组件，用 Android Studio 打开 `build\android\proj` 让 Gradle 同步一次。

## 7. 常见问题

**Q: 启动 Creator 报「项目版本不匹配」？**
`package.json` 已写 `creator.version = 3.8.8`；若提示升级，选择「使用当前版本打开」即可。

**Q: Android 构建报 `Unsupported class file major version`？**
说明用到了 JDK 23。请通过 `launch-creator.ps1` 启动，或在 Creator 偏好设置里把 JDK 指向 17。

**Q: 构建报 NDK 找不到？**
确认 `ANDROID_NDK_HOME` 指向 `...\ndk\22.1.7171670`，且该目录下存在 `source.properties`。

**Q: 需要卸载/回滚？**
删除 `C:\Users\33006\Cocos` 与 `%LOCALAPPDATA%\Android\Sdk\ndk\22.1.7171670`、`cmake\3.22.1` 即可；用户环境变量用 `[Environment]::SetEnvironmentVariable(...,$null,'User')` 清除。

## 8. 版本依据

- Cocos Creator 3.8.8 官方下载：`https://download.cocos.com/CocosCreator/v3.8.8/CocosCreator-v3.8.8-win-121518.zip`（2025-12-16 发布）
- 命令行构建文档：<https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-in-command-line.html>
- Android 构建选项：<https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/android/build-options-android.html>
- 原生环境要求：<https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/native-options.html>
