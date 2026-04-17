# ⚛️ Physics Playground — 粒子物理沙盒

一个基于 Canvas 的高性能粒子物理沙盒，支持重力、碰撞、流体模拟和多种交互场景。

![Physics Playground](https://img.shields.io/badge/纯前端-No%20Dependencies-6c5ce7?style=flat-square)

## ✨ 特性

- **自定义物理引擎** — Verlet 积分 + 空间哈希碰撞检测，无外部依赖
- **流体模拟** — 基于密度/压力的 SPH 简化模型
- **6 种预设场景** — 粒子雨、喷泉、流体、爆炸、轨道、文字碎裂
- **4 种交互模式** — 吸引、排斥、粒子生成、拖拽
- **实时可调参数** — 重力方向/强度、摩擦力、弹性系数、粒子大小
- **触控支持** — 移动端可用
- **暗色主题 UI** — 毛玻璃控制面板

## 🚀 使用

直接打开 `index.html` 即可运行，无需构建工具或服务器。

```bash
# 或者用任意 HTTP 服务器
python3 -m http.server 8080
# 然后访问 http://localhost:8080
```

## ⌨️ 快捷键

| 键 | 功能 |
|---|---|
| `Space` | 暂停/继续 |
| `R` | 重置场景 |
| `P` | 显示/隐藏控制面板 |
| `1-6` | 快速切换场景 |
| `滚轮` | 调整鼠标影响半径 |

## 🎮 场景说明

| 场景 | 说明 |
|---|---|
| 🌧️ 粒子雨 | 粒子从顶部持续下落 |
| ⛲ 喷泉 | 从底部向上喷射 |
| 🫧 流体 | SPH 流体模拟，粒子间有压力和粘性 |
| 💥 爆炸 | 连锁爆炸效果 |
| 🪐 轨道 | 粒子围绕中心天体运行 |
| 📝 文字碎裂 | "PHYSICS PLAYGROUND" 文字爆炸散开 |

## 🛠️ 技术实现

- **渲染**: Canvas 2D API，带运动模糊拖尾
- **物理**: 自定义 Verlet 积分引擎
- **碰撞**: 空间哈希（Spatial Hashing）O(n) 近似检测
- **流体**: 简化 SPH（Smoothed Particle Hydrodynamics）压力模型
- **架构**: 零依赖，纯原生 JavaScript

## 📄 License

MIT
