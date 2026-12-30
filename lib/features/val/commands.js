import { valAgentsCard, valAgentsPerfCard, valMapsCard, valMatchDetailCard, valPanelCard, valPeersCard, valWeaponsCard } from "./cards.js";

// src/features/val/commands.mjs
const valCommands = {
	瓦英雄: (arg) => valAgentsCard(arg),
	瓦地图: (_, userKey) => valMapsCard(userKey),
	瓦面板: (_, userKey) => valPanelCard(userKey, "panel"),
	瓦战绩: (_, userKey) => valPanelCard(userKey, "battles"),
	瓦对局详情: (arg, userKey) => valMatchDetailCard(userKey, arg),
	瓦同场: (arg, userKey) => valPeersCard(userKey, arg),
	瓦枪械: (arg, userKey) => valWeaponsCard(userKey, arg),
	瓦特工: (_, userKey) => valAgentsPerfCard(userKey)
};

export { valCommands };