#include "pch.h"
#include "framework.h"
#include "Lab1Doc.h"

#ifdef _DEBUG
#define new DEBUG_NEW
#endif

IMPLEMENT_DYNCREATE(CLab1Doc, CDocument)

BEGIN_MESSAGE_MAP(CLab1Doc, CDocument)
END_MESSAGE_MAP()

CLab1Doc::CLab1Doc() = default;

BOOL CLab1Doc::OnNewDocument() {
    if (!CDocument::OnNewDocument()) {
        return FALSE;
    }
    SetTitle(L"实验一  等距菱形地图");
    return TRUE;
}

void CLab1Doc::Serialize(CArchive& ar) {
    // 地图完全由随机种子生成，不需要序列化任何外部数据。
    if (ar.IsStoring()) {
        ar << static_cast<DWORD>(0);
    } else {
        DWORD unused = 0;
        ar >> unused;
    }
}
