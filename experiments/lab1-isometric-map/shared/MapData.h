#pragma once

#ifndef NOMINMAX
#define NOMINMAX
#endif

#include <windows.h>
#include <cstdint>

namespace lab1 {

// 地形类型：数组中的每个整数对应一种地砖，运行时通过调色板取色。
enum TerrainType {
    TERRAIN_GRASS = 0,
    TERRAIN_WATER,
    TERRAIN_ROAD,
    TERRAIN_SAND,
    TERRAIN_STONE,
    TERRAIN_COUNT
};

enum DecorType {
    DECOR_NONE = 0,
    DECOR_TREE,
    DECOR_ROCK,
    DECOR_FLOWER
};

// 颜色查找表（调色板）中的一项。
struct TerrainStyle {
    COLORREF top;    // 菱形顶面
    COLORREF left;   // 左侧立面
    COLORREF right;  // 右侧立面
    const wchar_t* name;
};

extern const TerrainStyle kTerrainStyles[TERRAIN_COUNT];

// 18x18 的等距地图数据。地图完全由代码生成，不读取任何外部图片。
class MapData {
public:
    static const int ROWS = 18;
    static const int COLS = 18;

    int tiles[ROWS][COLS]{};    // 地形类型
    int heights[ROWS][COLS]{};  // 高度（0/1/2），用于绘制立面
    int decor[ROWS][COLS]{};    // 装饰物类型

    unsigned int seed = 20251020u;

    // 用给定种子重新生成整张地图（噪声 + 规则约束）。
    void generate(unsigned int newSeed);

    int tileAt(int x, int y) const;
    int heightAt(int x, int y) const;
    int decorAt(int x, int y) const;

private:
    static unsigned int hash2(int x, int y, unsigned int s);
    static float hash01(int x, int y, unsigned int s);
    static float valueNoise(float x, float y, unsigned int s);
    static float fbm(float x, float y, unsigned int s, int octaves);
};

} // namespace lab1
