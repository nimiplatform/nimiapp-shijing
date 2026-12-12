# 时镜 · ShiJing

填写出生资料，查看四柱、节气和大运。可以只看排盘，也可以选一个关心的问题，结合已记录的事件生成解读。[中文使用指南](NIMI_APP.zh-CN.md) · [English guide](NIMI_APP.md)

## 六种查看方式

日镜、月镜和年镜按不同时段组织记录。命镜结合本命盘与经历，合镜用于回看两人的相处，问镜可以引用已有的解读继续提问。每份已保存的解读保留生成时使用的资料和引用。

## 计算与解读

排盘由 `src/product/astrology/` 中的 TypeScript 代码完成。请求解读时，在 Nimi Center 的「AI 模型」中选择文字模型。云端或外部服务会收到当次需要的盘面信息和问题。生成失败时，应用保留现有记录，并说明需要检查的输入、模型或连接。

## 开发与验证

按 `package.json` 中声明的版本安装 Node 和 pnpm，运行 `pnpm install --frozen-lockfile`。登录 Nimi Home 并打开开发者模式，用 `pnpm dev` 启动受管应用。浏览器入口用 `pnpm run dev:web`。

用 `pnpm run typecheck`、`pnpm test`、`pnpm run test:browser` 和 `pnpm run lint` 检查排盘、引用、交互和语言切换。分别运行 `pnpm run build`、`pnpm run build:web:release` 和 `pnpm run build:mobile` 构建资源。生产检查用 `pnpm exec nimi-app check --production`。

时镜供文化探索和日常反思使用。涉及医疗、法律或投资的问题，请咨询相应的专业人士。

历史版本链接  [v0.1.10](https://github.com/nimiplatform/nimiapp-shijing/releases/tag/v0.1.10) · [#84](https://github.com/nimiplatform/nimi-app-registry/pull/84)
