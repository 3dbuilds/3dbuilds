# 3dbuilds World template

[中文](README.zh-CN.md)

Make your own small 3D world that people can walk through in a browser. You describe it; an AI coding assistant builds it with you, step by step.

For people with an idea for a place who have never made a 3D game, and for developers who want a working start.

> **Early version.** Not tested on Windows yet.

<!-- MCP: how to install the 3dbuilds MCP goes here, on the day it is public. -->

## Start

Open your AI coding app (Claude Code, Codex or another one that can change files) in an empty folder and say:

> Read https://github.com/3dbuilds/3dbuilds/blob/main/templates/world/START.md and help me make a 3D game about a place.

Your assistant fetches only this folder, shows you the sample, and asks which place you would like people to walk through. Answer in your own language.

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22.12 or newer. [Blender](https://www.blender.org) is needed later, for the models. All three are free.

## How it goes

| Step | You decide |
|---|---|
| Idea, facts, route | which place, what one sees on the way |
| The look | light and colours, from photos |
| Grey model | does the walk feel right? You walk it yourself |
| One finished piece | is it good enough to build everything like this? |
| The rest, checks | you play it from start to end |
| Online | only after your clear yes |

A first game should be small: one main sight and a walk of three to five minutes.

**What it costs.** The template is free, and every step has a free way to do it. Your AI assistant may need a subscription of its own. Before anything else that costs money, the assistant has to tell you the price and wait for your yes.

## What is in it

| Folder | Contents |
|---|---|
| `START.md` | the guide your assistant follows |
| `engine/` | walking, camera, light and sky, sound, people, map, and riding, driving or rowing. Built on [three.js](https://threejs.org) |
| `process/` | how a game is made, a [standard for good pictures](process/picture-standard.md), filled-in sample pages |
| `tools/` | scripts for rocks, people, skies and textures |
| `template/` | start a game, check it, upgrade the template |
| `examples/lookout/` | a small invented hill to walk up |
| `examples/drive/` | a road over invented hills and a car: `node template/dev.mjs --sample drive` |
| `examples/cycle/` | a track through trees and a bicycle: `node template/dev.mjs --sample cycle` |
| `examples/downhill/` | four kilometres of mountain road, whose land arrives while one rides: `node template/dev.mjs --sample downhill` |
| `game/` | yours. It is made when you start; upgrades never touch it |

It does not include accounts, payments, several players at once, or a website around the game. The finished game is a folder of plain files that any web host can serve.

## Made this way

[Traveler3D](https://traveler3d.com) is a free browser game that runs on the same engine: you walk, ride, row or drive through famous places. Its name, places, characters, pictures and music are not part of this template and are not covered by this repository's license.

## Recommended services

They are optional and all listed in [providers.json](providers.json). [FilmLune](https://filmlune.com) (pictures, video) is made by the maintainer of this template. No other link here earns the maintainer a commission.

## Licence

The code is under the [MIT licence](LICENSE): use it, change it, sell what you make. Pictures, sounds and models are listed with their own licences in [SOURCES.md](SOURCES.md). The names and logos of 3dbuilds and Traveler3D are not included.

The credits of your game carry one line, "Made with the 3dbuilds World template". You may remove it.
