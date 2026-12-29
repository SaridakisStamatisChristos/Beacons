# Beacons

In Aeschylus's *Agamemnon* (458 BC), Clytemnestra knows that Troy has fallen before any messenger could have come. Fires told her, she says, leaping from mountain to mountain in a single night: Ida, Lemnos, Athos, Makistos, Messapion, Kithairon, the mountain where goats wander, Arachnaion, and the palace roof.

This puts her chain on real terrain, on a round Earth, in real air. **[Light the first fire](https://saridakisstamatischristos.github.io/Beacons/)**

## What the mountains say

On a clear night, with fires five metres wide, **it works**, in about an hour and a half (by the guesses below for how long a pile takes to catch).

| Leg | Distance | Clears the ground by | Looks like |
|---|---|---|---|
| Ida, west top, to Lemnos | 152 km | 175 m | just visible |
| Lemnos to Athos | 67 km | 504 m | plain |
| Athos to Dirphys | 175 km | 1,135 m | plain |
| Dirphys to Messapion | 36 km | 1,076 m | plain |
| Messapion to Kithairon | 37 km | 391 m | plain |
| Kithairon to Geraneia | 21 km | 1,022 m | plain |
| Geraneia to Arachnaion | 44 km | 189 m | plain |
| Arachnaion to Argos | 22 km | 420 m | plain |

*Five-metre fires, air clear to 100 km by day. The clearance leaves out the first and last 4 km, which are the slopes one is standing on.*

- **It matters where on Ida.** The mountain has two tops 2.4 km apart, the western only about 5 m lower. The western one hides the true summit from Cape Plaka, the usual candidate for the "rock of Hermes", and from the high north-west of Lemnos. From the western top both are in view. So is Cape Plaka from a third top, only 800 m north of the summit and about 8 m lower: the highest point is the exception, not the rule. The summit can still be seen from the island's southern hills.
- **Cape Plaka works.** It is only about 55 m high, but it sees both Ida's west top and Athos.

  ![Profile of Ida, and a map of Lemnos showing where a fire could be passed on to Athos](docs/ida-lemnos.png)

  These two points were checked on 30 m terrain (`npm run ida`). The 90 m grid behind the page is a little too coarse near the summit: it wrongly hides the southern hills as well, by 2 m.
- **The leap from Athos is fine.** It has been doubted for its length, but nothing stands in the way. It needs clean air, not a taller mountain.
- **It has to be Argos.** Homer puts Agamemnon at Mycenae, but the mountain behind Mycenae hides Arachnaion. Aeschylus moved the palace, and his chain needs it there. (Visitors on foot noticed this [more than a century ago](https://upload.wikimedia.org/wikipedia/commons/a/a1/The_Agamemnon_of_Aeschylus,_with_notes_and_a_metrical_table_%28IA_ag00amemnonofaeschaescrich%29.pdf).)
- **Weather decides.** Five-metre fires need air clear to about 60 km. One-metre fires need more than 100 km.
- **Four fires are enough** on the same night: Ida, Athos, Parnassos, Argos.

Every claim above is a test in `tests/real.test.ts`, or a line printed by `npm run report`.

## What you can do

- Change the size of the fires and the clearness of the air.
- See the skyline each watchman would have seen, drawn from the terrain, and each leg from the side.
- Tap a fire for the rival readings of its name, to see everywhere it is visible from, or to add and remove fires. Drag the chosen one anywhere.
- Ask for the fewest fires that would do it tonight.
- Spell a message in the torch code Polybius describes.
- Copy a link that carries the whole chain and the weather.

## How it works

**Ground.** [Copernicus DEM GLO-90](https://doi.org/10.5270/ESA-c5d3d65), kept at 1/600 of a degree (about 185 by 145 m). Each cell holds its highest point, so the ground errs on the side of getting in the way. Peaks come out 5 to 35 m below their heights on the map, which is normal for radar at this scale.

**Line of sight.** Sampled every 120 m along the great circle, with the drop of a round Earth, less 13% for the usual bending of light in air. The tests check it against the textbook distance to the horizon. For this chain the bending makes no difference to any verdict.

**Light.** Flame height from Heskestad's formula; light from the size of the flame; loss in the air from Allard's law, with haze that thins with height. "Plain" is 2 × 10⁻⁷ lux, the mark used for rating lighthouses. "Just visible" goes down to a tenth of that, a star of about fifth magnitude.

**Judgements, not measurements.** The brightness of a wood flame (5,000 cd/m²), the heat of the pile (1 MW/m²), the height at which haze thins (1.2 km), and the minutes to catch and to notice. The light could be off by a factor of two or three either way. The hills could not.

**Where the names are.** From Athos to Arachnaion, after Oliver Taplin, "[Klytaimestra's Beacons](https://dionysusexmachina.it/wp-content/uploads/2018/12/52.pdf)", *Dionysus ex Machina* II (2011). For the first fire he prefers a lower hill nearer Troy to the heights of Ida; the west top is this project's own suggestion. Makistos and the mountain of the goats are guesses, and the rock of Hermes on Lemnos is unknown. The text also seems to have lost a line after Athos, which may have named one more island.

## Run it

Needs Node 22 or later.

```sh
npm ci
npm run terrain    # fetch and build the terrain, about 80 MB of downloads, once
npm run dev
npm test
npm run report     # what the terrain says, in numbers
npm run ida        # Ida and Lemnos on 30 m terrain, about 500 MB of downloads, once
npm run build
npm run e2e        # browser tests; run `npx playwright install chromium` once first
```

The terrain is not kept in the repository. Each deploy builds it from the source, tests the claims against it, and only then publishes. In the repository settings, **Pages → Source** must be **GitHub Actions**.

## Licence

Code: MIT. Typefaces: Alegreya and Alegreya Sans by Juan Pablo del Peral, SIL Open Font License.

Terrain: © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.
