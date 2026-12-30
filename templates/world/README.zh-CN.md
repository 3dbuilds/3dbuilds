# 3dbuilds World 模板

[English](README.md)

做一个自己的小型 3D 世界，让别人在浏览器里走进去逛。你来描述，AI 编程助手一步一步带你做出来。

适合两种人：想好了一个地方、但没做过 3D 游戏的人；想要一个现成起点的开发者。

> **早期版本。** 还没在 Windows 上测试过。

<!-- MCP：3dbuilds MCP 的安装方法放在这里，公开那天再填。 -->

## 开始

在一个空文件夹里打开你的 AI 编程工具（Claude Code、Codex，或其他能改文件的工具），对它说：

> 读 https://github.com/3dbuilds/3dbuilds/blob/main/templates/world/START.md，带我做一个关于某个地方的 3D 游戏。

它只会取下这一个文件夹，先给你看示例，再问你想让大家走进哪个地方。用中文回答就行。

电脑上要有 [Git](https://git-scm.com) 和 [Node.js](https://nodejs.org) 22.12 或更新的版本。后面做模型时还要用 [Blender](https://www.blender.org)。三个都免费。

## 过程

| 步骤 | 你来决定 |
|---|---|
| 想法、资料、路线 | 选哪个地方，一路上看到什么 |
| 画面方向 | 对着照片定光线和颜色 |
| 灰模 | 走起来舒不舒服，你亲自走一遍 |
| 先做好一小段 | 这个水平够不够好，要不要照这样做完 |
| 做完其余部分，检查 | 你从头玩到尾 |
| 上线 | 你明确同意以后才做 |

第一个游戏做小一点：一处主景，走三到五分钟。

**花多少钱。** 模板免费，每一步都有免费的做法。你用的 AI 助手本身可能要订阅。除此以外，凡是要花钱的，助手都必须先报价，等你同意。

## 里面有什么

| 文件夹 | 内容 |
|---|---|
| `START.md` | 给 AI 助手看的引导 |
| `engine/` | 走路、镜头、光和天空、声音、人物、地图，还有骑车、开车、划船。基于 [three.js](https://threejs.org) |
| `process/` | 制作流程、[画面标准](process/picture-standard.md)、填好的样板（英文） |
| `tools/` | 做石头、人物、天空和贴图的脚本 |
| `template/` | 新建游戏、检查、升级模板 |
| `examples/lookout/` | 示例：一座虚构的小山，可以走上去 |
| `examples/drive/` | 示例：虚构山野里的一条公路，开车：`node template/dev.mjs --sample drive` |
| `examples/cycle/` | 示例：穿过树林的一条土路，骑车：`node template/dev.mjs --sample cycle` |
| `examples/downhill/` | 示例：四公里的下山公路，边骑边下载：`node template/dev.mjs --sample downhill` |
| `game/` | 你的游戏。开始时生成，升级模板不会动它 |

不包含账号、付款、多人同玩，也不带网站。做好的游戏是一个静态文件夹，普通的网站主机都能放。

## 用它做出来的

[Traveler3D](https://traveler3d.com) 是一款免费的网页游戏，可以步行、骑车、坐船或开车游览世界著名景点，用的是同一套引擎。它的名字、景点、人物、图片和音乐不在这个模板里，也不按本仓库的许可证授权。

## 推荐的服务

都是可选的，全部列在 [providers.json](providers.json)。[FilmLune](https://filmlune.com)（做图片和视频）是模板作者自己的产品。其他链接作者都不拿佣金。

## 许可

代码用 [MIT 许可](LICENSE)：可以用、可以改，做出来的东西可以卖。图片、声音和模型各有自己的许可，列在 [SOURCES.md](SOURCES.md)。不包含 3dbuilds 和 Traveler3D 的名字、标志的使用权。

你的游戏致谢里会有一行「Made with the 3dbuilds World template」，不想要可以去掉。
