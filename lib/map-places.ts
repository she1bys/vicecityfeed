import type { CategoryId, MapLocation } from "./map";

/**
 * Places named on Rockstar's official map of Leonida, pinned where the map
 * prints them. Staff add everything else (ATMs, shops, collectibles...) from
 * the Map page itself.
 */
const place = (slug: string, category: CategoryId, title: string, description: string, x: number, y: number, detail = false): MapLocation => ({
  key: `rs-${slug}`,
  category,
  title,
  description,
  x,
  y,
  official: true,
  ...(detail ? { detail: true } : {}),
});

export const OFFICIAL_PLACES: MapLocation[] = [
  place("vice-city", "town", "Vice City", "Leonida's big city, on the east coast.", 0.6826, 0.521),
  place("downtown", "town", "Downtown", "Vice City's centre.", 0.7163, 0.5361, true),
  place("little-cuba", "town", "Little Cuba", "Vice City neighbourhood.", 0.6716, 0.5341, true),
  place("vice-beach", "town", "Vice Beach", "The beach strip across the bay from Vice City.", 0.8759, 0.4885),
  place("washington-beach", "town", "Washington Beach", "Beach district north of Vice Beach.", 0.8938, 0.4423, true),
  place("port-gellhorn", "town", "Port Gellhorn", "Port town on the west coast.", 0.2913, 0.35),
  place("ambrosia", "town", "Ambrosia", "Town in the middle of Leonida.", 0.5597, 0.35),
  place("belville", "town", "Belville", "Town north-west of Vice City.", 0.6695, 0.3902),
  place("millport", "town", "Millport", "Town in the north-east.", 0.6707, 0.2157),
  place("waning-sands", "town", "Waning Sands", "Coastal town on the Atlantic side.", 0.7566, 0.3089),
  place("bonanza", "town", "Bonanza", "Town in the far north.", 0.4786, 0.1234),
  place("grayson", "town", "Grayson", "Town in the north-west.", 0.3712, 0.2046),
  place("capri", "town", "Capri", "Town on the west coast.", 0.2734, 0.5296),
  place("grassrivers", "town", "Grassrivers", "Town in the south.", 0.4464, 0.6724),
  place("hamlet", "town", "Hamlet", "Town south of Vice City.", 0.5657, 0.6963),
  place("watson-bay", "town", "Watson Bay", "Town on the south-west coast.", 0.4249, 0.7143),
  place("key-lento", "town", "Key Lento", "The Keys, south of the mainland.", 0.5741, 0.8502),
  place("southwind", "town", "Southwind", "Town on the western Keys.", 0.3152, 0.8733),
  place("vcia", "landmark", "VCIA", "Vice City International Airport.", 0.5562, 0.5638),
  place("mile-zero", "landmark", "Mile Zero Air Station", "Air station at the end of the Keys.", 0.2591, 0.887),
  place("fleeca-field", "landmark", "Fleeca Field", "Stadium in Vice City.", 0.6456, 0.4868, true),
  place("sahara-arena", "landmark", "Sahara Arena", "Arena on the Vice City waterfront.", 0.7376, 0.5168, true),
  place("starfish-island", "landmark", "Starfish Island", "Island in the bay between Vice City and Vice Beach.", 0.8064, 0.5148, true),
  place("port-vice-city", "landmark", "Port Vice City", "The port south of Vice Beach.", 0.8273, 0.5583, true),
  place("leaf-links", "landmark", "Leaf Links", "Golf course on the islands north of Vice Beach.", 0.7984, 0.4141, true),
  place("draper-island", "landmark", "Draper Island", "Island off Port Gellhorn.", 0.2281, 0.2884),
  place("mount-kalaga", "nature", "Mount Kalaga National Park", "Mountains and forest in Lummox County.", 0.4786, 0.2132),
  place("lake-leonida", "nature", "Lake Leonida", "The big lake in the middle of the state.", 0.6134, 0.2987),
  place("richard-barebone", "nature", "Richard Barebone State Park", "State park on the north-east coast.", 0.7273, 0.2528),
  place("buckskin-swamp", "nature", "Buckskin Swamp", "Swamp in Kelly County.", 0.4798, 0.4705),
  place("breakwater-quarry", "nature", "Breakwater Quarry", "Quarry west of the airport.", 0.4285, 0.5877),
];
