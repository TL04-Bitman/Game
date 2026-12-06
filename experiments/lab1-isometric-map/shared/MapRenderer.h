#pragma once

#include "MapData.h"

#include <windows.h>

namespace lab1 {

struct RenderOptions {
    bool showHud = true;
    bool paused = false;
};

// 纯 GDI 渲染器：MFC 的 CView 和 Win32 预览共用同一套绘制代码。
// 每帧先画到内存 DC，再 BitBlt 到目标 DC，避免闪烁。
class MapRenderer {
public:
    MapRenderer() = default;
    ~MapRenderer();

    MapRenderer(const MapRenderer&) = delete;
    MapRenderer& operator=(const MapRenderer&) = delete;

    void render(HDC target, int width, int height, const MapData& map,
                double time, const RenderOptions& options);

private:
    void drawScene(HDC dc, int width, int height, const MapData& map,
                   double time, const RenderOptions& options);
    void drawHud(HDC dc, int width, int height, const MapData& map,
                 const RenderOptions& options);

    void ensureFonts();
    void releaseFonts();

    HFONT m_titleFont = nullptr;
    HFONT m_subtitleFont = nullptr;
    HFONT m_hudFont = nullptr;
    HFONT m_smallFont = nullptr;
};

} // namespace lab1
