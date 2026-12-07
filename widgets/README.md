# Widgets

The widget stack is built from small scripts. Each one draws a single card with
the approved pixel style; the host page stacks them top-right.

## Write one

```js
// widgets/builtin/hello.js
EYB.widgets.register({
  id: 'hello',
  name: 'Hello',          // shown in the menu bar
  interval: 60000,        // ms between updates; 0 = draw once
  update: function (el, api) {
    api.paint(el, {
      title: 'HELLO',
      right: 'EYB',
      value: 'WORLD',
      sub: 'FROM A WIDGET'
    });
  }
});
```

Drop the file in `widgets/builtin/`, add its id to `"widgets": { "enabled": [...] }`
in `settings.json`, and it appears. `widgets/examples/` has a one-card example
(`hello.js`) and one that uses live state (`battery.js`).

## api.card / api.paint

`api.paint(el, options)` sets the card's markup; `api.card(options)` returns the
same markup as a string if you want to compose it yourself. Options:

| key | what it draws |
| --- | --- |
| `title` | left side of the header line, small caps, letter-spaced |
| `right` | right side of the header line |
| `value` | the big line |
| `html` | replaces `value` with markup you build (escape your own text) |
| `unit` | small suffix on the big line, e.g. `%` or `C` |
| `meter` | 0..100: draws the 14-segment meter, amber from 85% |
| `sub` | the small line under the card |
| `meterWarn` | threshold for the amber colour (default 85) |

Using these keeps your widget identical in style to the built-in ones, including
spacing, colours and the meter.

## api

| call | what it gives you |
| --- | --- |
| `api.now()` | `Date` |
| `api.stats()` | `{ cpu, cores, memUsed, memTotal, diskUsed, diskTotal }` (every 2s) |
| `api.state()` | the full state object pushed by the app |
| `api.sun()` | `{ night, across, altitude, azimuth, sunrise, sunset, ... }` |
| `api.prayers()` | `{ times: {fajr..isha}, next: {name, time}, method, madhab }` |
| `api.hijri()` | `{ day, month, year, monthName, monthNameAr }` |
| `api.weather()` | `{ temp, unit, label, place, stale }` or `null` |
| `api.location()` | `{ latitude, longitude, label, source }` |
| `api.power()` | `{ onBattery, locked, suspended, idleSeconds }` |
| `api.options` | this widget's entry under `widgets.options` in settings.json |
| `api.fmt.time(date)` | `HH:MM` |
| `api.fmt.duration(ms)` | `1H 24M`, `24M 05S`, `45S` |
| `api.fmt.pad(n)` | zero-pad to two digits |
| `api.on('state' \| 'stats', cb)` | called when new data arrives |

Timers stop while the session is locked or the machine is suspended; set
`runWhenLocked: true` on the widget if it must keep running.

## What ships

`clock`, `cpu`, `ram`, `disk` (the 1.0.0 four, unchanged), `prayer`, `hijri`,
`weather` (Arabic-market widgets), plus the two examples.

The pixel font (Silkscreen) has no Arabic glyphs. A widget that sets
`"labelLang": "ar"` in its options adds the `ar` class, which switches that card
to the system Arabic font. Correct Arabic, not pixel-styled: pick one per card.
