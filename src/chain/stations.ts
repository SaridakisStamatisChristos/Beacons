import type { Place } from '../geo/sphere.ts';

/** A place a beacon may have stood. Each is moved to the highest ground within `reach` metres. */
export interface Site extends Place {
  readonly id: string;
  readonly name: string;
  readonly greek: string;
  /** Surveyed height, metres, used to check the terrain. */
  readonly height: number;
  readonly reach: number;
  readonly note: string;
  /** Sites that are rival readings of one name in the play share a group. */
  readonly group: string;
}

const site = (id: string, name: string, greek: string, lat: number, lon: number, height: number, reach: number, note: string, group = id): Site =>
  ({ id, name, greek, lat, lon, height, reach, note, group });

export const SITES: readonly Site[] = [
  site('ida-west', 'Ida, west shoulder', 'Ἴδη', 39.705, 26.83, 1732, 700, 'The play says only “Ida”. This shoulder, three kilometres west of the summit, is the part of the mountain that looks out to Lemnos.', 'ida'),
  site('ida', 'Ida, summit', 'Ἴδη', 39.703, 26.86, 1774, 2000, 'The very top. It looks like the obvious place for a fire, but its own western shoulder stands in the way of Lemnos.', 'ida'),
  site('lemnos', 'Lemnos, north', 'Λῆμνος', 39.965, 25.1, 430, 6000, 'The highest hill on Lemnos. The play says only “the rock of Hermes on Lemnos”, and nobody knows which rock.', 'lemnos'),
  site('lemnos-south', 'Lemnos, south', 'Λῆμνος', 39.83, 25.2, 320, 7000, 'The southern hills of Lemnos, nearer to Ida.', 'lemnos'),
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
];

export const SITE = new Map(SITES.map((s) => [s.id, s]));
export const TROY: Place = { lat: 39.9574, lon: 26.2389 };

/** The chain as the play gives it, with the usual guesses for the two uncertain names. */
export const AESCHYLUS = ['ida-west', 'lemnos', 'athos', 'dirphys', 'messapion', 'kithairon', 'geraneia', 'arachnaion', 'argos'] as const;
