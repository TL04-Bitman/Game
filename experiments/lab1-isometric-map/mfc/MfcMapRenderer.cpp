#include "pch.h"

#include "MfcMapRenderer.h"

CMfcMapRenderer::CMfcMapRenderer() = default;

CMfcMapRenderer::~CMfcMapRenderer() = default;

void CMfcMapRenderer::Render(CDC* pDC, const CRect& client, const lab1::MapData& map,
                             double time, bool paused) {
    if (!pDC || !pDC->GetSafeHdc()) {
        return;
    }

    const int width = client.Width();
    const int height = client.Height();
    if (width <= 0 || height <= 0) {
        return;
    }

    lab1::RenderOptions options;
    options.showHud = true;
    options.paused = paused;

    // 画面与 Win32 预览版出自同一个 lab1::MapRenderer，
    // 内存 DC 双缓冲也由它在内部完成，这里不再额外创建 CBitmap。
    m_scene.render(pDC->GetSafeHdc(), width, height, map, time, options);
}
