#pragma once

#include "../shared/MapData.h"
#include "../shared/MapRenderer.h"

class CDC;
class CRect;

// 实验一的 MFC 版本：视图用 MFC 的 CDC 走 OnDraw → Render，
// 画面内容全部委托给 shared/MapRenderer.cpp 里那一套像素画渲染器，
// 与 Win32 预览版共用同一份代码，两个版本的画面逐像素一致。
// 双缓冲、字体、HUD 都在共享渲染器内部完成，这里只做 CDC → HDC 的转接。
class CMfcMapRenderer {
public:
    CMfcMapRenderer();
    ~CMfcMapRenderer();

    CMfcMapRenderer(const CMfcMapRenderer&) = delete;
    CMfcMapRenderer& operator=(const CMfcMapRenderer&) = delete;

    void Render(CDC* pDC, const CRect& client, const lab1::MapData& map,
                double time, bool paused);

private:
    lab1::MapRenderer m_scene;
};
