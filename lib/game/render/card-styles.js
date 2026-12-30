// src/game/render/card-styles.mjs
const cardStyles = `
.summary{padding:17px 23px;font-size:23px;font-weight:600}
.summary + .stats{margin-top:-12px}
.stats{display:grid;gap:2px;background:var(--rule);border-radius:var(--r);overflow:hidden}
.stat{background:var(--paper);text-align:center;padding:19px 9px;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;gap:4px;position:relative}
.stat .value{font-size:35px;line-height:1.22;letter-spacing:-.6px;font-weight:850;max-width:100%}
.stat .value.long{font-size:25px;letter-spacing:0}
.stat .label{font-weight:500;font-size:21px;color:var(--sub)}
.stat .desc{color:var(--sub);font-size:18px}
.kog .stats{padding:7px;border:1px solid #b29561;gap:1px;box-shadow:inset 0 0 0 4px var(--base)}
.kog .stat{background:linear-gradient(120deg,var(--paper),color-mix(in srgb,var(--tint) 37%,var(--paper)))}
.kog .stat .value{color:var(--accent)}
.pubg .stats{gap:10px;background:none}
.pubg .stat{text-align:left;align-items:start;padding:17px 20px;border-top:3px solid #71806e}
.pubg .stat:first-child{background:var(--key);--sub:#413618;--ink:#14211b;--good:#164737;color:var(--ink);border-color:white}
.pubg .stat:after{content:'';position:absolute;right:10px;top:10px;width:8px;height:8px;border:1px solid currentColor;opacity:.5}
.val .stats{border-left:6px solid var(--key);gap:1px;clip-path:polygon(0 0,100% 0,100% calc(100% - 22px),calc(100% - 22px) 100%,0 100%)}
.val .stat{background:linear-gradient(115deg,var(--paper),#223649)}
.val .stat .value:not(.long){font:bold 39px/1.15 Arial,"PingFang SC",sans-serif}
.win{color:var(--good)!important}.lose{color:var(--bad)!important}.gold{color:var(--gold)!important}.accent{color:var(--accent)!important}
.rows{padding:4px 18px;overflow:hidden}
.row-card{display:flex;align-items:center;gap:14px;min-height:74px;padding:15px 5px}
.row-card+.row-card{border-top:1px solid var(--rule)}
.idx{font:700 20px/1.25 ui-monospace,monospace;letter-spacing:-1px;color:var(--sub)}
.icon{flex:none;width:72px;height:72px;border-radius:calc(5px + var(--r)*.5);overflow:hidden;background:var(--tint)}
.icon img{width:100%;height:100%;object-fit:cover}
.kog .icon{border-radius:50%;border:2px solid #b78a46;outline:1px solid #d7bc80;outline-offset:2px}
.icon.contain{width:112px;height:66px;border-radius:7px}
.icon.contain img{object-fit:contain;padding:5px}
.icon.light{background:#f5f1e7}.icon.dark{background:#111c29}
.body{flex:1;min-width:0}
.main{display:flex;align-items:center;gap:10px;font-size:25px;line-height:1.35;font-weight:700}
.main-text{min-width:0}
.sub{font-size:20px;color:var(--sub);line-height:1.45;margin-top:4px}
.right{max-width:31%;text-align:right;flex:none;color:var(--sub);font-size:21px}
.right .k{font-size:29px;font-weight:800;color:var(--accent)}
.ico svg{display:block;width:36px;height:36px}
.pill{display:inline-block;max-width:45%;padding:3px 10px;line-height:1.3;font-size:18px;border-radius:7px;background:var(--tint);color:var(--accent)}
.pill:is(.lose,.win,.gold){background:color-mix(in srgb,currentColor 13%,var(--paper))}
.row-card.me{background:var(--tint);box-shadow:inset 5px 0 var(--accent);margin:0 -14px;padding-inline:19px}
.pubg .rows,.val .rows{padding:0;background:none;border:0;display:grid;gap:8px}
:is(.val,.pubg) .row-card{padding:16px 19px;background:var(--paper);border:0}
.pubg .row-card{border-left:5px solid #73806a}
.val .row-card{clip-path:polygon(0 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%)}
.val .pill{border-radius:0}
.val .row-card:has(.win){box-shadow:inset 5px 0 var(--good)}
.val .row-card:has(.lose){box-shadow:inset 5px 0 var(--bad)}
:is(.val,.pubg) .row-card.me{margin:0;background:var(--tint);box-shadow:inset 5px 0 var(--accent)}
.val .row-card.me{background:#46303d}
.val .right .k{color:#fff}
.pubg .idx{color:var(--accent)}
.grid{display:grid;gap:14px 10px;align-items:stretch}
.tile{border-radius:min(12px,var(--r));background:var(--paper);overflow:hidden;text-align:center;border:1px solid var(--rule)}
.ph{background:var(--tint);display:grid;place-items:center;color:var(--accent);font:700 41px/1 sans-serif;overflow:hidden;position:relative}
.ph img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cap{padding:9px 4px;font-size:21px;font-weight:700;line-height:1.22}
.cap i,.cap-sub{font-size:17px;display:block;font-style:normal;color:var(--sub);line-height:1.35}
.cap-sub{padding:0 3px 10px}
.val .cap{border-top:3px solid var(--accent)}
.kog .ph{border-bottom:3px solid #d5b271}
.val .tile{clip-path:polygon(0 12px,12px 0,100% 0,100% 100%,0 100%)}
.banner,.fig{overflow:hidden;position:relative;border-radius:var(--r)}
.banner{display:grid;background:var(--shadow)}
.banner img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.banner-cap{position:relative;min-width:0;background:linear-gradient(90deg,#061729e8,#06172970);display:flex;flex-direction:column;justify-content:center;align-items:start;gap:10px;color:white;padding:26px}
.banner-cap b{font-size:40px}
.banner-cap>*{max-width:100%}
.fig{display:flex;align-items:center;gap:25px;padding:22px}
.fig img{object-fit:cover;width:100%;height:100%;display:block}
.pic{flex:none;max-width:35%;border-radius:var(--r);overflow:hidden}
.info{min-width:0}
.big{font-size:48px;font-weight:900;line-height:1.25;margin-bottom:6px;color:var(--accent)}
.line{font-size:22px;color:var(--sub);line-height:1.6}
.line b{color:var(--ink)}
.val .fig{min-height:236px;isolation:isolate;background:#101d29;border-left:7px solid var(--accent)}
.val .fig .pic{position:absolute;inset:0 0 0 auto;z-index:-1;max-width:none;width:68%!important;height:100%!important;mask-image:linear-gradient(90deg,transparent,#0004 33%,black)}
.val .fig .info{color:#fff;text-shadow:0 1px 6px #000}
.val .fig .line{color:white}
.val .fig .big{font:900 61px/1 Arial,sans-serif}
.chips{display:flex;gap:11px;flex-wrap:wrap}
.chip{font-size:22px;font-weight:600;background:var(--paper);color:var(--accent);border:1px solid var(--rule);padding:10px 16px;border-radius:var(--r)}
.hot .chip{background:var(--tint)}
.info .chips,.summary .chips{margin-top:10px}
.info .chip{padding:4px 12px;font-size:19px}
.note{font-size:21px;color:var(--sub);padding:15px 20px;border-left:5px solid var(--accent);background:var(--tint);white-space:pre-line}
.qr{display:flex;justify-content:center;padding:28px}
.qr img{display:block;background:white;border:22px solid white;box-sizing:content-box;image-rendering:pixelated;max-width:90%}
.scan .row-card{min-height:60px;padding-block:11px}
.scan .main{font-size:23px}
.scan .summary{text-align:center}
.account{flex:none;width:133px;height:78px;border-radius:9px;object-fit:cover;object-position:90%}
.warn .summary{border-left:6px solid var(--bad)}
`;

export { cardStyles };