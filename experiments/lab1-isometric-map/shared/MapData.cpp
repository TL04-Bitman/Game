#include "MapData.h"

#include <algorithm>
#include <cmath>
#include <random>

namespace lab1 {

const TerrainStyle kTerrainStyles[TERRAIN_COUNT] = {
    // 颜色取自 Minecraft 原版材质的平均色：草方块 / 水 / 土径 / 沙 / 圆石。
    { RGB(129, 175, 70), RGB(62, 84, 34), RGB(85, 116, 46), L"草地" },
    { RGB(63, 118, 228), RGB(38, 68, 136), RGB(48, 90, 180), L"水面" },
    { RGB(148, 122, 85), RGB(89, 73, 51), RGB(124, 102, 71), L"道路" },
    { RGB(225, 211, 161), RGB(135, 127, 97), RGB(189, 177, 135), L"沙地" },
    { RGB(135, 135, 135), RGB(81, 81, 81), RGB(113, 113, 113), L"石地" },
};

unsigned int MapData::hash2(int x, int y, unsigned int s) {
    unsigned int h = static_cast<unsigned int>(x) * 374761393u
                   + static_cast<unsigned int>(y) * 668265263u
                   + s * 2246822519u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return h ^ (h >> 16);
}

float MapData::hash01(int x, int y, unsigned int s) {
    return (hash2(x, y, s) & 0x00FFFFFFu) / 16777215.0f;
}

static float smoothstep01(float t) {
    return t * t * (3.0f - 2.0f * t);
}

float MapData::valueNoise(float x, float y, unsigned int s) {
    const int xi = static_cast<int>(std::floor(x));
    const int yi = static_cast<int>(std::floor(y));
    const float xf = x - static_cast<float>(xi);
    const float yf = y - static_cast<float>(yi);
    const float u = smoothstep01(xf);
    const float v = smoothstep01(yf);

    const float a = hash01(xi, yi, s);
    const float b = hash01(xi + 1, yi, s);
    const float c = hash01(xi, yi + 1, s);
    const float d = hash01(xi + 1, yi + 1, s);

    return (a * (1.0f - u) + b * u) * (1.0f - v)
         + (c * (1.0f - u) + d * u) * v;
}

float MapData::fbm(float x, float y, unsigned int s, int octaves) {
    float sum = 0.0f;
    float amp = 0.55f;
    float freq = 1.0f;
    float norm = 0.0f;
    for (int i = 0; i < octaves; ++i) {
        sum += valueNoise(x * freq, y * freq, s + static_cast<unsigned int>(i) * 101u) * amp;
        norm += amp;
        freq *= 2.0f;
        amp *= 0.5f;
    }
    return norm > 0.0f ? sum / norm : 0.0f;
}

void MapData::generate(unsigned int newSeed) {
    seed = newSeed ? newSeed : 1u;
    std::mt19937 rng(seed);
    std::uniform_real_distribution<float> dist(0.0f, 1.0f);

    // 1) 用分形噪声决定基础地形和高度。
    for (int y = 0; y < ROWS; ++y) {
        for (int x = 0; x < COLS; ++x) {
            const float n = fbm(x * 0.22f + 3.1f, y * 0.22f + 7.7f, seed, 4);
            const float detail = valueNoise(x * 1.7f, y * 1.7f, seed ^ 0x9e3779b9u);

            int type = TERRAIN_GRASS;
            int h = 0;
            if (n < 0.34f) {
                type = TERRAIN_WATER;
            } else if (n < 0.41f) {
                type = TERRAIN_SAND;
            } else if (n > 0.72f) {
                type = TERRAIN_STONE;
                h = 2;
            } else {
                type = TERRAIN_GRASS;
                h = (n > 0.56f) ? 1 : 0;
            }

            // 草地上偶尔出现一块裸露的岩石。
            if (type == TERRAIN_GRASS && detail > 0.79f) {
                type = TERRAIN_STONE;
                h = 1;
            }

            tiles[y][x] = type;
            heights[y][x] = h;
        }
    }


    // 2) 手工雕刻一个湖泊，让地图有一个明确的视觉焦点。
    const int lakeX = 3 + static_cast<int>(hash2(1, 2, seed) % 5u);
    const int lakeY = 11 + static_cast<int>(hash2(3, 4, seed) % 5u);
    for (int dy = -3; dy <= 3; ++dy) {
        for (int dx = -4; dx <= 4; ++dx) {
            const int x = lakeX + dx;
            const int y = lakeY + dy;
            if (x < 0 || x >= COLS || y < 0 || y >= ROWS) {
                continue;
            }
            const float d = (dx * dx) / 16.0f + (dy * dy) / 9.0f;
            if (d <= 1.0f) {
                tiles[y][x] = TERRAIN_WATER;
                heights[y][x] = 0;
            } else if (d <= 1.55f && tiles[y][x] != TERRAIN_WATER) {
                tiles[y][x] = TERRAIN_SAND;
                heights[y][x] = 0;
            }
        }
    }

    // 3) 右上方抬高一块石质高原，制造高度层次。
    const int plateauX = 13;
    const int plateauY = 4;
    for (int dy = -3; dy <= 3; ++dy) {
        for (int dx = -3; dx <= 3; ++dx) {
            const int x = plateauX + dx;
            const int y = plateauY + dy;
            if (x < 0 || x >= COLS || y < 0 || y >= ROWS) {
                continue;
            }
            const float d = (dx * dx + dy * dy) / 8.0f;
            if (d <= 1.0f) {
                tiles[y][x] = TERRAIN_STONE;
                heights[y][x] = 2;
            }
        }
    }

    // 4) 用正弦曲线铺一条贯穿地图的道路（宽 3 格），遇到水就垫高成堤道。
    for (int y = 0; y < ROWS; ++y) {
        const int centerX = 8
            + static_cast<int>(std::lround(2.6 * std::sin(y * 0.62 + static_cast<double>(seed % 7u))))
            + y / 7;
        for (int dx = -1; dx <= 1; ++dx) {
            const int x = centerX + dx;
            if (x < 0 || x >= COLS) {
                continue;
            }
            tiles[y][x] = TERRAIN_ROAD;
            heights[y][x] = std::max(0, heights[y][x] - 1);
        }
    }

    // 5) 轻微平滑高度，避免出现过高的垂直落差。
    for (int pass = 0; pass < 2; ++pass) {
        int nextHeights[ROWS][COLS]{};
        for (int y = 0; y < ROWS; ++y) {
            for (int x = 0; x < COLS; ++x) {
                if (tiles[y][x] == TERRAIN_WATER) {
                    nextHeights[y][x] = 0;
                    continue;
                }
                int sum = heights[y][x];
                int count = 1;
                const int nx[4] = { x - 1, x + 1, x, x };
                const int ny[4] = { y, y, y - 1, y + 1 };
                for (int i = 0; i < 4; ++i) {
                    if (nx[i] >= 0 && nx[i] < COLS && ny[i] >= 0 && ny[i] < ROWS) {
                        sum += heights[ny[i]][nx[i]];
                        ++count;
                    }
                }
                nextHeights[y][x] = std::clamp(
                    static_cast<int>(std::lround(static_cast<double>(sum) / count)), 0, 2);
            }
        }
        std::copy(&nextHeights[0][0], &nextHeights[0][0] + ROWS * COLS, &heights[0][0]);
    }

    // 6) 根据森林噪声和随机数放置树、岩石、花。
    for (int y = 0; y < ROWS; ++y) {
        for (int x = 0; x < COLS; ++x) {
            decor[y][x] = DECOR_NONE;
            if (tiles[y][x] == TERRAIN_WATER || tiles[y][x] == TERRAIN_ROAD) {
                continue;
            }
            const float forest = fbm(x * 0.55f + 11.0f, y * 0.55f + 5.0f, seed ^ 0x51u, 3);
            const float r = dist(rng);
            if (tiles[y][x] == TERRAIN_GRASS) {
                const float treeChance = 0.14f + (forest > 0.58f ? 0.22f : 0.0f);
                if (r < treeChance) {
                    decor[y][x] = DECOR_TREE;
                } else if (r < treeChance + 0.07f) {
                    decor[y][x] = DECOR_FLOWER;
                }
            } else if (tiles[y][x] == TERRAIN_STONE || tiles[y][x] == TERRAIN_SAND) {
                if (r < 0.11f) {
                    decor[y][x] = DECOR_ROCK;
                }
            }
        }
    }
}

int MapData::tileAt(int x, int y) const {
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) {
        return TERRAIN_WATER;
    }
    return tiles[y][x];
}

int MapData::heightAt(int x, int y) const {
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) {
        return 0;
    }
    return heights[y][x];
}

int MapData::decorAt(int x, int y) const {
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) {
        return DECOR_NONE;
    }
    return decor[y][x];
}

} // namespace lab1
