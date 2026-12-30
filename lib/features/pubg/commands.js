import { pubgBattleDetailCard, pubgHonorCard, pubgProfileCard, pubgRecentCard, pubgWeaponsCard, pubgWeeklyCard } from "./cards.js";

// src/features/pubg/commands.mjs
const pubgCommands = {
	角色卡: (_, userKey) => pubgProfileCard(userKey),
	和平战绩: (_, userKey) => pubgRecentCard(userKey),
	和平战绩详情: (arg, userKey) => pubgBattleDetailCard(userKey, arg),
	枪械熟练度: (_, userKey) => pubgWeaponsCard(userKey),
	王牌印记: (_, userKey) => pubgHonorCard(userKey),
	和平周报: (_, userKey) => pubgWeeklyCard(userKey)
};

export { pubgCommands };