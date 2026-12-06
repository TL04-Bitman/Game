#define _WIN32_WINNT 0x0601
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX

#include <windows.h>

#include "../shared/MapRenderer.h"

#include <algorithm>
#include <string>

namespace {

lab1::MapData gMap;
lab1::MapRenderer gRenderer;
double gAnimTime = 0.0;
ULONGLONG gLastTick = 0;
bool gPaused = false;
unsigned int gSeed = 20251020u;

const wchar_t* kWindowClass = L"Lab1IsometricMapWindow";
const wchar_t* kWindowTitle = L"实验一  等距菱形地图 · GDI 程序化绘制（Win32 预览）";

LRESULT CALLBACK WndProc(HWND hwnd, UINT message, WPARAM wParam, LPARAM lParam) {
    switch (message) {
    case WM_CREATE:
        gMap.generate(gSeed);
        gLastTick = GetTickCount64();
        SetTimer(hwnd, 1, 33, nullptr);
        return 0;

    case WM_TIMER: {
        const ULONGLONG now = GetTickCount64();
        const double dt = static_cast<double>(now - gLastTick) / 1000.0;
        gLastTick = now;
        if (!gPaused) {
            gAnimTime += std::min(dt, 0.10);
        }
        InvalidateRect(hwnd, nullptr, FALSE);
        return 0;
    }

    case WM_PAINT: {
        PAINTSTRUCT ps{};
        HDC hdc = BeginPaint(hwnd, &ps);
        RECT rc{};
        GetClientRect(hwnd, &rc);
        lab1::RenderOptions options;
        options.showHud = true;
        options.paused = gPaused;
        gRenderer.render(hdc, rc.right - rc.left, rc.bottom - rc.top, gMap, gAnimTime, options);
        EndPaint(hwnd, &ps);
        return 0;
    }

    case WM_ERASEBKGND:
        return 1; // 全部由双缓冲绘制，禁止系统擦除背景。

    case WM_KEYDOWN:
        if (wParam == 'R') {
            gSeed = gSeed * 1664525u + 1013904223u;
            gMap.generate(gSeed);
            InvalidateRect(hwnd, nullptr, FALSE);
        } else if (wParam == VK_SPACE) {
            gPaused = !gPaused;
            InvalidateRect(hwnd, nullptr, FALSE);
        } else if (wParam == VK_ESCAPE) {
            DestroyWindow(hwnd);
        }
        return 0;

    case WM_SIZE:
        InvalidateRect(hwnd, nullptr, FALSE);
        return 0;

    case WM_GETMINMAXINFO: {
        auto* info = reinterpret_cast<MINMAXINFO*>(lParam);
        info->ptMinTrackSize.x = 720;
        info->ptMinTrackSize.y = 520;
        return 0;
    }

    case WM_DESTROY:
        KillTimer(hwnd, 1);
        PostQuitMessage(0);
        return 0;

    default:
        return DefWindowProcW(hwnd, message, wParam, lParam);
    }
}

} // namespace

int APIENTRY wWinMain(HINSTANCE instance, HINSTANCE, LPWSTR, int showCommand) {
    SetProcessDPIAware();

    WNDCLASSEXW wc{};
    wc.cbSize = sizeof(wc);
    wc.style = CS_HREDRAW | CS_VREDRAW | CS_OWNDC;
    wc.lpfnWndProc = WndProc;
    wc.hInstance = instance;
    wc.hIcon = LoadIconW(nullptr, IDI_APPLICATION);
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.hbrBackground = nullptr;
    wc.lpszClassName = kWindowClass;
    wc.hIconSm = wc.hIcon;

    if (!RegisterClassExW(&wc)) {
        MessageBoxW(nullptr, L"注册窗口类失败。", L"错误", MB_ICONERROR);
        return 1;
    }

    RECT rc{ 0, 0, 1200, 800 };
    AdjustWindowRect(&rc, WS_OVERLAPPEDWINDOW, FALSE);
    const int winW = rc.right - rc.left;
    const int winH = rc.bottom - rc.top;
    const int screenW = GetSystemMetrics(SM_CXSCREEN);
    const int screenH = GetSystemMetrics(SM_CYSCREEN);
    const int posX = std::max(0, (screenW - winW) / 2);
    const int posY = std::max(0, (screenH - winH) / 2);

    HWND hwnd = CreateWindowExW(
        0, kWindowClass, kWindowTitle, WS_OVERLAPPEDWINDOW,
        posX, posY, winW, winH,
        nullptr, nullptr, instance, nullptr);

    if (!hwnd) {
        MessageBoxW(nullptr, L"创建窗口失败。", L"错误", MB_ICONERROR);
        return 1;
    }

    ShowWindow(hwnd, showCommand);
    UpdateWindow(hwnd);

    MSG msg{};
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    return static_cast<int>(msg.wParam);
}
