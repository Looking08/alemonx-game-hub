import { heroSkinsCard, heroesCard, kogBattleDetailCard, kogMatchesCard, kogProfileCard, powerCard } from "./cards.js";

// src/features/kog/commands.mjs
const kogCommands = {
	英雄列表: (arg) => heroesCard(arg),
	英雄皮肤: (arg) => heroSkinsCard(arg),
	查皮肤: (arg) => heroSkinsCard(arg),
	英雄战力: (arg) => powerCard(arg),
	王者主页: (_, userKey) => kogProfileCard(userKey),
	王者战绩: (_, userKey) => kogMatchesCard(userKey),
	王者对局详情: (arg, userKey) => kogBattleDetailCard(userKey, arg)
};

export { kogCommands };