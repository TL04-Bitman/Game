// PixelArt.h 先定义 NOMINMAX 再拉 windows.h；放在最前面，MFC 版编译同一份
// 文件时也不会被 windows.h 的 min/max 宏干扰。
#include "PixelArt.h"

#include "MapRenderer.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <string>

namespace lab1 {
namespace {

unsigned int hash2(int x, int y, unsigned int seed) {
    unsigned int h = static_cast<unsigned int>(x) * 374761393u
                   + static_cast<unsigned int>(y) * 668265263u
                   + seed * 2246822519u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return h ^ (h >> 16);
}

void fillRectColor(HDC dc, int left, int top, int right, int bottom, COLORREF color) {
    HGDIOBJ oldBrush = SelectObject(dc, GetStockObject(DC_BRUSH));
    HGDIOBJ oldPen = SelectObject(dc, GetStockObject(NULL_PEN));
    SetDCBrushColor(dc, color);
    RECT rc{ left, top, right, bottom };
    FillRect(dc, &rc, static_cast<HBRUSH>(GetStockObject(DC_BRUSH)));
    SelectObject(dc, oldPen);
    SelectObject(dc, oldBrush);
}

void fillPoly(HDC dc, const POINT* pts, int count, COLORREF fill, COLORREF border) {
    HGDIOBJ oldBrush = SelectObject(dc, GetStockObject(DC_BRUSH));
    HGDIOBJ oldPen = SelectObject(dc, GetStockObject(DC_PEN));
    SetDCBrushColor(dc, fill);
    SetDCPenColor(dc, border);
    Polygon(dc, pts, count);
    SelectObject(dc, oldPen);
    SelectObject(dc, oldBrush);
}

void drawText(HDC dc, HFONT font, const wchar_t* text, int x, int y,
              COLORREF color, bool shadow = true) {
    if (!font || !text) {
        return;
    }
    HFONT oldFont = static_cast<HFONT>(SelectObject(dc, font));
    SetBkMode(dc, TRANSPARENT);
    const int len = static_cast<int>(wcslen(text));
    if (shadow) {
        SetTextColor(dc, RGB(8, 16, 30));
        TextOutW(dc, x + 2, y + 2, text, len);
    }
    SetTextColor(dc, color);
    TextOutW(dc, x, y, text, len);
    SelectObject(dc, oldFont);
}

struct Metrics {
    double tw = 64.0;
    double th = 32.0;
    double heightStep = 17.0;
    double originX = 0.0;
    double originY = 0.0;
};

Metrics computeMetrics(int width, int height) {
    Metrics m;
    const int span = MapData::COLS + MapData::ROWS;
    const double availW = std::max(120.0, width - 80.0);
    const double availH = std::max(120.0, height - 170.0);

    // 地图总宽 = (COLS+ROWS)*tw/2；总高约为 (COLS+ROWS)*th/2 + 4*heightStep。
    const double twByWidth = availW * 2.0 / span;
    const double twByHeight = availH * 2.0 / (span * 0.5 + 4.4);
    m.tw = std::clamp(std::min(twByWidth, twByHeight), 28.0, 88.0);
    // 格子宽对齐到 4 的倍数：这样 tw/4 是整数，材质纹素数与之对应，
    // 斜切贴图时每个纹素正好覆盖 2×1 个屏幕像素。
    m.tw = std::round(m.tw / 4.0) * 4.0;
    m.th = m.tw * 0.5;
    m.heightStep = m.th * 0.55;

    const double mapH = span * m.th * 0.5 + 4.0 * m.heightStep;
    m.originX = width * 0.5;
    m.originY = (height - mapH) * 0.5 + 48.0 + m.th * 0.5 + 2.0 * m.heightStep;
    return m;
}


void drawSky(HDC dc, int width, int height, double time) {
    const int u = pixel::BgUnit(width);
    const int horizon = static_cast<int>(height * 0.62);
    const auto snap = [u](double v) { return static_cast<int>(std::lround(v / u)) * u; };

    // 1. 天空：十档定量色带 + 档间棋盘抖动，近看全是方块，没有渐变糊边。
    pixel::Sky(dc, width, height, horizon);

    // 2. 方形太阳：纯色方块 + 一格亮黄描边。纵向让开顶部标题/操作提示，也落在地平线之上。
    const double sunMinY = 64.0 + 8.0 * u;
    const double sunMaxY = std::max(sunMinY, horizon - 8.0 * u);
    pixel::Sun(dc, snap(width * 0.80), snap(std::clamp(height * 0.17, sunMinY, sunMaxY)), u);

    // 3. 方块云：所有尺寸都对齐到背景方块，随时间横向漂移（暂停时 time 不再增长）。
    for (int i = 0; i < 7; ++i) {
        const double base = 60.0 + i * 173.0;
        const double drift = time * (5.0 + i * 1.9);
        const double x = std::fmod(base + drift, static_cast<double>(width) + 420.0) - 210.0;
        const int cy = snap(56 + (i * 73) % std::max(80, height / 3));
        pixel::Cloud(dc, snap(x), cy, u * (1 + i % 2), i);
    }

    // 4. 两层台阶状远山：山脊高度量化到方块，边缘只有台阶，没有抗锯齿斜线。
    pixel::MountainRange(dc, width, height, horizon + 20, u, std::max(70, height / 5), 0x1F35u,
                         RGB(134, 166, 196), RGB(164, 192, 218),
                         RGB(120, 152, 184), RGB(108, 140, 174));
    pixel::MountainRange(dc, width, height, horizon + 120, u, std::max(60, height / 7), 0x77A2u,
                         RGB(96, 132, 166), RGB(120, 156, 188),
                         RGB(84, 118, 152), RGB(72, 104, 140));
}



void drawTile(HDC dc, const MapData& map, int x, int y, const Metrics& m, double time) {
    const int type = map.tileAt(x, y);
    const int z = map.heightAt(x, y);

    const int tw = std::max(8, static_cast<int>(std::lround(m.tw)));
    const int th = std::max(4, static_cast<int>(std::lround(m.th)));
    const int sx = static_cast<int>(std::lround(m.originX + (x - y) * m.tw * 0.5));
    const int sy = static_cast<int>(std::lround(m.originY + (x + y) * m.th * 0.5 - z * m.heightStep));

    // 同种地形烘焙了 3 张变体，按格子哈希挑一张，整片地形才不会一模一样。
    const int variant = static_cast<int>(hash2(x, y, map.seed ^ 0x5EEDu) % pixel::kTexVariants);
    const pixel::FaceTextures& tex = pixel::Textures().face(type, variant, time);

    // 先画朝向观察者的两个立面（只画高出来的那一截）。
    const int nzRight = (x + 1 < MapData::COLS) ? map.heightAt(x + 1, y) : -1;
    if (z > nzRight) {
        const int drop = std::max(2, static_cast<int>(std::lround((z - nzRight) * m.heightStep))
                                    + (nzRight < 0 ? 5 : 0));
        // 贴图的 x 轴沿墙面顶边（右上角 → 菱形下角），y 轴向下延伸 = 墙面高度。
        tex.sideRight.blit(dc,
            POINT{ sx + tw / 2, sy },
            POINT{ sx, sy + th / 2 },
            POINT{ sx + tw / 2, sy + drop });
    }

    const int nzLeft = (y + 1 < MapData::ROWS) ? map.heightAt(x, y + 1) : -1;
    if (z > nzLeft) {
        const int drop = std::max(2, static_cast<int>(std::lround((z - nzLeft) * m.heightStep))
                                    + (nzLeft < 0 ? 5 : 0));
        tex.sideLeft.blit(dc,
            POINT{ sx - tw / 2, sy },
            POINT{ sx, sy + th / 2 },
            POINT{ sx - tw / 2, sy + drop });
    }

    // 顶面：菱形四角 = 北 → 东 → 南 → 西，正好对应贴图的四角。
    tex.top.blit(dc,
        POINT{ sx, sy - th / 2 },
        POINT{ sx + tw / 2, sy },
        POINT{ sx - tw / 2, sy });

    // 陆地与水相邻时，沿边缘点一串阶梯浪花（像素台阶代替斜线）。
    const int foam = std::max(2, tw / 24);
    if (type != TERRAIN_WATER) {
        if (x + 1 < MapData::COLS && map.tileAt(x + 1, y) == TERRAIN_WATER && z == map.heightAt(x + 1, y)) {
            pixel::StairLine(dc, sx + tw / 2, sy, sx, sy + th / 2, foam, RGB(226, 244, 255));
        }
        if (y + 1 < MapData::ROWS && map.tileAt(x, y + 1) == TERRAIN_WATER && z == map.heightAt(x, y + 1)) {
            pixel::StairLine(dc, sx - tw / 2, sy, sx, sy + th / 2, foam, RGB(226, 244, 255));
        }
    }

    // 最后画装饰物；前面的地砖会自然遮住它们的底部，形成正确的前后关系。
    const int decor = map.decorAt(x, y);
    if (decor != DECOR_NONE) {
        // 一个像素单位跟着格子尺寸缩放，保证装饰物与方块共用同一套纹素网格。
        const int unit = std::max(1, static_cast<int>(std::lround(m.tw / 24.0)));
        const int baseY = sy + th / 6;
        const unsigned int dseed = hash2(x, y, map.seed ^ 0xabcdu);
        if (decor == DECOR_TREE) {
            pixel::Tree(dc, sx, baseY, unit, dseed);
        } else if (decor == DECOR_ROCK) {
            pixel::Rock(dc, sx, baseY, unit, dseed);
        } else {
            pixel::Flower(dc, sx, baseY, unit, dseed);
        }
    }
}

} // namespace

void MapRenderer::drawHud(HDC dc, int width, int height, const MapData& map,
                          const RenderOptions& options) {
    const auto measure = [dc](HFONT font, const wchar_t* text) {
        HFONT old = static_cast<HFONT>(SelectObject(dc, font));
        SIZE size{};
        GetTextExtentPoint32W(dc, text, static_cast<int>(wcslen(text)), &size);
        SelectObject(dc, old);
        return size.cx;
    };

    drawText(dc, m_titleFont, L"等距菱形地图 · 程序化场景", 24, 10, RGB(255, 246, 214));
    const wchar_t* subtitle = L"GDI 双缓冲  |  18×18 地形  |  Minecraft 像素材质 + 分形噪声";
    drawText(dc, m_subtitleFont, subtitle, 28, 48, RGB(202, 226, 246));

    wchar_t seedText[64]{};
    swprintf_s(seedText, L"SEED  %u", map.seed);
    drawText(dc, m_smallFont, seedText, width - measure(m_smallFont, seedText) - 24, 18,
             RGB(224, 238, 250));

    // 窄窗口时副标题会顶到右侧的操作提示，这时把提示挪到下一行。
    const wchar_t* controls = L"R 重新生成    空格 暂停/继续";
    const int controlsX = width - measure(m_smallFont, controls) - 24;
    const int controlsY = (controlsX < 28 + measure(m_subtitleFont, subtitle) + 16) ? 74 : 48;
    drawText(dc, m_smallFont, controls, controlsX, controlsY, RGB(208, 228, 246));

    // 底部图例条。
    const int barTop = height - 46;
    fillRectColor(dc, 0, barTop, width, height, RGB(22, 34, 54));
    fillRectColor(dc, 0, barTop, width, barTop + 1, RGB(78, 108, 142));

    const int itemW = std::max(110, (width - 48) / 5);
    const int y = height - 30;
    for (int i = 0; i < TERRAIN_COUNT; ++i) {
        const int x = 24 + i * itemW;
        POINT diamond[4] = {
            { x, y },
            { x + 9, y + 4 },
            { x, y + 8 },
            { x - 9, y + 4 },
        };
        fillPoly(dc, diamond, 4, kTerrainStyles[i].top, RGB(236, 244, 250));
        drawText(dc, m_smallFont, kTerrainStyles[i].name, x + 15, y - 7, RGB(226, 238, 250), false);
    }

    if (options.paused) {
        const wchar_t* pauseText = L"已暂停 · 按空格继续";
        const int boxW = 240;
        const int boxH = 46;
        const int boxX = (width - boxW) / 2;
        fillRectColor(dc, boxX, 96, boxX + boxW, 96 + boxH, RGB(16, 28, 46));
        fillRectColor(dc, boxX, 96, boxX + 1, 96 + boxH, RGB(120, 160, 200));
        fillRectColor(dc, boxX + boxW - 1, 96, boxX + boxW, 96 + boxH, RGB(120, 160, 200));
        drawText(dc, m_hudFont, pauseText,
                 boxX + (boxW - measure(m_hudFont, pauseText)) / 2, 106, RGB(255, 238, 196));
    }
}


MapRenderer::~MapRenderer() {
    releaseFonts();
}

void MapRenderer::ensureFonts() {
    if (m_titleFont) {
        return;
    }
    m_titleFont = CreateFontW(-30, 0, 0, 0, FW_BOLD, FALSE, FALSE, FALSE,
        DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY,
        DEFAULT_PITCH | FF_DONTCARE, L"Microsoft YaHei");
    m_subtitleFont = CreateFontW(-16, 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
        DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY,
        DEFAULT_PITCH | FF_DONTCARE, L"Microsoft YaHei");
    m_hudFont = CreateFontW(-22, 0, 0, 0, FW_BOLD, FALSE, FALSE, FALSE,
        DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY,
        DEFAULT_PITCH | FF_DONTCARE, L"Microsoft YaHei");
    m_smallFont = CreateFontW(-15, 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
        DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY,
        DEFAULT_PITCH | FF_DONTCARE, L"Microsoft YaHei");
}

void MapRenderer::releaseFonts() {
    if (m_titleFont) { DeleteObject(m_titleFont); m_titleFont = nullptr; }
    if (m_subtitleFont) { DeleteObject(m_subtitleFont); m_subtitleFont = nullptr; }
    if (m_hudFont) { DeleteObject(m_hudFont); m_hudFont = nullptr; }
    if (m_smallFont) { DeleteObject(m_smallFont); m_smallFont = nullptr; }
}

void MapRenderer::render(HDC target, int width, int height, const MapData& map,
                         double time, const RenderOptions& options) {
    if (!target || width <= 0 || height <= 0) {
        return;
    }
    ensureFonts();

    HDC mem = CreateCompatibleDC(target);
    HBITMAP bitmap = CreateCompatibleBitmap(target, width, height);
    if (!mem || !bitmap) {
        if (bitmap) { DeleteObject(bitmap); }
        if (mem) { DeleteDC(mem); }
        return;
    }

    HGDIOBJ oldBitmap = SelectObject(mem, bitmap);
    drawScene(mem, width, height, map, time, options);
    BitBlt(target, 0, 0, width, height, mem, 0, 0, SRCCOPY);

    SelectObject(mem, oldBitmap);
    DeleteObject(bitmap);
    DeleteDC(mem);
}

void MapRenderer::drawScene(HDC dc, int width, int height, const MapData& map,
                            double time, const RenderOptions& options) {
    SetBkMode(dc, TRANSPARENT);
    SetMapMode(dc, MM_TEXT);
    drawSky(dc, width, height, time);

    const Metrics m = computeMetrics(width, height);
    const double tw = m.tw;
    const double th = m.th;

    // 纹素数跟着格子大小走（tw 已对齐到 4 的倍数），窗口缩放后材质会自动重烘。
    pixel::Textures().configure(static_cast<int>(std::lround(m.tw / 4.0)));

    // 岛下像素阴影：菱形按方块量化成一级级台阶，不再出现斜线糊边。
    const int bgUnit = pixel::BgUnit(width);
    const int shadowSpan = std::max(MapData::COLS, MapData::ROWS);
    const int shadowCx = static_cast<int>(std::lround(
        m.originX + (MapData::COLS - MapData::ROWS) * tw * 0.25));
    const int shadowCy = static_cast<int>(std::lround(
        m.originY + (MapData::COLS + MapData::ROWS) * th * 0.25 + 22.0));
    pixel::StairDiamondShadow(dc, shadowCx, shadowCy,
                              static_cast<int>(std::lround(shadowSpan * tw * 0.5)),
                              static_cast<int>(std::lround(shadowSpan * th * 0.5)),
                              bgUnit, RGB(44, 62, 92), RGB(35, 51, 78));

    // 从后往前按 x+y 的深度顺序绘制菱形，保证遮挡关系正确。
    for (int sum = 0; sum <= MapData::COLS + MapData::ROWS - 2; ++sum) {
        for (int x = 0; x < MapData::COLS; ++x) {
            const int y = sum - x;
            if (y < 0 || y >= MapData::ROWS) {
                continue;
            }
            drawTile(dc, map, x, y, m, time);
        }
    }

    if (options.showHud) {
        drawHud(dc, width, height, map, options);
    }
}


} // namespace lab1

