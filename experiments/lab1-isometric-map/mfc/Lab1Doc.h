#pragma once

class CLab1Doc : public CDocument {
protected:
    CLab1Doc();
    DECLARE_DYNCREATE(CLab1Doc)

public:
    virtual BOOL OnNewDocument();
    virtual void Serialize(CArchive& ar);

protected:
    DECLARE_MESSAGE_MAP()
};
