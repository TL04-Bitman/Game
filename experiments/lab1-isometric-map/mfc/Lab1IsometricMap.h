#pragma once

#ifndef __AFXWIN_H__
#error "请先在 pch.h 中包含 framework.h"
#endif

#include "resource.h"

class CLab1App : public CWinApp {
public:
    CLab1App();

    virtual BOOL InitInstance();

protected:
    afx_msg void OnAppAbout();
    DECLARE_MESSAGE_MAP()
};

extern CLab1App theApp;
