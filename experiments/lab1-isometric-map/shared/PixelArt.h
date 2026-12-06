#pragma once

#ifndef NOMINMAX
#define NOMINMAX
#endif

#include <windows.h>

#include <algorithm>
#include <cmath>

// =====================================================================
// Minecraft 像素风格的程序化材质（纯 GDI）
//
// 做法：每种地形先烘焙成 n×n（顶面）/ n×(n/2)（立面）的 32 位位图，
// 再用 GDI 的 PlgBlt 把矩形位图斜切贴到等距菱形 / 立面平行四边形上。
// 材质里每个纹素都是整块色块，观感与 MC 的方块贴图一致；纹理只在纹素数
// 变化时重烘（水面每 0.1 秒重绘，相当于 10 fps 的像素动画），绘制时只是一次
// 位图斜切，帧率不受影响。树、岩石、花、云同样用整像素方块拼出来，
// 全部去掉圆角与渐变。
//
// Win32 预览版（shared/MapRenderer.cpp）与 MFC 版
// （mfc/MfcMapRenderer.cpp）共用这一份实现，两个版本画面完全一致。
// =====================================================================
namespace lab1 {
namespace pixel {

// 材质分辨率不是固定的：等距投影里菱形的“纹素宽”= tw / (2 * 纹素数)，
// 要让每个纹素正好落在 2×1 个屏幕像素上（最近邻采样才不会一半纹素行被抽掉，
// 画面糊成雪花），纹素数必须取 格子宽 / 4。窗口大小变了就按新尺寸重烘一次。
constexpr int kTopTexMin = 6;      // 顶面材质最少纹素数
constexpr int kTopTexMax = 24;     // 顶面材质最多纹素数
constexpr int kTexVariants = 3;    // 每种地形烘焙 3 张变体，按格子哈希挑选
constexpr double kWaterFrameStep = 0.1; // 水面材质刷新间隔（10 fps 的像素动画）

/** 立面纹理的行数：墙面在屏幕上没有被等距压缩，行数取顶面的一半刚好是方纹素。 */
inline int SideTexRows(int topTexels) {
    return std::max(2, topTexels / 2);
}

inline unsigned int Hash(int x, int y, unsigned int seed) {
    unsigned int h = static_cast<unsigned int>(x) * 374761393u
                   + static_cast<unsigned int>(y) * 668265263u
                   + seed * 2246822519u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return h ^ (h >> 16);
}

inline float Rand01(int x, int y, unsigned int seed) {
    return (Hash(x, y, seed) & 0x00FFFFFFu) / 16777215.0f;
}

/** 32 位 DIB 使用的颜色：0x00RRGGBB。 */
inline unsigned int ToDib(COLORREF c) {
    return (static_cast<unsigned int>(GetRValue(c)) << 16)
         | (static_cast<unsigned int>(GetGValue(c)) << 8)
         | static_cast<unsigned int>(GetBValue(c));
}

/** 整体调暗/调亮，用于立面与材质变体。 */
inline unsigned int Dim(unsigned int rgb, float factor) {
    const int r = std::clamp(static_cast<int>(((rgb >> 16) & 0xFFu) * factor), 0, 255);
    const int g = std::clamp(static_cast<int>(((rgb >> 8) & 0xFFu) * factor), 0, 255);
    const int b = std::clamp(static_cast<int>((rgb & 0xFFu) * factor), 0, 255);
    return (static_cast<unsigned int>(r) << 16)
         | (static_cast<unsigned int>(g) << 8)
         | static_cast<unsigned int>(b);
}

/** 无边框实心矩形：像素画的基础笔刷。 */
inline void FillSolidRect(HDC dc, int left, int top, int right, int bottom, COLORREF color) {
    if (right <= left || bottom <= top) {
        return;
    }
    HGDIOBJ oldBrush = SelectObject(dc, GetStockObject(DC_BRUSH));
    HGDIOBJ oldPen = SelectObject(dc, GetStockObject(NULL_PEN));
    SetDCBrushColor(dc, color);
    RECT rc{ left, top, right, bottom };
    FillRect(dc, &rc, static_cast<HBRUSH>(GetStockObject(DC_BRUSH)));
    SelectObject(dc, oldPen);
    SelectObject(dc, oldBrush);
}

/** 32 位 DIB 画布：直接写内存像素。 */
struct Canvas {
    unsigned int* pixels = nullptr;
    int w = 0;
    int h = 0;

    void put(int x, int y, unsigned int rgb) {
        if (!pixels || x < 0 || y < 0 || x >= w || y >= h) {
            return;
        }
        pixels[y * w + x] = rgb;
    }

    /**
     * 整行首地址，不做边界检查：铺满整张贴图时用它逐行写。
     * 注意别把这里改回逐像素的 put——MSVC /O1、/O2 会在“带边界判断的
     * 内联写 + 哈希取色”这种组合上错误地整行跳过（实测 16×16 的草皮
     * 会丢掉 4~6、10~12 行，画面上就是一串黑条）。
     */
    unsigned int* row(int y) {
        return pixels + static_cast<size_t>(y) * static_cast<size_t>(w);
    }

    unsigned int at(int x, int y) const {
        if (!pixels || x < 0 || y < 0 || x >= w || y >= h) {
            return 0;
        }
        return pixels[y * w + x];
    }

    void fill(unsigned int rgb) {
        if (!pixels) {
            return;
        }
        const int n = w * h;
        for (int i = 0; i < n; ++i) {
            pixels[i] = rgb;
        }
    }

    bool valid() const { return pixels != nullptr; }
};

/** 一张可斜切的像素材质（顶部 DIB + 内存 DC）。 */
class Texture {
public:
    Texture() = default;
    ~Texture() { destroy(); }

    Texture(const Texture&) = delete;
    Texture& operator=(const Texture&) = delete;

    void create(int width, int height) {
        destroy();
        if (width <= 0 || height <= 0) {
            return;
        }
        w = width;
        h = height;

        BITMAPINFO info{};
        info.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
        info.bmiHeader.biWidth = w;
        info.bmiHeader.biHeight = -h;   // 负高度 = 自上而下，纹素坐标与阅读顺序一致
        info.bmiHeader.biPlanes = 1;
        info.bmiHeader.biBitCount = 32;
        info.bmiHeader.biCompression = BI_RGB;

        void* bits = nullptr;
        m_bitmap = CreateDIBSection(nullptr, &info, DIB_RGB_COLORS, &bits, nullptr, 0);
        if (!m_bitmap || !bits) {
            destroy();
            return;
        }
        m_pixels = static_cast<unsigned int*>(bits);
        m_dc = CreateCompatibleDC(nullptr);
        if (!m_dc) {
            destroy();
            return;
        }
        m_oldBitmap = SelectObject(m_dc, m_bitmap);
    }

    void destroy() {
        if (m_dc) {
            if (m_oldBitmap) {
                SelectObject(m_dc, m_oldBitmap);
            }
            DeleteDC(m_dc);
        }
        if (m_bitmap) {
            DeleteObject(m_bitmap);
        }
        m_dc = nullptr;
        m_bitmap = nullptr;
        m_oldBitmap = nullptr;
        m_pixels = nullptr;
        w = 0;
        h = 0;
    }

    Canvas canvas() { return Canvas{ m_pixels, w, h }; }
    Canvas canvas() const { return Canvas{ m_pixels, w, h }; }
    bool valid() const { return m_dc != nullptr && m_pixels != nullptr; }

    /**
     * 把整张贴图斜切到平行四边形上：ul → ur 是贴图的 x 轴，ul → ll 是 y 轴。
     * COLORONCOLOR = 最近邻采样，纹素边缘保持硬边，不会被插值成模糊。
     */
    void blit(HDC dest, POINT ul, POINT ur, POINT ll) const {
        if (!valid() || !dest) {
            return;
        }
        const POINT corners[3] = { ul, ur, ll };
        const int oldMode = SetStretchBltMode(dest, COLORONCOLOR);
        PlgBlt(dest, corners, m_dc, 0, 0, w, h, nullptr, 0, 0);
        SetStretchBltMode(dest, oldMode);
    }

private:
    HDC m_dc = nullptr;
    HBITMAP m_bitmap = nullptr;
    HGDIOBJ m_oldBitmap = nullptr;
    unsigned int* m_pixels = nullptr;
    int w = 0;
    int h = 0;
};

// ---------------------------------------------------------------------
// 材质绘制：全部按 16×16 纹素手绘，配色取自 Minecraft 原版方块
// ---------------------------------------------------------------------

/** 取 0..count-1 的哈希下标，顺手夹住越界值。 */
inline int ShadeIndex(int x, int y, unsigned int seed, int count) {
    const int n = std::max(1, count);
    int idx = static_cast<int>(Rand01(x, y, seed) * (static_cast<float>(n) - 0.001f));
    if (idx < 0) {
        idx = 0;
    } else if (idx >= n) {
        idx = n - 1;
    }
    return idx;
}

/** 用哈希噪点铺满整张贴图：逐行取指针直写，避免 put 的边界判断被优化器搞坏。 */
inline void FillNoise(Canvas t, unsigned int seed, const unsigned int* shades, int count) {
    for (int y = 0; y < t.h; ++y) {
        unsigned int* dst = t.row(y);
        for (int x = 0; x < t.w; ++x) {
            dst[x] = shades[ShadeIndex(x, y, seed, count)];
        }
    }
}

/** 泥土底纹（草方块侧面、土径侧面共用）。 */
inline void PaintDirt(Canvas t, unsigned int seed) {
    static const unsigned int kDirt[4] = { 0x8B6444u, 0x7A563Au, 0x96714Cu, 0x6B4A32u };
    FillNoise(t, seed, kDirt, 4);
}

/** 草方块顶面：黄绿色噪点 + 零星亮草叶。 */
inline void PaintGrassTop(Canvas t, unsigned int seed) {
    static const unsigned int kShades[4] = { 0x86B84Cu, 0x7AAE44u, 0x93C45Au, 0x6FA03Cu };
    FillNoise(t, seed, kShades, 4);
    // 草叶按 1/4 贴图大小分块撒，纹素数变化时分布密度保持不变。
    const int cell = std::max(2, t.w / 4);
    for (int cy = 0; cy < t.h; cy += cell) {
        for (int cx = 0; cx < t.w; cx += cell) {
            if (Rand01(cx + 1, cy + 2, seed ^ 0x51u) < 0.45f) {
                continue;
            }
            const int px = std::min(t.w - 1, cx + static_cast<int>(Rand01(cx, cy, seed ^ 0x17u) * cell));
            const int py = std::min(t.h - 1, cy + static_cast<int>(Rand01(cx, cy, seed ^ 0x29u) * cell));
            const bool light = Rand01(px, py, seed ^ 0x3Du) > 0.5f;
            t.put(px, py, light ? 0xADD86Fu : 0x5E8C34u);
        }
    }
}

/** 草方块侧面：泥土 + 顶上 1/4 高度的草皮，下缘按列起伏（MC 的经典锯齿边）。 */
inline void PaintGrassSide(Canvas t, unsigned int seed) {
    PaintDirt(t, seed);
    static const unsigned int kGrass[3] = { 0x7AAE44u, 0x86B84Cu, 0x6FA03Cu };
    const int band = std::max(1, t.h / 4);
    for (int x = 0; x < t.w; ++x) {
        const int depth = band + static_cast<int>(Hash(x, 5, seed ^ 0x9Bu) % static_cast<unsigned int>(band + 1));
        for (int y = 0; y < depth && y < t.h; ++y) {
            t.row(y)[x] = kGrass[ShadeIndex(x, y, seed ^ 0x33u, 3)];
        }
    }
}

/** 沙地顶面：淡沙色噪点 + 粗沙粒。 */
inline void PaintSandTop(Canvas t, unsigned int seed) {
    static const unsigned int kShades[4] = { 0xE3D5A4u, 0xD9C996u, 0xEBDFB2u, 0xCFBF8Cu };
    FillNoise(t, seed, kShades, 4);
    const int specks = std::max(4, t.w * t.h / 20);
    for (int i = 0; i < specks; ++i) {
        const int px = static_cast<int>(Rand01(i * 5 + 1, i * 3 + 2, seed ^ 0x71u) * (t.w - 0.001f));
        const int py = static_cast<int>(Rand01(i * 7 + 3, i * 11 + 4, seed ^ 0x8Fu) * (t.h - 0.001f));
        t.put(px, py, (i % 3 == 0) ? 0xC2B07Eu : 0xF4EAC2u);
    }
}

/** 土径顶面：夯实的黄褐色泥土 + 碎石点。 */
inline void PaintRoadTop(Canvas t, unsigned int seed) {
    static const unsigned int kShades[4] = { 0x9C8158u, 0x8E7350u, 0xA98C63u, 0x836A49u };
    FillNoise(t, seed, kShades, 4);
    const int specks = std::max(4, t.w * t.h / 18);
    for (int i = 0; i < specks; ++i) {
        const int px = static_cast<int>(Rand01(i * 3 + 1, i * 5 + 7, seed ^ 0x5Au) * (t.w - 0.001f));
        const int py = static_cast<int>(Rand01(i * 7 + 2, i * 11 + 1, seed ^ 0xA5u) * (t.h - 0.001f));
        t.put(px, py, (i % 4 == 0) ? 0x7C786Fu : ((i % 4 == 1) ? 0xB8A176u : 0x6F5838u));
    }
}

/** 土径侧面：泥土 + 顶上 1/8 高度的压实土。 */
inline void PaintRoadSide(Canvas t, unsigned int seed) {
    PaintDirt(t, seed);
    static const unsigned int kPath[3] = { 0x9C8158u, 0x8E7350u, 0xA98C63u };
    const int band = std::max(1, t.h / 8);
    for (int x = 0; x < t.w; ++x) {
        const int depth = band + static_cast<int>(Hash(x, 3, seed ^ 0x4Du) % static_cast<unsigned int>(band + 1));
        for (int y = 0; y < depth && y < t.h; ++y) {
            t.row(y)[x] = kPath[ShadeIndex(x, y, seed ^ 0x9Fu, 3)];
        }
    }
}

/** 圆石：4×4 错缝石块 + 1 像素砖缝，MC 的经典 cobblestone。 */
inline void PaintCobble(Canvas t, unsigned int seed, float brightness) {
    static const unsigned int kStone[4] = { 0x8E8E8Eu, 0x7E7E7Eu, 0x9A9A9Au, 0x747474u };
    t.fill(Dim(0x5A5A5Au, brightness));

    const int cell = std::max(3, t.w / 4);
    int row = 0;
    for (int cy = 0; cy < t.h; cy += cell, ++row) {
        const int offset = (row % 2 == 0) ? 0 : 2; // 错缝砌法
        for (int cx = -cell; cx < t.w; cx += cell) {
            const int x0 = cx + offset;
            const unsigned int base = kStone[ShadeIndex(row, cx, seed, 4)];
            const unsigned int stone = Dim(base, brightness);
            for (int y = cy + 1; y < std::min(cy + cell, t.h); ++y) {
                unsigned int* dst = t.row(y);
                for (int x = std::max(x0 + 1, 0); x < std::min(x0 + cell, t.w); ++x) {
                    dst[x] = stone;
                }
            }
            // 每块石头一个 1 像素高光，外加偶尔一道暗裂纹
            const int hx = x0 + 1 + static_cast<int>(Rand01(cx, cy, seed ^ 0x21u) * 1.999f);
            const int hy = cy + 1 + static_cast<int>(Rand01(cx, cy, seed ^ 0x43u) * 1.999f);
            t.put(hx, hy, Dim(0xB6B6B6u, brightness));
            if (Rand01(cx, cy, seed ^ 0x67u) > 0.65f) {
                t.put(hx, std::min(cy + cell - 1, hy + 2), Dim(0x5F5F5Fu, brightness));
            }
        }
    }
}

/** 水面顶面：蓝色噪点 + 阶梯状波纹，随时间沿 +x 漂移。 */
inline void PaintWaterTop(Canvas t, unsigned int seed, double time) {
    static const unsigned int kShades[3] = { 0x3F76E4u, 0x3767D2u, 0x4C84ECu };
    FillNoise(t, seed, kShades, 3);

    // 波纹波长按纹素数缩放：纹素变少时波形不会退化成噪点。
    const double kx = 0.85 * 16.0 / static_cast<double>(std::max(1, t.w));
    const double ky = 1.9 * 16.0 / static_cast<double>(std::max(1, t.h));
    const double phase = time * 2.4;
    for (int y = 0; y < t.h; ++y) {
        unsigned int* dst = t.row(y);
        for (int x = 0; x < t.w; ++x) {
            const double v = std::sin(phase + x * kx + y * ky);
            if (v > 0.85) {
                dst[x] = 0x8FBAFFu;
            } else if (v > 0.68) {
                dst[x] = 0x5E96F2u;
            }
        }
    }

    // 零星反光点，让水面有颗粒感
    for (int i = 0; i < 4; ++i) {
        const int px = static_cast<int>(Rand01(i * 13 + 3, i * 7 + 5, seed ^ 0x1Fu) * (t.w - 0.001f));
        const int py = static_cast<int>(Rand01(i * 5 + 9, i * 17 + 2, seed ^ 0xC3u) * (t.h - 0.001f));
        t.put(px, py, 0xC7DEFFu);
    }
}

inline unsigned int TextureSeed(int type, int variant) {
    return static_cast<unsigned int>(type) * 7919u
         + static_cast<unsigned int>(variant) * 2654435761u
         + 0x9E3779B9u;
}

/** 顶面材质分发（类型编号与 lab1::TerrainType 一致）。 */
inline void PaintTop(Canvas t, int type, unsigned int seed, double time) {
    switch (type) {
    case 0: PaintGrassTop(t, seed); break;        // TERRAIN_GRASS
    case 1: PaintWaterTop(t, seed, time); break;  // TERRAIN_WATER
    case 2: PaintRoadTop(t, seed); break;         // TERRAIN_ROAD
    case 3: PaintSandTop(t, seed); break;         // TERRAIN_SAND
    case 4: PaintCobble(t, seed, 1.0f); break;    // TERRAIN_STONE
    default: PaintGrassTop(t, seed); break;
    }
}

/** 立面材质分发，最后整体压暗：左侧更暗，保持两个立面的明暗关系。 */
inline void PaintSide(Canvas t, int type, unsigned int seed, bool leftSide) {
    switch (type) {
    case 0: PaintGrassSide(t, seed); break;      // 草方块侧面：草皮 + 泥土
    case 1: PaintWaterTop(t, seed, 0.0); break;  // 水面没有立面，兜底
    case 2: PaintRoadSide(t, seed); break;       // 土径侧面
    case 3: PaintSandTop(t, seed); break;        // 沙地侧面
    case 4: PaintCobble(t, seed, 1.0f); break;   // 圆石侧面
    default: PaintDirt(t, seed); break;
    }
    const float k = leftSide ? 0.60f : 0.84f;
    for (int i = 0; i < t.w * t.h; ++i) {
        t.pixels[i] = Dim(t.pixels[i], k);
    }
}

/** 一块地形需要的三张贴图：顶面 + 右立面 + 左立面。 */
struct FaceTextures {
    Texture top;
    Texture sideRight;
    Texture sideLeft;
};

/** 材质仓库：懒加载并缓存；窗口改变导致纹素数变化时重烘一次。水面按时间重绘顶面。 */
class TextureBank {
public:
    /**
     * 设定顶面材质的纹素数（格子宽度 / 4 时每个纹素正好 2×1 屏幕像素）。
     * 返回是否真的重烘了。
     */
    bool configure(int topTexels) {
        const int n = std::clamp(topTexels, kTopTexMin, kTopTexMax);
        if (m_ready && n == m_topTexels) {
            return false;
        }
        m_topTexels = n;
        buildAll();
        return true;
    }

    int topTexels() const { return m_topTexels; }

    const FaceTextures& face(int type, int variant, double time) {
        if (!m_ready) {
            buildAll();
        }
        if (type == 1 && std::fabs(time - m_waterTime) > kWaterFrameStep) { // TERRAIN_WATER
            buildWater(time);
        }
        const int v = std::clamp(variant, 0, kTexVariants - 1);
        const int ty = std::clamp(type, 0, kTypeCount - 1);
        return m_faces[ty][v];
    }

private:
    static constexpr int kTypeCount = 5; // 与 lab1::TERRAIN_COUNT 一致

    void buildAll() {
        const int top = m_topTexels;
        const int sideRows = SideTexRows(top);
        for (int type = 0; type < kTypeCount; ++type) {
            for (int v = 0; v < kTexVariants; ++v) {
                FaceTextures& f = m_faces[type][v];
                const unsigned int seed = TextureSeed(type, v);

                f.top.create(top, top);
                PaintTop(f.top.canvas(), type, seed, 0.0);

                f.sideRight.create(top, sideRows);
                PaintSide(f.sideRight.canvas(), type, seed ^ 0x2F1Du, false);

                f.sideLeft.create(top, sideRows);
                PaintSide(f.sideLeft.canvas(), type, seed ^ 0x8A3Bu, true);
            }
        }
        m_ready = true;
        m_waterTime = 0.0;
    }

    void buildWater(double time) {
        m_waterTime = time;
        for (int v = 0; v < kTexVariants; ++v) {
            PaintTop(m_faces[1][v].top.canvas(), 1, TextureSeed(1, v), time);
        }
    }

    FaceTextures m_faces[kTypeCount][kTexVariants];
    int m_topTexels = 16;
    bool m_ready = false;
    double m_waterTime = -1.0e9;
};

inline TextureBank& Textures() {
    static TextureBank bank;
    return bank;
}

// ---------------------------------------------------------------------
// 像素画小工具：全部用整数方块拼，不用圆和抗锯齿斜线
// ---------------------------------------------------------------------

/** 沿任意方向铺一串方块，用像素台阶代替斜线（浪花、边线）。 */
inline void StairLine(HDC dc, int x1, int y1, int x2, int y2, int cell, COLORREF color) {
    const int c = std::max(1, cell);
    const int dx = x2 - x1;
    const int dy = y2 - y1;
    const int steps = std::max(1, std::max(std::abs(dx), std::abs(dy)) / c);
    for (int i = 0; i <= steps; ++i) {
        const int px = x1 + dx * i / steps;
        const int py = y1 + dy * i / steps;
        FillSolidRect(dc, px, py, px + c, py + c, color);
    }
}

/** 方块化的投影：三行台阶，避免出现圆弧。 */
inline void Shadow(HDC dc, int cx, int baseY, int halfWidth, int unit, COLORREF color) {
    const int u = std::max(1, unit);
    const int w = std::max(u, halfWidth);
    FillSolidRect(dc, cx - w, baseY - u, cx + w, baseY, color);
    FillSolidRect(dc, cx - w + u, baseY - 2 * u, cx + w - u, baseY - u, color);
    FillSolidRect(dc, cx - w + 2 * u, baseY, cx + w - 2 * u, baseY + u, color);
}

/** MC 风格橡树：2 纹素宽树干 + 逐行收窄的像素树冠。 */
inline void Tree(HDC dc, int cx, int baseY, int unit, unsigned int seed) {
    const int u = std::max(1, unit);
    const COLORREF leafDark = RGB(46, 98, 38);
    const COLORREF leaf = RGB(64, 122, 48);
    const COLORREF leafLight = RGB(92, 152, 62);
    const COLORREF leafHi = RGB(122, 178, 78);

    Shadow(dc, cx, baseY, 5 * u, u, RGB(48, 84, 46));

    // 树干（左半亮、右半暗）
    const int trunkH = 7 * u;
    FillSolidRect(dc, cx - u, baseY - trunkH, cx + u, baseY, RGB(96, 66, 40));
    FillSolidRect(dc, cx - u, baseY - trunkH, cx, baseY, RGB(122, 88, 54));
    FillSolidRect(dc, cx - u, baseY - u, cx + u, baseY, RGB(74, 50, 30));

    // 树冠：8 行方块，上窄下宽，整体压在树干上
    static const int kRows[8] = { 4, 8, 12, 14, 14, 12, 8, 4 };
    const int rows = 8;
    const int canopyTop = baseY - trunkH + u - rows * u;
    for (int i = 0; i < rows; ++i) {
        const int half = kRows[i] / 2;
        const int x0 = cx - half * u;
        const int x1 = x0 + kRows[i] * u;
        COLORREF color = leaf;
        if (i < 2) {
            color = leafLight;
        } else if (i >= rows - 2) {
            color = leafDark;
        }
        FillSolidRect(dc, x0, canopyTop + i * u, x1, canopyTop + (i + 1) * u, color);
    }

    // 每 4 个纹素随机点一个亮/暗像素，让树冠有颗粒感
    for (int gy = 0; gy < rows; ++gy) {
        for (int gx = 0; gx < kRows[gy]; ++gx) {
            const unsigned int h = Hash(gx + 1, gy + 3, seed);
            if (h % 4u != 0u) {
                continue;
            }
            const int px = cx - (kRows[gy] / 2) * u + gx * u;
            const int py = canopyTop + gy * u;
            FillSolidRect(dc, px, py, px + u, py + u, ((h >> 4) & 1u) ? leafHi : leafDark);
        }
    }
}

/** MC 风格石块：顶面 + 正面 + 侧面三块纯色，再撒几个像素噪点。 */
inline void Rock(HDC dc, int cx, int baseY, int unit, unsigned int seed) {
    const int u = std::max(1, unit);
    Shadow(dc, cx, baseY, 4 * u, u, RGB(60, 74, 60));

    // 顶面：中间一条更亮的横带，两侧各收一格，形成方块顶边
    FillSolidRect(dc, cx - 4 * u, baseY - 6 * u, cx + 4 * u, baseY - 5 * u, RGB(176, 176, 176));
    FillSolidRect(dc, cx - 5 * u, baseY - 5 * u, cx + 4 * u, baseY - 4 * u, RGB(154, 154, 154));
    // 正面
    FillSolidRect(dc, cx - 5 * u, baseY - 4 * u, cx + 2 * u, baseY, RGB(126, 126, 126));
    // 右侧面
    FillSolidRect(dc, cx + 2 * u, baseY - 4 * u, cx + 4 * u, baseY, RGB(94, 94, 94));
    // 左侧高光
    FillSolidRect(dc, cx - 5 * u, baseY - 4 * u, cx - 4 * u, baseY - u, RGB(160, 160, 160));

    // 噪点
    for (int i = 0; i < 6; ++i) {
        const int px = cx - 4 * u + static_cast<int>(Rand01(i * 3 + 1, i * 5 + 2, seed) * 7.999f) * u;
        const int py = baseY - 4 * u + static_cast<int>(Rand01(i * 7 + 3, i * 2 + 5, seed ^ 0x99u) * 3.999f) * u;
        FillSolidRect(dc, px, py, px + u, py + u, (i % 3 == 0) ? RGB(172, 172, 172) : RGB(92, 92, 92));
    }
    // 顶上偶尔一块苔藓
    if ((Hash(1, 1, seed) & 3u) == 0u) {
        FillSolidRect(dc, cx - 2 * u, baseY - 6 * u, cx, baseY - 5 * u, RGB(84, 128, 60));
    }
}

/** MC 风格小花：一格宽花茎 + 3×3 像素花冠。 */
inline void Flower(HDC dc, int cx, int baseY, int unit, unsigned int seed) {
    const int u = std::max(1, unit);
    const COLORREF petal = (seed % 3u == 0u) ? RGB(250, 214, 86)
                         : (seed % 3u == 1u) ? RGB(236, 108, 132)
                                             : RGB(186, 132, 232);

    FillSolidRect(dc, cx, baseY - 4 * u, cx + u, baseY, RGB(58, 118, 52));
    FillSolidRect(dc, cx + u, baseY - 3 * u, cx + 2 * u, baseY - 2 * u, RGB(78, 146, 62));

    const int top = baseY - 7 * u;
    FillSolidRect(dc, cx - u, top, cx + 2 * u, top + 3 * u, petal);
    FillSolidRect(dc, cx, top + u, cx + u, top + 2 * u, RGB(255, 244, 168));
}

// =====================================================================
// 背景：天空 / 太阳 / 云 / 远山 / 岛下阴影
//
// 规则与材质完全一致：只用整像素方块，颜色取自固定色表，
// 需要过渡时用棋盘抖动（两档颜色交错）而不是渐变或抗锯齿。
// 所以背景在窗口里放大后同样是“一块块的”，不会出现半透明的糊边。
// =====================================================================

/** 背景统一方块尺寸：约为窗口宽 / 180，取 4~12 之间的偶数。 */
inline int BgUnit(int width) {
    const int u = (width / 180 / 2) * 2;
    return std::clamp(u, 4, 12);
}

/**
 * 棋盘抖动：每隔 2*step 补一块 next 色的方块。
 * 调用方先用前一档颜色铺底，再调用本函数，就得到两档颜色的交错过渡。
 */
inline void DitherSeam(HDC dc, int width, int y, int height, COLORREF next, int step) {
    const int s = std::max(2, step);
    if (width <= 0 || height <= 0) {
        return;
    }
    HGDIOBJ oldBrush = SelectObject(dc, GetStockObject(DC_BRUSH));
    HGDIOBJ oldPen = SelectObject(dc, GetStockObject(NULL_PEN));
    SetDCBrushColor(dc, next);
    for (int x = s; x < width; x += s * 2) {
        RECT rc{ x, y, std::min(width, x + s), y + height };
        FillRect(dc, &rc, static_cast<HBRUSH>(GetStockObject(DC_BRUSH)));
    }
    SelectObject(dc, oldPen);
    SelectObject(dc, oldBrush);
}

/**
 * 十档定量天空：每档一个纯色，档与档之间用一行棋盘抖动接缝。
 * 既保住了梯度，又不会糊成连续渐变——近看全是方块。
 */
inline void Sky(HDC dc, int width, int height, int horizonY) {
    static const COLORREF kSky[10] = {
        RGB(22, 36, 82),   RGB(30, 52, 104),  RGB(40, 70, 126),   RGB(52, 90, 148),
        RGB(66, 110, 168), RGB(84, 132, 186), RGB(104, 156, 202), RGB(128, 180, 218),
        RGB(154, 202, 232), RGB(180, 220, 244),
    };
    const int u = BgUnit(width);
    const int levels = 10;
    const int band = std::max(2 * u, ((horizonY + levels - 1) / levels + u - 1) / u * u);

    int y = 0;
    for (int i = 0; i < levels && y < horizonY; ++i) {
        const int y1 = std::min(horizonY, y + band);
        FillSolidRect(dc, 0, y, width, y1, kSky[i]);
        if (i + 1 < levels && y1 - y >= u) {
            // 接缝处抖动一行，颜色往下档靠一格。
            DitherSeam(dc, width, y1 - u, u, kSky[i + 1], u * 2);
        }
        y = y1;
    }
    if (y < height) {
        FillSolidRect(dc, 0, y, width, height, kSky[levels - 1]);
    }
}

/**
 * 方形太阳：一块纯色方块 + 一格亮黄描边，硬边、无渐变。
 * （MC 的太阳本来就是一个方块，之前那种多层光晕在像素风里反而像相框。）
 */
inline void Sun(HDC dc, int cx, int cy, int unit) {
    const int u = std::max(2, unit);
    FillSolidRect(dc, cx - 5 * u, cy - 5 * u, cx + 5 * u, cy + 5 * u, RGB(248, 240, 178));
    FillSolidRect(dc, cx - 4 * u, cy - 4 * u, cx + 4 * u, cy + 4 * u, RGB(255, 252, 214));
}

/**
 * MC 风格的方块云：三层压扁的方块团 + 底部一档淡蓝阴影。
 * variant 决定外形（长条 / 短团 / 双峰），所有尺寸都按 unit 对齐。
 */
inline void Cloud(HDC dc, int cx, int cy, int unit, int variant) {
    const int u = std::max(2, unit);
    const COLORREF top = RGB(255, 255, 255);
    const COLORREF body = RGB(247, 251, 255);
    const COLORREF bottom = RGB(212, 228, 244);

    // { dx, dy, 宽度 }，单位是 unit；dy 大于先画上层的方块。
    static const int kShape[3][5][3] = {
        { { -2, 0, 5 },  { -5, 1, 10 }, { -6, 2, 12 }, { 0, 0, 0 },   { 0, 0, 0 } },
        { { -1, 0, 4 },  { -4, 1, 9 },  { -5, 2, 10 }, { 0, 0, 0 },   { 0, 0, 0 } },
        { { -5, 0, 4 },  { 1, 0, 4 },   { -6, 1, 12 }, { -4, 2, 8 },  { 0, 0, 0 } },
    };
    const int v = ((variant % 3) + 3) % 3;

    for (int i = 0; i < 5; ++i) {
        const int w = kShape[v][i][2];
        if (w <= 0) {
            continue;
        }
        const int x0 = cx + kShape[v][i][0] * u;
        const int x1 = x0 + w * u;
        const int y0 = cy + kShape[v][i][1] * u;
        FillSolidRect(dc, x0, y0, x1, y0 + u, kShape[v][i][1] == 0 ? top : body);
        // 最下面一层压一条淡蓝底边，云才有厚度。
        if (kShape[v][i][1] == 2) {
            FillSolidRect(dc, x0, y0 + u - std::max(1, u / 2), x1, y0 + u, bottom);
        }
    }
}

/**
 * 台阶状远山：按方块列求山脊高度（量化到 unit），逐列自底向上填充。
 * 相邻列高度差正好是一格，边缘自然变成一级级台阶，而不是抗锯齿的斜线；
 * 山体再按 40% / 75% 切开三档色阶，远看有层理，近看全是方块。
 */
inline void MountainRange(HDC dc, int width, int height, int baseY, int unit, int amplitude,
                          unsigned int seed, COLORREF body, COLORREF light,
                          COLORREF shade, COLORREF dark) {
    const int u = std::max(2, unit);
    const float amp = static_cast<float>(std::max(u, amplitude));
    const float phase1 = Rand01(1, 1, seed);
    const float phase2 = Rand01(2, 3, seed);

    for (int x = 0; x < width; x += u) {
        const float t = static_cast<float>(x) / std::max(1, width);
        const auto tri = [](float v) {
            v -= std::floor(v);
            return 1.0f - std::fabs(2.0f * v - 1.0f);
        };
        // 三条不同频率的三角波叠在一起，山脊才有主峰 + 小峰，不像一条正弦。
        const float ridge = 0.45f * tri(t * 3.1f + phase1)
                          + 0.35f * tri(t * 6.7f + phase2)
                          + 0.20f * tri(t * 11.3f + phase1 * 0.5f);
        int blocks = static_cast<int>(std::lround((0.30f + ridge * 0.70f) * amp / u));
        blocks = std::max(1, blocks);

        const int top = std::min(height, baseY - blocks * u);
        const int h1 = std::min(height, top + std::max(u, (height - top) * 40 / 100));
        const int h2 = std::min(height, top + std::max(2 * u, (height - top) * 75 / 100));
        FillSolidRect(dc, x, top, x + u, h1, body);
        FillSolidRect(dc, x, h1, x + u, h2, shade);
        FillSolidRect(dc, x, h2, x + u, height, dark);
        // 两档色阶交界处按列奇偶交错一格，交界线就不会是笔直的一条硬边。
        if (((x / u) & 1) == 0) {
            FillSolidRect(dc, x, h1 - u, x + u, h1, shade);
            FillSolidRect(dc, x, h2 - u, x + u, h2, dark);
        }
        // 山脊顶端压一档高光，再随机点几块暗色颗粒当岩石。
        FillSolidRect(dc, x, top, x + u, top + u, light);
        if ((Hash(x / u, 7, seed) & 3u) == 0u) {
            FillSolidRect(dc, x, top + 2 * u, x + u, top + 3 * u, dark);
        }
        // 山体内部再撒两块随机高度的颗粒，大面积色块才不会显得死板。
        const int rows = std::max(1, (height - top) / u);
        for (int k = 0; k < 2; ++k) {
            const int grain = 3 + static_cast<int>(
                Hash(x / u, 11 + k * 5, seed) % static_cast<unsigned int>(rows));
            const int grainY = top + grain * u;
            if (grainY + u < height) {
                FillSolidRect(dc, x, grainY, x + u, grainY + u,
                              k == 0 ? dark : shade);
            }
        }
    }
}

/**
 * 岛下的像素阴影：把菱形按方块量化成一层层横条，宽度随高度逐级收窄。
 * 外圈两格深色描边 + 中间压暗，得到“台阶描边”而不是斜线多边形。
 */
inline void StairDiamondShadow(HDC dc, int cx, int cy, int halfW, int halfH, int unit,
                               COLORREF outer, COLORREF inner) {
    const int u = std::max(2, unit);
    if (halfW <= 0 || halfH <= 0) {
        return;
    }
    for (int y = cy - halfH; y < cy + halfH; y += u) {
        const int y1 = std::min(cy + halfH, y + u);
        const int midY = y + (y1 - y) / 2 - cy;
        const int dy = midY < 0 ? -midY : midY;
        const double k = 1.0 - static_cast<double>(dy) / static_cast<double>(halfH);
        const int w = static_cast<int>(std::lround(halfW * k / u)) * u;
        if (w <= 0 || y1 <= y) {
            continue;
        }
        FillSolidRect(dc, cx - w, y, cx + w, y1, outer);
        const int wInner = w - 2 * u;
        if (wInner > 0) {
            FillSolidRect(dc, cx - wInner, y, cx + wInner, y1, inner);
        }
    }
}

} // namespace pixel
} // namespace lab1
