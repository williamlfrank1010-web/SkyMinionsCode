/*
 * Game data for SkyMinions. Every number the calculator uses is defined here.
 * Sources: Hypixel SkyBlock Wiki (hypixelskyblock.minecraft.wiki) for upgrades, fuels, crystals and
 * the Beacon; GuildLB (guildlb.com/wiki/minions) for per-tier action times and items per cycle.
 * Works in the browser (window.Mech) and in Node (require) for the tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Mech = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

  const CONSTANTS = {
    harvestsPerAction: 0.5,       // one action spawns or prepares, the next one yields the drops
    additiveSpeedCap: 2.22,       // maximum additive speed bonus (wiki: Minion Fuel notes)
    risingCelsiusPerMinion: 0.18, // Inferno only, per Inferno minion on the island
    risingCelsiusMax: 10,
    specialtyChance: 0.8,         // Inferno fuel: share of harvests that give the distillate output
    inventoryDayFraction: 13 / 24, // Solar Panel works 6AM-7PM SkyBlock time
    bazaarTax: 0.0125,
    fuelBlockBits: 75,
    apexMinionMinTier: 10,
  };

  /* ------------------------------------------------------------------ Items */
  // Only items with special handling are listed. Everything else is a plain Bazaar product id.
  const ITEMS = {
    GABAGOOL_THE_FISH: { name: 'Gabagool the Fish', manualOnly: true },
    INFERNO_FUEL_BLOCK: { name: 'Inferno Fuel Block', bitsItem: true },
    CHILI_PEPPER: { name: 'Chili Pepper', npc: 5000 },
    GABAGOOL_DISTILLATE: { name: 'GABAGOOL_DISTILLATE' },
    'INK_SACK:3': { name: 'Cocoa Beans' },
    'INK_SACK:4': { name: 'Lapis Lazuli' },
    'INK_SACK:2': { name: 'Cactus Green' },
    'SAND:1': { name: 'Red Sand' },
    'LOG': { name: 'Oak Log' }, 'LOG:1': { name: 'Spruce Log' }, 'LOG:2': { name: 'Birch Log' },
    'LOG:3': { name: 'Jungle Log' }, 'LOG_2': { name: 'Acacia Log' }, 'LOG_2:1': { name: 'Dark Oak Log' },
    PORK: { name: 'Raw Porkchop' }, NETHER_STALK: { name: 'Nether Wart' }, SULPHUR: { name: 'Gunpowder' },
    MYCEL: { name: 'Mycelium' }, ENDER_STONE: { name: 'End Stone' }, SNOW_BALL: { name: 'Snowball' },
    CARROT_ITEM: { name: 'Carrot' }, POTATO_ITEM: { name: 'Potato' }, DOUBLE_PLANT: { name: 'Sunflower' },
    YELLOW_FLOWER: { name: 'Dandelion' }, SLIME_BALL: { name: 'Slimeball' }, QUARTZ: { name: 'Nether Quartz' },
    MUTTON: { name: 'Raw Mutton' }, RABBIT: { name: 'Raw Rabbit' }, RAW_FISH: { name: 'Raw Fish' },
    MITHRIL_ORE: { name: 'Mithril' }, MELON: { name: 'Melon Slice' }, WATER_LILY: { name: 'Lily Pad' },
    COAL_BLOCK: { name: 'Block of Coal' }, ENCHANTED_COCOA: { name: 'Enchanted Cocoa Beans' },
    ENCHANTED_PORK: { name: 'Enchanted Raw Porkchop' }, ENCHANTED_SUGAR: { name: 'Enchanted Sugar' },
    ENCHANTED_GUNPOWDER: { name: 'Enchanted Gunpowder' }, ENCHANTED_ENDSTONE: { name: 'Enchanted End Stone' },
    ENCHANTED_SNOW_BLOCK: { name: 'Enchanted Snow Block' }, ENCHANTED_MYCELIUM: { name: 'Enchanted Mycelium' },
    ENCHANTED_QUARTZ: { name: 'Enchanted Nether Quartz' }, ENCHANTED_GOLD: { name: 'Enchanted Gold Ingot' },
    ENCHANTED_IRON: { name: 'Enchanted Iron Ingot' }, ENCHANTED_LAPIS_LAZULI: { name: 'Enchanted Lapis Lazuli' },
    ENCHANTED_RED_SAND: { name: 'Enchanted Red Sand' }, ENCHANTED_MELON: { name: 'Enchanted Melon Slice' },
    ENCHANTED_NETHER_STALK: { name: 'Enchanted Nether Wart' }, ENCHANTED_SLIME_BALL: { name: 'Enchanted Slimeball' },
    ENCHANTED_RAW_FISH: { name: 'Enchanted Raw Fish' }, ENCHANTED_CARROT: { name: 'Enchanted Carrot' },
    ENCHANTED_POTATO: { name: 'Enchanted Potato' }, ENCHANTED_RABBIT: { name: 'Enchanted Raw Rabbit' },
    ENCHANTED_MUTTON: { name: 'Enchanted Raw Mutton' }, ENCHANTED_MITHRIL: { name: 'Enchanted Mithril' },
    VERY_CRUDE_GABAGOOL: { name: 'Very Crude Gabagool' },
    HYPERGOLIC_IONIZED_CERAMICS: { name: 'Hypergolic Ionized Ceramics' },
    RAW_SOULFLOW: { name: 'Raw Soulflow' }, LUSH_BERBERIS: { name: 'Lush Berberis' },
    JACOBS_TICKET: { name: "Jacob's Ticket" }, CORRUPTED_FRAGMENT: { name: 'Corrupted Fragment' },
    SULPHUR_ORE: { name: 'Sulphur' }, EGG: { name: 'Egg' }, RED_GIFT: { name: 'Red Gift' }, PURPLE_CANDY: { name: 'Purple Candy' },
  };

  function itemName(id) {
    if (ITEMS[id] && ITEMS[id].name) return ITEMS[id].name;
    return String(id).replace(/:\d+$/, '').toLowerCase().split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  /* ------------------------------------------------------- Minion catalog */
  // times: seconds between actions for tier I..max. drops: [item, items per two-action cycle].
  // mob: spawns mobs (can take Corrupt Soil). corrupt: Sulphur and Corrupted Fragment per harvest with
  // Corrupt Soil while the island is loaded (wiki example averages); default 1.
  const T12 = (a) => a; // readability only
  const FORAGE = [48, 48, 45, 45, 42, 42, 38, 38, 33, 33, 27, 23];
  const CATALOG = {
    // ---- farming
    cactus: { name: 'Cactus', cat: 'farming', times: T12([27, 27, 25, 25, 23, 23, 21, 21, 18, 18, 15, 12]), drops: [['CACTUS', 3]] },
    carrot: { name: 'Carrot', cat: 'farming', times: [20, 20, 18, 18, 16, 16, 14, 14, 12, 12, 10, 8], drops: [['CARROT_ITEM', 3]] },
    chicken: { name: 'Chicken', cat: 'farming', mob: true, times: [26, 26, 24, 24, 22, 22, 20, 20, 18, 18, 15, 12], drops: [['RAW_CHICKEN', 1]] },
    cocoa: { name: 'Cocoa Beans', cat: 'farming', times: [27, 27, 25, 25, 23, 23, 21, 21, 18, 18, 15, 12], drops: [['INK_SACK:3', 3]] },
    cow: { name: 'Cow', cat: 'farming', mob: true, times: [26, 26, 24, 24, 22, 22, 20, 20, 17, 17, 13, 10], drops: [['RAW_BEEF', 1]] },
    flower: { name: 'Flower', cat: 'farming', times: [30, 29, 28, 27, 26, 25, 24, 23, 22, 20, 18, 15], drops: [['YELLOW_FLOWER', 1]] },
    lily_pad: { name: 'Lily Pad', cat: 'farming', times: [37.5, 37.5, 33.5, 33.5, 29.5, 29.5, 25.5, 25.5, 21.5, 21.5, 17.5, 15], drops: [['WATER_LILY', 1]] },
    melon: { name: 'Melon', cat: 'farming', times: [24, 24, 22.5, 22.5, 21, 21, 18.5, 18.5, 16, 16, 13, 10], drops: [['MELON', 5]] },
    mushroom: { name: 'Mushroom', cat: 'farming', times: [30, 30, 28, 28, 26, 26, 23, 23, 20, 20, 16, 12], drops: [['RED_MUSHROOM', 0.5]] },
    nether_wart: { name: 'Nether Wart', cat: 'farming', times: [50, 50, 47, 47, 44, 44, 41, 41, 38, 38, 32, 27], drops: [['NETHER_STALK', 2.5]] },
    pig: { name: 'Pig', cat: 'farming', mob: true, times: [26, 26, 24, 24, 22, 22, 20, 20, 17, 17, 13, 10], drops: [['PORK', 1]] },
    potato: { name: 'Potato', cat: 'farming', times: [20, 20, 18, 18, 16, 16, 14, 14, 12, 12, 10, 8], drops: [['POTATO_ITEM', 3]] },
    pumpkin: { name: 'Pumpkin', cat: 'farming', times: [32, 32, 30, 30, 27, 27, 24, 24, 20, 20, 16, 12], drops: [['PUMPKIN', 1]] },
    rabbit: { name: 'Rabbit', cat: 'farming', mob: true, times: [26, 26, 24, 24, 22, 22, 20, 20, 17, 17, 13, 10], drops: [['RABBIT', 1]] },
    sheep: { name: 'Sheep', cat: 'farming', mob: true, times: [24, 24, 22, 22, 20, 20, 18, 18, 16, 16, 12, 9], drops: [['WOOL', 1]] },
    sugar_cane: { name: 'Sugar Cane', cat: 'farming', times: [22, 22, 20, 20, 18, 18, 16, 16, 14.5, 14.5, 12, 9], drops: [['SUGAR_CANE', 3]] },
    sunflower: { name: 'Sunflower', cat: 'farming', times: [24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13], drops: [['DOUBLE_PLANT', 1]] },
    wheat: { name: 'Wheat', cat: 'farming', times: [15, 15, 13, 13, 11, 11, 10, 10, 9, 9, 8, 7], drops: [['WHEAT', 1]] },
    // ---- mining
    clay: { name: 'Clay', cat: 'mining', times: [32, 32, 30, 30, 27.5, 27.5, 24, 24, 20, 20, 16, 14], drops: [['CLAY_BALL', 1]] },
    coal: { name: 'Coal', cat: 'mining', times: [15, 15, 13, 13, 12, 12, 10, 10, 9, 9, 7, 6], drops: [['COAL', 1]] },
    cobblestone: { name: 'Cobblestone', cat: 'mining', times: [14, 14, 12, 12, 10, 10, 9, 9, 8, 8, 7, 6], drops: [['COBBLESTONE', 1]] },
    diamond: { name: 'Diamond', cat: 'mining', times: [29, 29, 27, 27, 25, 25, 22, 22, 19, 19, 15, 12], drops: [['DIAMOND', 1]] },
    emerald: { name: 'Emerald', cat: 'mining', times: [28, 28, 26, 26, 24, 24, 21, 21, 18, 18, 14, 12], drops: [['EMERALD', 1]] },
    end_stone: { name: 'End Stone', cat: 'mining', times: [26, 26, 24, 24, 22, 22, 19, 19, 16, 16, 13], drops: [['ENDER_STONE', 1]] },
    glowstone: { name: 'Glowstone', cat: 'mining', times: [25, 25, 23, 23, 21, 21, 19, 19, 16, 16, 13, 11], drops: [['GLOWSTONE_DUST', 1]] },
    gold: { name: 'Gold', cat: 'mining', times: [22, 22, 20, 20, 18, 18, 16, 16, 14, 14, 11, 9], drops: [['GOLD_INGOT', 1]] },
    gravel: { name: 'Gravel', cat: 'mining', times: [26, 26, 24, 24, 22, 22, 19, 19, 16, 16, 13], drops: [['GRAVEL', 1]] },
    hard_stone: { name: 'Hard Stone', cat: 'mining', times: [14, 14, 12, 12, 10, 10, 9, 9, 8, 8, 7, 6], drops: [['HARD_STONE', 1]] },
    ice: { name: 'Ice', cat: 'mining', times: [14, 14, 12, 12, 10, 10, 9, 9, 8, 8, 7, 6], drops: [['ICE', 1]] },
    iron: { name: 'Iron', cat: 'mining', times: [17, 17, 15, 15, 14, 14, 12, 12, 10, 10, 8, 7], drops: [['IRON_INGOT', 1]] },
    lapis: { name: 'Lapis', cat: 'mining', times: [29, 29, 27, 27, 25, 25, 23, 23, 21, 21, 18, 16], drops: [['INK_SACK:4', 1]] },
    mithril: { name: 'Mithril', cat: 'mining', times: [80, 80, 75, 75, 70, 70, 65, 65, 60, 60, 55, 50], drops: [['MITHRIL_ORE', 1]] },
    mycelium: { name: 'Mycelium', cat: 'mining', times: [26, 25, 24, 23, 22, 21, 20, 19, 18, 16, 13, 11], drops: [['MYCEL', 1]] },
    obsidian: { name: 'Obsidian', cat: 'mining', times: [45, 45, 42, 42, 39, 39, 35, 35, 30, 30, 24, 21], drops: [['OBSIDIAN', 1]] },
    quartz: { name: 'Quartz', cat: 'mining', times: [22.5, 22.5, 21, 21, 19, 19, 17, 17, 14.5, 14.5, 11.5, 10], drops: [['QUARTZ', 1]] },
    red_sand: { name: 'Red Sand', cat: 'mining', times: [26, 25, 24, 23, 22, 21, 20, 19, 18, 16, 13, 11], drops: [['SAND:1', 1]] },
    redstone: { name: 'Redstone', cat: 'mining', times: [29, 29, 27, 27, 25, 25, 23, 23, 21, 21, 18, 16], drops: [['REDSTONE', 1]] },
    sand: { name: 'Sand', cat: 'mining', times: [26, 26, 24, 24, 22, 22, 19, 19, 16, 16, 13], drops: [['SAND', 1]] },
    snow: { name: 'Snow', cat: 'mining', times: [13, 13, 12, 12, 11, 11, 9.5, 9.5, 8, 8, 6.5, 5.8], drops: [['SNOW_BALL', 1]] },
    // ---- combat (mob spawning)
    blaze: { name: 'Blaze', cat: 'combat', mob: true, times: [33, 33, 31, 31, 28.5, 28.5, 25, 25, 21, 21, 16.5, 15], drops: [['BLAZE_ROD', 1]] },
    cave_spider: { name: 'Cave Spider', cat: 'combat', mob: true, times: [26, 26, 24, 24, 22, 22, 20, 20, 17, 17, 13], drops: [['SPIDER_EYE', 1], ['STRING', 1]] },
    creeper: { name: 'Creeper', cat: 'combat', mob: true, times: [27, 27, 25, 25, 23, 23, 21, 21, 18, 18, 14], drops: [['SULPHUR', 1]] },
    enderman: { name: 'Enderman', cat: 'combat', mob: true, times: [32, 32, 30, 30, 28, 28, 25, 25, 22, 22, 18], drops: [['ENDER_PEARL', 1]] },
    ghast: { name: 'Ghast', cat: 'combat', mob: true, times: [50, 50, 47, 47, 44, 44, 41, 41, 38, 38, 32, 30], drops: [['GHAST_TEAR', 1]] },
    magma_cube: { name: 'Magma Cube', cat: 'combat', mob: true, times: [32, 32, 30, 30, 28, 28, 25, 25, 22, 22, 18, 16], drops: [['MAGMA_CREAM', 1]] },
    revenant: { name: 'Revenant', cat: 'combat', mob: true, corrupt: 1.83, times: [29, 29, 26, 26, 23, 23, 19, 19, 14.5, 14.5, 10, 8], drops: [['ROTTEN_FLESH', 1], ['DIAMOND', 0.4]] },
    skeleton: { name: 'Skeleton', cat: 'combat', mob: true, times: [26, 26, 24, 24, 22, 22, 20, 20, 17, 17, 13], drops: [['BONE', 1]] },
    slime: { name: 'Slime', cat: 'combat', mob: true, corrupt: 2, times: [26, 26, 24, 24, 22, 22, 19, 19, 16, 16, 12], drops: [['SLIME_BALL', 1]] },
    spider: { name: 'Spider', cat: 'combat', mob: true, times: [26, 26, 24, 24, 22, 22, 20, 20, 17, 17, 13], drops: [['STRING', 1], ['SPIDER_EYE', 1]] },
    tarantula: { name: 'Tarantula', cat: 'combat', mob: true, times: [29, 29, 26, 26, 23, 23, 19, 19, 14.5, 14.5, 10, 8], drops: [['STRING', 1], ['SPIDER_EYE', 2], ['IRON_INGOT', 0.4]] },
    voidling: { name: 'Voidling', cat: 'combat', mob: true, times: [45, 45, 42, 42, 39, 39, 35, 35, 30, 30, 24], drops: [['ENDER_PEARL', 1], ['QUARTZ', 0.8]] },
    zombie: { name: 'Zombie', cat: 'combat', mob: true, times: [26, 26, 24, 24, 22, 22, 20, 20, 17, 17, 13], drops: [['ROTTEN_FLESH', 1], ['POISONOUS_POTATO', 0.04], ['CARROT_ITEM', 0.02], ['POTATO_ITEM', 0.02]] },
    // ---- foraging
    acacia: { name: 'Acacia', cat: 'foraging', times: FORAGE, drops: [['LOG_2', 1]] },
    birch: { name: 'Birch', cat: 'foraging', times: FORAGE, drops: [['LOG:2', 1]] },
    dark_oak: { name: 'Dark Oak', cat: 'foraging', times: FORAGE, drops: [['LOG_2:1', 1]] },
    jungle: { name: 'Jungle', cat: 'foraging', times: FORAGE, drops: [['LOG:3', 1]] },
    oak: { name: 'Oak', cat: 'foraging', times: FORAGE, drops: [['LOG', 1]] },
    spruce: { name: 'Spruce', cat: 'foraging', times: FORAGE, drops: [['LOG:1', 1]] },
    // ---- fishing. Tier X is 53s on the source page, which breaks the pattern (tiers come in pairs,
    // IX is 43s). 43 is used; change it by adding a custom minion type if the source is right.
    fishing: { name: 'Fishing', cat: 'fishing', times: [75, 75, 67, 67, 59, 59, 51, 51, 43, 43, 35, 30], drops: [['RAW_FISH', 1]],
      note: 'Source page lists tier X as 53s, which looks like a typo. 43s is used here.' },
    // ---- Inferno: drops depend on fuel (see below); chances come from patch 0.19.5 data.
    inferno: { name: 'Inferno', cat: 'combat', mob: true, inferno: true,
      times: [1013, 982, 950, 919, 886, 855, 823, 792, 760, 728, 697], drops: [['CRUDE_GABAGOOL', 1]] },
  };
  const CATEGORIES = { farming: 'Farming', mining: 'Mining', combat: 'Combat', foraging: 'Foraging', fishing: 'Fishing', custom: 'Custom' };

  /* ---------------------------------------------- Compacting and smelting */
  // Super Compactor 3000: [result id, items per result]. Defaults to ENCHANTED_<id> at 160 when not listed.
  const COMPACT_OVERRIDES = {
    CACTUS_GREEN: ['ENCHANTED_CACTUS_GREEN', 160], 'INK_SACK:2': ['ENCHANTED_CACTUS_GREEN', 160],
    'INK_SACK:3': ['ENCHANTED_COCOA', 160], 'INK_SACK:4': ['ENCHANTED_LAPIS_LAZULI', 160],
    SUGAR_CANE: ['ENCHANTED_SUGAR', 160], PORK: ['ENCHANTED_PORK', 160], MUTTON: ['ENCHANTED_MUTTON', 160],
    RABBIT: ['ENCHANTED_RABBIT', 160], SULPHUR: ['ENCHANTED_GUNPOWDER', 160], ENDER_STONE: ['ENCHANTED_ENDSTONE', 160],
    MYCEL: ['ENCHANTED_MYCELIUM', 160], 'SAND:1': ['ENCHANTED_RED_SAND', 160], QUARTZ: ['ENCHANTED_QUARTZ', 160],
    GOLD_INGOT: ['ENCHANTED_GOLD', 160], IRON_INGOT: ['ENCHANTED_IRON', 160], MITHRIL_ORE: ['ENCHANTED_MITHRIL', 160],
    SNOW_BALL: ['ENCHANTED_SNOW_BLOCK', 640], HARD_STONE: ['ENCHANTED_HARD_STONE', 576], MELON: ['ENCHANTED_MELON', 160],
    NETHER_STALK: ['ENCHANTED_NETHER_STALK', 160], SLIME_BALL: ['ENCHANTED_SLIME_BALL', 160], RAW_FISH: ['ENCHANTED_RAW_FISH', 160],
    CARROT_ITEM: ['ENCHANTED_CARROT', 160], POTATO_ITEM: ['ENCHANTED_POTATO', 160], GRAVEL: ['ENCHANTED_FLINT', 160],
    CRUDE_GABAGOOL: ['VERY_CRUDE_GABAGOOL', 192], STRING: ['ENCHANTED_STRING', 192], BLAZE_ROD: ['ENCHANTED_BLAZE_POWDER', 160],
    ENDER_PEARL: ['ENCHANTED_ENDER_PEARL', 20], GHAST_TEAR: ['ENCHANTED_GHAST_TEAR', 5],
  };
  // Items that cannot be compacted (no enchanted form on the source pages).
  const NO_COMPACT = new Set(['LOG', 'LOG:1', 'LOG:2', 'LOG:3', 'LOG_2', 'LOG_2:1', 'YELLOW_FLOWER', 'DOUBLE_PLANT', 'WATER_LILY',
    'EGG', 'RAW_SOULFLOW', 'LUSH_BERBERIS', 'JACOBS_TICKET', 'RED_GIFT', 'PURPLE_CANDY', 'CORRUPTED_FRAGMENT', 'GABAGOOL_THE_FISH',
    'HYPERGOLIC_IONIZED_CERAMICS', 'INFERNO_VERTEX', 'INFERNO_APEX', 'CHILI_PEPPER', 'REAPER_PEPPER', 'POISONOUS_POTATO']);
  function compactTarget(id) {
    if (NO_COMPACT.has(id)) return null;
    if (COMPACT_OVERRIDES[id]) return COMPACT_OVERRIDES[id];
    return ['ENCHANTED_' + id.replace(/:\d+$/, ''), 160];
  }
  // Auto Smelter: input id -> output id (one to one).
  const SMELT = {
    CACTUS: 'INK_SACK:2', SAND: 'GLASS', COBBLESTONE: 'STONE', CLAY_BALL: 'BRICK',
    LOG: 'COAL', 'LOG:1': 'COAL', 'LOG:2': 'COAL', 'LOG:3': 'COAL', LOG_2: 'COAL', 'LOG_2:1': 'COAL',
  };

  /* ------------------------------------------------------------- Upgrades */
  // speed: additive. only: minion ids; cats: categories; mobOnly. max: copies allowed on one minion.
  const UPGRADES = {
    none: { name: 'Empty' },
    expander: { name: 'Minion Expander', speed: 0.05, max: 2 },
    flycatcher: { name: 'Flycatcher', speed: 0.2, max: 2 },
    super_compactor: { name: 'Super Compactor 3000', compact: true, noInfernoNote: false },
    dwarven_super_compactor: { name: 'Dwarven Super Compactor', compact: true, smelt: true },
    auto_smelter: { name: 'Auto Smelter', smelt: true, only: ['iron', 'gold', 'cactus', 'sand', 'oak', 'spruce', 'birch', 'dark_oak', 'acacia', 'jungle', 'cobblestone', 'clay'] },
    flint_shovel: { name: 'Flint Shovel', only: ['gravel'], replace: { GRAVEL: 'FLINT' } },
    hunter_knife: { name: 'Hunter Knife', only: ['potato'], replace: { POTATO_ITEM: 'FRENCH_FRIES' } },
    diamond_spreading: { name: 'Diamond Spreading', spread: [['DIAMOND', 0.1]], max: 1 },
    potato_spreading: { name: 'Potato Spreading', spread: [['POTATO_ITEM', 0.05]], max: 1, oncePerProfile: true },
    sleepy_hollow: { name: 'Sleepy Hollow', spread: [['PURPLE_CANDY', 0.00015]], max: 1, oncePerProfile: true },
    krampus_helmet: { name: 'Krampus Helmet', spread: [['RED_GIFT', 0.000045]], max: 1, oncePerProfile: true },
    corrupt_soil: { name: 'Corrupt Soil', mobOnly: true, notInferno: true, max: 1 },
    enchanted_egg: { name: 'Enchanted Egg', only: ['chicken'], max: 1 },
    enchanted_shears: { name: 'Enchanted Shears', only: ['sheep'], max: 1 },
    lesser_soulflow: { name: 'Lesser Soulflow Engine', soulflow: { online: 180, offline: 185 }, max: 1 },
    soulflow: { name: 'Soulflow Engine', soulflow: { online: 90, offline: 105 }, max: 1 },
    berberis: { name: 'Berberis Fuel Injector', cats: ['farming'], speed: 0.15, timed: ['LUSH_BERBERIS', 300], max: 1 },
    super_jacob: { name: 'Super Jacob Entertainment System', cats: ['farming'], timed: ['JACOBS_TICKET', 10800], max: 1, oncePerProfile: true },
  };
  const COMPACTORS = ['super_compactor', 'dwarven_super_compactor'];
  const PERMANENT = { mithrilInfusion: { name: 'Mithril Infusion', speed: 0.1 }, freeWill: { name: 'Free Will', speed: 0.1 } };

  /* ---------------------------------------------------------------- Island */
  const ISLAND = {
    beaconPerTier: 0.02, scorchedCrystal: 0.01, postcard: 0.05,
    farmCrystal: 0.10, cornucopiaBase: 0.10, cornucopiaPerUnique: 0.01,
    woodcuttingCrystal: 0.10, mithrilCrystal: 0.10, winterCrystal: 0.05,
  };

  /* ------------------------------------------------------------------ Fuels */
  // hours: null = infinite. speed: additive. itemMult: multiplies items produced (does not change speed).
  const FUELS = {
    coal: { name: 'Coal', speed: 0.05, hours: 0.5, item: 'COAL' },
    coal_block: { name: 'Block of Coal', speed: 0.05, hours: 5, item: 'COAL_BLOCK' },
    enchanted_bread: { name: 'Enchanted Bread', speed: 0.05, hours: 12, item: 'ENCHANTED_BREAD' },
    enchanted_coal: { name: 'Enchanted Coal', speed: 0.10, hours: 24, item: 'ENCHANTED_COAL' },
    enchanted_charcoal: { name: 'Enchanted Charcoal', speed: 0.20, hours: 36, item: 'ENCHANTED_CHARCOAL' },
    solar_panel: { name: 'Solar Panel', speed: 0.25, hours: null, item: 'SOLAR_PANEL', dayOnly: true, note: 'Only works during the day and while a player is on the island.' },
    enchanted_lava_bucket: { name: 'Enchanted Lava Bucket', speed: 0.25, hours: null, item: 'ENCHANTED_LAVA_BUCKET' },
    magma_bucket: { name: 'Magma Bucket', speed: 0.30, hours: null, item: 'MAGMA_BUCKET' },
    plasma_bucket: { name: 'Plasma Bucket', speed: 0.35, hours: null, item: 'PLASMA_BUCKET' },
    everburning_flame: { name: 'Everburning Flame', speed: 0.35, combatSpeed: 0.40, hours: null, item: 'EVERBURNING_FLAME' },
    hamster_wheel: { name: 'Hamster Wheel', speed: 0.50, hours: 24, item: 'HAMSTER_WHEEL' },
    foul_flesh: { name: 'Foul Flesh', speed: 0.90, hours: 5, item: 'FOUL_FLESH' },
    thorny_vines: { name: 'Thorny Vines', speed: 0.20, hours: null, item: 'THORNY_VINES', only: ['flower'], note: 'Flower minions then only make Wild Roses (not modelled).' },
    dayswitch: { name: 'Dayswitch', speed: 0.20, hours: null, item: 'DAYSWITCH', only: ['sunflower'], note: 'Sunflower minions then only make Sunflowers (not modelled).' },
    nightswitch: { name: 'Nightswitch', speed: 0.20, hours: null, item: 'NIGHTSWITCH', only: ['sunflower'], note: 'Sunflower minions then only make Moonflowers (not modelled).' },
    tasty_cheese: { name: 'Tasty Cheese', itemMult: 2, hours: 1, item: 'TASTY_CHEESE' },
    catalyst: { name: 'Catalyst', itemMult: 3, hours: 3, item: 'CATALYST' },
    hyper_catalyst: { name: 'Hyper Catalyst', itemMult: 4, hours: 6, item: 'HYPER_CATALYST' },
  };

  /* --------------------------------------------------------- Inferno fuel */
  const GABAGOOL_TIERS = {
    rare: { label: 'Rare', item: 'FUEL_GABAGOOL', mult: 10, rare: false },
    epic: { label: 'Epic', item: 'HEAVY_GABAGOOL', mult: 15, rare: false },
    legendary: { label: 'Legendary', item: 'HYPERGOLIC_GABAGOOL', mult: 20, rare: true },
  };
  const DISTILLATES = {
    magma_cream: { name: 'Magma Cream', dist: 'MAGMA_CREAM_DISTILLATE', out: 'MAGMA_CREAM', range: [1, 3], avg: 2 },
    blaze_rod: { name: 'Blaze Rod', dist: 'BLAZE_ROD_DISTILLATE', out: 'BLAZE_ROD', range: [1, 1], avg: 1 },
    nether_wart: { name: 'Nether Wart', dist: 'NETHER_WART_DISTILLATE', out: 'NETHER_STALK', range: [3, 7], avg: 5 },
    glowstone: { name: 'Glowstone', dist: 'GLOWSTONE_DUST_DISTILLATE', out: 'GLOWSTONE_DUST', range: [2, 3], avg: 2.5 },
    gabagool: { name: 'Gabagool', dist: 'GABAGOOL_DISTILLATE', out: 'CRUDE_GABAGOOL', range: [1, 1], avg: 1 },
  };
  // Legendary fuel only. Chance per harvest. These are the only chance-based drops in the app.
  const RARE_DROPS = [
    { id: 'CHILI_PEPPER', chance: 1 / 136 },
    { id: 'INFERNO_VERTEX', chance: 1 / 5950 },
    { id: 'INFERNO_APEX', chance: 1 / 1309091, apexMinion: true },
    { id: 'REAPER_PEPPER', chance: 1 / 458182 },
    { id: 'GABAGOOL_THE_FISH', chance: 1 / 3927273 },
  ];
  const EYEDROPS = 1.3;
  const RECIPES = {
    SULPHURIC_COAL: { ing: [['ENCHANTED_COAL', 4], ['ENCHANTED_SULPHUR', 0.25]] },
    FUEL_GABAGOOL: { ing: [['CRUDE_GABAGOOL', 24], ['SULPHURIC_COAL', 1]] },
    HEAVY_GABAGOOL: { ing: [['FUEL_GABAGOOL', 24], ['SULPHURIC_COAL', 1]] },
    HYPERGOLIC_GABAGOOL: { ing: [['HEAVY_GABAGOOL', 12], ['SULPHURIC_COAL', 1]] },
  };

  /* ------------------------------------------------------------ Accessors */
  function infernoFuels() {
    const out = [];
    for (const r of Object.keys(GABAGOOL_TIERS)) {
      for (const d of Object.keys(DISTILLATES)) {
        const g = GABAGOOL_TIERS[r];
        out.push({
          key: r + ':' + d, kind: 'inferno', name: `${g.label} Inferno Fuel (${DISTILLATES[d].name})`,
          rarity: r, distillate: d, mult: g.mult, hasRare: g.rare, hours: 24, infinite: false, only: ['inferno'],
          recipe: { gabagool: g.item, blocks: 2, distillate: DISTILLATES[d].dist, distillateQty: 6 },
        });
      }
    }
    return out;
  }
  const FUEL_LIST = (function () {
    const list = [{ key: 'none', kind: 'none', name: 'No fuel', hours: null, infinite: false }];
    for (const k of Object.keys(FUELS)) {
      const f = FUELS[k];
      list.push(Object.assign({ key: k, kind: f.itemMult ? 'multiplier' : 'speed', infinite: f.hours == null }, f));
    }
    return list.concat(infernoFuels());
  })();
  const FUEL_MAP = Object.fromEntries(FUEL_LIST.map((f) => [f.key, f]));
  const getFuel = (key) => FUEL_MAP[key] || null;

  /** Looks up a minion type among the built-in catalog and the user's custom types. */
  function minionType(id, custom) {
    if (CATALOG[id]) return Object.assign({ id, custom: false }, CATALOG[id]);
    const c = (custom || []).find((t) => t.id === id);
    if (!c) return null;
    return { id: c.id, name: c.name, cat: c.cat || 'custom', times: c.times, drops: c.drops, mob: !!c.mob, custom: true };
  }

  return {
    ROMAN, CONSTANTS, ITEMS, itemName, CATALOG, CATEGORIES, UPGRADES, COMPACTORS, PERMANENT, ISLAND, FUELS, FUEL_LIST, getFuel,
    GABAGOOL_TIERS, DISTILLATES, RARE_DROPS, EYEDROPS, RECIPES, SMELT, compactTarget, minionType, infernoFuels,
  };
});
