# 第三方代码与许可证

本项目（`alemonjs-wegame`）自身代码以 [MIT](./LICENSE) 授权。下面列出被复制进
`runtime/vendor/` 的上游代码，以及各自的授权与改动说明。分发时这些文件与其
`LICENSE` 必须一并保留。

## 王者荣耀：GloryOfKings-Plugin

- 仓库：<https://gitee.com/Tloml-Starry/GloryOfKings-Plugin>
- 许可证：MIT（Copyright (c) 2026 小丞），原文见 `runtime/vendor/kog/LICENSE`
- 引入文件：

  | 本项目路径 | 上游来源 | 改动 |
  | --- | --- | --- |
  | `runtime/vendor/kog/wechatLogin.js` | 扫码登录模块 | 仅改写 import：`node-fetch` → `lib/fetch.mjs`，`#components` → `lib/shim.mjs`，`./authStore.js` → `lib/authstore.mjs`；补 `logger` 导入 |
  | `runtime/vendor/kog/api.js` | 营地数据接口（RSA 分块加密 + XXTEA 解密） | 调整 import，按机器人消息发送者选择登录态并记录鉴权结果，移除全局账号通知 |
  | `runtime/vendor/kog/xxtea.js` | XXTEA 解密 | 无改动 |

  游戏接口与数据格式沿用上游实现。

## 和平精英：PUBG-Helper-Plugin

- 仓库：<https://github.com/TciFurh/PUBG-Helper-Plugin>
- 许可证：木兰宽松许可证第 2 版（MulanPSL-2.0），原文见 `runtime/vendor/pubg/LICENSE`
- 引入文件：

  | 本项目路径 | 上游来源 | 改动 |
  | --- | --- | --- |
  | `runtime/vendor/pubg/wxQrLogin.js` | 微信扫码登录 | 仅改写 import 指向本项目的 shim 与 fetch 兼容层 |

## 无畏契约：Valorant-Plugin

- 仓库：<https://github.com/Looking08/Valorant-Plugin>
- 许可证：MIT（Copyright (c) 2026 Looking08）
- 引入方式：**未复制代码**。`runtime/games/val.mjs` 中的掌瓦扫码链路
  （`get_sdk_ticket` → `qrconnect` → `login_by_wechat`）是按上游公开的实现思路
  重写的独立实现，只沿用了同样的接口路径与 `appid`。

## 数据来源

- 王者荣耀英雄与战力：`kohcamp.qq.com` / `ssl.kohsocialapp.qq.com`
- 和平精英：`formal.api.gp.qq.com`
- 无畏契约英雄与地图：<https://valorant-api.com>（第三方公开数据集）

上述接口与数据版权归各自权利人所有，本项目只做客户端侧调用，不存储、不再分发。

## 腾讯游戏主题图

以下官方图片仅作游戏识别与展示，已裁切、缩放并转为 WebP，随构建离线使用。原图版权归各权利人所有，不属于本项目 MIT 授权范围。再分发前请核对相应使用条款。

| 文件（src/game/render/art） | 内容 | 来源 |
| --- | --- | --- |
| kog.webp | 李白 · 千年之狐 | [腾讯王者荣耀](https://pvp.qq.com/web201605/herodetail/131.shtml) · [原图](https://game.gtimg.cn/images/yxzj/img201606/skin/hero-info/131/131-bigskin-3.jpg) |
| pubg.webp | 和平精英首页背景 | [腾讯和平精英](https://gp.qq.com/main.shtml) · [原图](https://game.gtimg.cn/images/gp/web202411/bg1_1216.jpg) |
| val.webp | 捷风，VALORANT_Jett_Dark.jpg | [Riot Games 媒体库](https://playvalorant.com/en-us/media/) · [壁纸包](https://cmsassets.rgpub.io/sanity/files/dsfx7636/news/ad3dff1e7dc9526985bf76cf41f5bc7322fd3303.zip) |
| heroes/ | 王者荣耀英雄头像，按英雄 ID 存放，保留原始文件内容 | [腾讯王者荣耀英雄列表](https://pvp.qq.com/web201605/herolist.shtml) · [头像示例](https://game.gtimg.cn/images/yxzj/img201606/heroimg/131/131.jpg) |
