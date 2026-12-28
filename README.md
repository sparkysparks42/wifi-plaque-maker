# WiFi plaque maker

Make a two-color, 3D-printable WiFi sign with a QR code. Guests scan it to join, or read the network name and password printed below it.

**Open it: https://sparkysparks42.github.io/wifi-plaque-maker/**

<p align="center"><img src="images/preview.png" alt="Sample plaque with a hanging hole, a QR code with a WiFi icon, and the network name and password" width="320"></p>

Everything runs in your browser. Your network name and password are not saved or sent anywhere. You can also download `index.html` and use it offline.

## What you can set

- Network name, password and heading
- Width in inches or millimeters, base thickness and raised height
- Ten open-source fonts
- Hanging hole, border, WiFi icon, and whether the name and password are written out
- Which extruder holds the dark filament

The QR code always contains the network name and password, even when the written text is turned off. **Your exported files contain them too, so don't publish those.**

## Print it with Ultimaker Cura

It was designed for a two-nozzle Ultimaker S5 with 0.4 mm nozzles.

1. Download the 3MF and open it in Cura. It holds two parts, each marked with its extruder.
2. Leave it lying as it loads. The solid light base goes on the glass, and the dark code and letters print on top of it.
3. Turn off supports.
4. Slice, then check in Preview that layer 1 is all light filament and the top layers are all dark.

If the colors are wrong, select each part and choose its extruder by hand. The page also exports the light and dark parts as separate STL files.

The 3MF also sets two retraction settings on the dark part, to prevent fine strands between the raised shapes. If you use the STL files, set them for the dark extruder yourself: Retraction Minimum Travel 0.8 mm, and Max Comb Distance With No Retract 1 mm.

Scan the on-screen preview with your phone before printing. If a print is slow to scan, turn off the icon or make the plaque wider.

## Print it with another printer

- **Multi-color, in Bambu Studio, OrcaSlicer or PrusaSlicer:** download both STL files and import them together as one object with multiple parts. Give each part its own filament and print with the base on the bed, without supports.
- **Another two-extruder printer in Cura:** follow the steps above with your own printer selected.
- **Single extruder:** load both STL files as one object, and swap from light to dark filament at the first layer above the base.

## How it works

`index.html` is one self-contained page in plain JavaScript, HTML and CSS, with no server. It creates the QR code, outlines the dark areas, builds a solid base and raised lettering as two watertight solids, and writes the 3MF and STL files.

## Changing it

The editable parts are in `source/`. Edit `app.js` (logic) or `page.html` (layout and text), then run `python3 source/build.py` to rebuild `index.html`. Don't edit `index.html` directly, because the next build overwrites it.

`source/test/` generates 20 plaques, then checks that they are watertight and that their QR codes decode. The setup steps are at the top of each file.

## License

The original code is [MIT](LICENSE). It includes qrcode-generator (MIT), earcut (ISC) and outlines from ten open-source fonts (SIL OFL 1.1 and Apache 2.0). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
