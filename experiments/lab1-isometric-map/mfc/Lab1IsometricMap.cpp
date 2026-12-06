#include "pch.h"
#include "framework.h"
#include "Lab1IsometricMap.h"

#include "MainFrm.h"
#include "Lab1Doc.h"
#include "Lab1View.h"

#ifdef _DEBUG
#define new DEBUG_NEW
#endif

BEGIN_MESSAGE_MAP(CLab1App, CWinApp)
    ON_COMMAND(ID_APP_ABOUT, &CLab1App::OnAppAbout)
END_MESSAGE_MAP()

CLab1App::CLab1App() = default;

BOOL CLab1App::InitInstance() {
    CWinApp::InitInstance();

    SetRegistryKey(L"Lab1IsometricMapDemo");

    auto* docTemplate = new CSingleDocTemplate(
        IDR_MAINFRAME,
        RUNTIME_CLASS(CLab1Doc),
        RUNTIME_CLASS(CMainFrame),
        RUNTIME_CLASS(CLab1View));
    if (!docTemplate) {
        return FALSE;
    }
    AddDocTemplate(docTemplate);

    CCommandLineInfo cmdInfo;
    ParseCommandLine(cmdInfo);
    if (!ProcessShellCommand(cmdInfo)) {
        return FALSE;
    }

    m_pMainWnd->ShowWindow(SW_SHOW);
    m_pMainWnd->UpdateWindow();
    return TRUE;
}

void CLab1App::OnAppAbout() {
    AfxMessageBox(
        L"实验一  基于 GDI 的二维游戏地图场景绘制\n\n"
        L"技术栈：C++ / MFC 单文档 / GDI\n"
        L"全部地形、地砖、树石花草均由代码程序化生成，\n"
        L"不读取任何外部图片或地图文件。\n\n"
        L"操作：R 重新生成地图，空格暂停/继续，Esc 退出。",
        MB_ICONINFORMATION | MB_OK);
}

CLab1App theApp;
