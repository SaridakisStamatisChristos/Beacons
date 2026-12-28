import type { Place } from '../geo/sphere.ts';

/** A place a beacon may have stood. Each is moved to the highest ground within `reach` metres. */
export interface Site extends Place {
  readonly id: string;
  readonly name: string;
  readonly greek: string;
  /** Height on the map, metres, used to check the terrain. For the west top of Ida and Cape Plaka it is read from 30 m terrain. */
  readonly height: number;
  readonly reach: number;
  readonly note: string;
  /** Sites that are rival readings of one name in the play share a group. */
  readonly group: string;
}

const site = (id: string, name: string, greek: string, lat: number, lon: number, height: number, reach: number, note: string, group = id): Site =>
  ({ id, name, greek, lat, lon, height, reach, note, group });

export const SITES: readonly Site[] = [
  site('ida-west', 'Ida, west top', 'Ἴδη', 39.705, 26.83, 1764, 700, 'The play says only “Ida”. This second top, two and a half kilometres west of the summit and only a few metres lower, looks out to the whole length of Lemnos.', 'ida'),
  site('ida', 'Ida, summit', 'Ἴδη', 39.703, 26.86, 1774, 2000, 'The very top. It looks like the obvious place for a fire, but the west top stands between it and most of Lemnos, Cape Plaka included.', 'ida'),
  site('lemnos', 'Lemnos, north', 'Λῆμνος', 39.965, 25.1, 430, 6000, 'The highest hill on Lemnos. The play says only “the rock of Hermes on Lemnos”.', 'lemnos'),
  site('lemnos-south', 'Lemnos, south', 'Λῆμνος', 39.83, 25.2, 320, 7000, 'The southern hills of Lemnos, nearer to Ida.', 'lemnos'),
  site('plaka', 'Cape Plaka', 'Ἑρμαῖον', 40.034, 25.443, 55, 600, 'The north-east tip of Lemnos, and the usual guess for the play’s “rock of Hermes”. It is surprisingly low.', 'lemnos'),
  site('athos', 'Mount Athos', 'Ἄθως', 40.157, 24.327, 2033, 3000, 'A lone peak of 2,000 metres standing in the sea.'),
  site('skopelos', 'Skopelos', 'Πεπάρηθος', 39.137, 23.69, 681, 4000, 'Not in the play as we have it. A line is lost just after Athos, and Oliver Taplin suggests that it named an island here.'),
  site('dirphys', 'Mount Dirphys', 'Μάκιστος', 38.624, 23.845, 1743, 3000, 'The highest mountain on Euboea, and one guess at what the play calls Makistos.', 'makistos'),
  site('kandili', 'Mount Kandili', 'Μάκιστος', 38.68, 23.49, 1246, 7000, 'The other favourite for Makistos, a ridge on the west coast of Euboea.', 'makistos'),
  site('messapion', 'Messapion', 'Μεσσάπιον', 38.44, 23.48, 1021, 5000, 'Mount Ktypas, across the narrow strait from Euboea. The watchmen here burned a heap of dry heather.'),
  site('kithairon', 'Mount Kithairon', 'Κιθαιρών', 38.184, 23.249, 1409, 4000, 'Across the plain of the river Asopos.'),
  site('geraneia', 'Mount Geraneia', 'Αἰγίπλαγκτον', 38.02, 23.11, 1351, 7000, 'Probably the play’s “mountain where goats wander”, above the lake it calls Gorgon-eyed.'),
  site('arachnaion', 'Arachnaion', 'Ἀραχναῖον', 37.66, 22.94, 1199, 7000, 'The “neighbouring lookout”, last before the palace.'),
  site('argos', 'Argos', 'Ἄργος', 37.638, 22.716, 289, 900, 'The Larisa, the citadel of Argos. In the play a watchman has waited on the palace roof for a year.', 'palace'),
  site('mycenae', 'Mycenae', 'Μυκῆναι', 37.7307, 22.7563, 278, 250, 'Homer puts Agamemnon’s palace here, but Aeschylus says Argos.', 'palace'),
  // Not in the play, but the search for the fewest fires likes them.
  site('parnassos', 'Parnassos', 'Παρνασσός', 38.535, 22.624, 2457, 2500, 'Not in the play. The great mountain above Delphi, tall enough to see both Athos and Argos.'),
  site('olympus', 'Mount Olympus', 'Ὄλυμπος', 40.085, 22.35, 2917, 2500, 'Not in the play. The highest mountain in Greece.'),
  site('samothrace', 'Samothrace', 'Σαμοθρᾴκη', 40.46, 25.59, 1611, 2500, 'Not in the play. In the Iliad, Poseidon watches Troy from this peak.'),
  site('chios', 'Pelinaion, Chios', 'Πελινναῖον', 38.556, 26.006, 1297, 2500, 'Not in the play. The top of Chios.'),
  site('ochi', 'Mount Ochi', 'Ὄχη', 38.059, 24.467, 1398, 2500, 'Not in the play. The southern end of Euboea.'),
  site('kyllini', 'Kyllini', 'Κυλλήνη', 37.94, 22.396, 2376, 2500, 'Not in the play. The birthplace of Hermes, god of messengers.'),
];

export const SITE = new Map(SITES.map((s) => [s.id, s]));
export const TROY: Place = { lat: 39.9574, lon: 26.2389 };

/** The chain as the play gives it, with the usual guesses for the two uncertain names. */
export const AESCHYLUS = ['ida-west', 'lemnos', 'athos', 'dirphys', 'messapion', 'kithairon', 'geraneia', 'arachnaion', 'argos'] as const;
