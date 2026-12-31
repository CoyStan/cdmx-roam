# CDMX Roam

[**Play in your browser**](https://radar-normativo.com.mx/cdmx-roam/) · [Español](README.md) · [Contribute](CONTRIBUTING.md#english) · [Credits](CREDITS.md)

[![The Angel of Independence at sunset on Paseo de la Reforma in CDMX Roam](public/og-card.jpg)](https://radar-normativo.com.mx/cdmx-roam/)

*Mexico City in the game. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [All credits](CREDITS.md)*

Press **Play** to step onto the street in Roma Norte. Press **E** or tap **Get in** to take the sports car. Follow a green minibus down the avenue or find the three pastel Beetles parked by Nieves La Curva. Try the horn.

Take an occupied car or hit two other vehicles hard in quick succession and a patrol car may give chase. Hold **X** or keep your finger on the camera eye to look back. Lose the cruiser in the side streets or stop for three seconds to get a warning.

## A delivery and a race in Roma Norte

- Choose **First shift** in the pause menu to accept the delivery. You have a borrowed motorcycle, breakfast for one and a customer who just drove off in an orange Beetle. The GPS shows your turns. You steer, accelerate and brake. To open directly on the order, add `?turno=1` to the game URL.
- **Know a shortcut?** Press **J** or choose **Race Luz in Roma** in the pause menu. When she turns onto Córdoba, stay on the avenue. Press **R** for a rematch and try her shortcut instead.

The game runs in English and Spanish on desktop and mobile. Saves stay in your browser. Explore 86.34 km² from Polanco to the historic center and south to Ciudad Universitaria, with 250 places to visit in your passport.

## Run locally

Install Git, Node.js 22.15 or newer and npm. Use a browser with WebGL 2. If you plan to contribute, [fork the project](https://github.com/CoyStan/cdmx-roam/fork) and clone your copy.

```sh
git clone --depth 1 https://github.com/CoyStan/cdmx-roam.git
cd cdmx-roam
npm ci
npm run dev
```

Open [the local game](http://127.0.0.1:5199/cdmx-roam/). The city, models and sounds are included. You can play without API keys, Python or the optional [score service](server/fierro-viejo/README.md).

| Control | Action |
| --- | --- |
| W A S D, Shift, Space | Move, sprint, jump or use the handbrake |
| E, V, C | Enter or leave a vehicle, change camera, open the garage in free roam |
| J, R, Q | Start the race, rematch, quit the race |
| H, P, F2 | Horn, photo mode, hide the free-roam HUD |
| L, Esc | Passport and fast travel, pause |

On a phone use the left thumb to steer, drag on the right to look around and choose **Race Luz in Roma** from the pause menu to race. Try [low graphics](http://127.0.0.1:5199/cdmx-roam/?q=low) on older devices.

Run `npm run check` for types, offline tests, the production build and the asset check. Run `npm run preview` to play that build [on port 4173](http://127.0.0.1:4173/cdmx-roam/). Deployable files are in `dist/` under the default base path `/cdmx-roam/`.

## Add your part of the city

[Report a missing corner](https://github.com/CoyStan/cdmx-roam/issues/new/choose), write a line of dialogue, propose a route or improve an existing vehicle. See [first contributions](CONTRIBUTING.md#english), [art sources](art/README.md), [map tools](map/README.md) and [the story so far](PRIMER_TURNO_STORY.md) (spoilers).

Project code and original content are available under [MIT](LICENSE). Third-party assets, fonts and data retain their respective terms. See [credits and licenses](CREDITS.md) for the ODbL map data and other notices.
