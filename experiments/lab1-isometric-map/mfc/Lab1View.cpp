#include "pch.h"
#include "framework.h"
#include "Lab1View.h"

#include "Lab1Doc.h"
#include "MainFrm.h"
#include "resource.h"

#include <algorithm>

#ifdef _DEBUG
#define new DEBUG_NEW
#endif

IMPLEMENT_DYNCREATE(CLab1View, CView)

BEGIN_MESSAGE_MAP(CLab1View, CView)
    ON_WM_CREATE()
    ON_WM_DESTROY()
    ON_WM_TIMER()
    ON_WM_SIZE()
    ON_WM_ERASEBKGND()
    ON_WM_KEYDOWN()
    ON_COMMAND(ID_MAP_REGENERATE, &CLab1View::OnMapRegenerate)
    ON_COMMAND(ID_MAP_PAUSE, &CLab1View::OnMapPause)
    ON_UPDATE_COMMAND_UI(ID_MAP_PAUSE, &CLab1View::OnUpdateMapPause)
END_MESSAGE_MAP()

CLab1View::CLab1View() = default;

int CLab1View::OnCreate(LPCREATESTRUCT lpCreateStruct) {
    if (CView::OnCreate(lpCreateStruct) == -1) {
        return -1;
    }
    m_map.generate(m_seed);
    m_lastTick = GetTickCount64();
    SetTimer(1, 33, nullptr);
    return 0;
}

void CLab1View::OnDestroy() {
    KillTimer(1);
    CView::OnDestroy();
}

void CLab1View::OnInitialUpdate() {
    CView::OnInitialUpdate();
    SetFocus();
}

void CLab1View::OnDraw(CDC* pDC) {
    CRect client;
    GetClientRect(&client);
    m_renderer.Render(pDC, client, m_map, m_animTime, m_paused);
}

void CLab1View::OnTimer(UINT_PTR nIDEvent) {
    if (nIDEvent == 1) {
        const ULONGLONG now = GetTickCount64();
        const double dt = static_cast<double>(now - m_lastTick) / 1000.0;
        m_lastTick = now;
        if (!m_paused) {
            m_animTime += (std::min)(dt, 0.10);
        }
        Invalidate(FALSE);
    }
    CView::OnTimer(nIDEvent);
}

void CLab1View::OnSize(UINT nType, int cx, int cy) {
    CView::OnSize(nType, cx, cy);
    Invalidate(FALSE);
}

BOOL CLab1View::OnEraseBkgnd(CDC* /*pDC*/) {
    return TRUE;
}

void CLab1View::OnKeyDown(UINT nChar, UINT nRepCnt, UINT nFlags) {
    if (nChar == 'R') {
        OnMapRegenerate();
    } else if (nChar == VK_SPACE) {
        OnMapPause();
    } else if (nChar == VK_ESCAPE) {
        AfxGetMainWnd()->PostMessage(WM_CLOSE);
    }
    CView::OnKeyDown(nChar, nRepCnt, nFlags);
}

void CLab1View::OnMapRegenerate() {
    m_seed = m_seed * 1664525u + 1013904223u;
    if (m_seed == 0u) {
        m_seed = 1u;
    }
    m_map.generate(m_seed);
    Invalidate(FALSE);
}

void CLab1View::OnMapPause() {
    m_paused = !m_paused;
    Invalidate(FALSE);
}

void CLab1View::OnUpdateMapPause(CCmdUI* pCmdUI) {
    pCmdUI->SetCheck(m_paused ? 1 : 0);
}
