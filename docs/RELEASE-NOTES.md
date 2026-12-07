## EYB Desktop 1.4.1

The words on the Aswan scene are now printed the way the art measured them.

### The sail
- One line of text, centred on the cloth, up to eight characters.
- Three characters on the sunset sail, where the cloth is narrower.
- The baseline is where the art put it. Nothing was nudged upward to fit.

### The hull
- One line of up to fifteen characters, as before.
- A felucca mark now sits immediately before the words, in the same ink as the
  text, on the sunset and night scenes. It is drawn from a 12x12 sprite at the
  framebuffer's own scale, so it stays sharp at every window size.
- The mark can be turned off: HULL MARK in the settings window, under
  PERFORMANCE AND INTERACTION. It is on by default.

### Settings
- The sail preview shows the single line, and the counters say what each surface
  holds, including the three character limit on the sunset sail.
- The hint under the fields is rewritten to match.

### Still true in this build
- The app is not signed with an Apple Developer certificate. On first launch
  macOS will refuse it: right-click the app, choose Open, then Open again.
- This is the Intel (x64) build. There is no Apple Silicon build and no Windows
  build yet.
