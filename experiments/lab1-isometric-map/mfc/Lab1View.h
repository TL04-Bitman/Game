#pragma once

#include "../shared/MapData.h"
#include "MfcMapRenderer.h"

class CLab1View : public CView {
protected:
    CLab1View();
    DECLARE_DYNCREATE(CLab1View)

public:
    virtual void OnDraw(CDC* pDC);
    virtual void OnInitialUpdate();

protected:
    afx_msg int OnCreate(LPCREATESTRUCT lpCreateStruct);
    afx_msg void OnDestroy();
    afx_msg void OnTimer(UINT_PTR nIDEvent);
    afx_msg void OnSize(UINT nType, int cx, int cy);
    afx_msg BOOL OnEraseBkgnd(CDC* pDC);
    afx_msg void OnKeyDown(UINT nChar, UINT nRepCnt, UINT nFlags);
    afx_msg void OnMapRegenerate();
    afx_msg void OnMapPause();
    afx_msg void OnUpdateMapPause(CCmdUI* pCmdUI);
    DECLARE_MESSAGE_MAP()

private:
    lab1::MapData m_map;
    CMfcMapRenderer m_renderer;
    double m_animTime = 0.0;
    ULONGLONG m_lastTick = 0;
    bool m_paused = false;
    unsigned int m_seed = 20251020u;
};
