# @capgo/capacitor-date-picker

Show the native date and time picker from your Capacitor app on iOS and Android, with a web fallback. Pick dates, times, year and month, or a date range with one call.

<a href="https://capgo.app/?ref=plugin_date_picker"><img src="https://capgo.app/readme-banner.svg?repo=Cap-go/capacitor-date-picker" alt="Capgo - Build Capacitor apps with AI, ship updates instantly" /></a>

<div align="center">
  <p><b>Capgo</b>: push fixes to your Capacitor users in minutes, build signed iOS and Android apps without a Mac, and roll back in one click.</p>
  <h2><a href="https://capgo.app/register/?ref=plugin_date_picker">➡️ Get started for free</a></h2>
  <p>14-day free trial</p>
</div>

> 🤖 **Building with an AI coding agent?** Install [Capgo skills](https://capgo.app/skills/?ref=plugin_date_picker) so Claude Code, Codex, Cursor, Copilot, or Gemini CLI know how to install and use `@capgo/capacitor-date-picker` in your Capacitor app: `npx skills add Cap-go/capgo-skills`. Then ask your agent: *"Add @capgo/capacitor-date-picker to my Capacitor app and wire it up."* [Agent setup guides](https://capgo.app/agents/?ref=plugin_date_picker) · [Hosted MCP](https://capgo.app/docs/ai/mcp/?ref=plugin_date_picker)

<p align="center">
  <img src="https://raw.githubusercontent.com/Cap-go/capacitor-date-picker/main/screenshots/demo/ios-date-picker-demo.webp" alt="Animated iOS demo showing the native date picker opening, selecting a date, and closing" width="300" />
</p>

## Built and maintained with AI

We build, improve and fix our plugins with heavy use of AI, so issues usually get fixed in under a day and pull requests get feedback the same day. A human still reviews, tests and merges 50+ pull requests daily.

- Most plugin issues get a fix pull request the same day, often within a couple of hours, and are usually resolved in one to two days.
- Every pull request goes through our AI review system, usually within minutes.
- Our AI pre-checks tests, code review, conventions and security, then a human reviews, tests and merges.
- A human, Martin, reviews, tests and merges 50+ pull requests every day.
- In the last 90 days, 95% of plugin issues were resolved.

[Learn more about how we build with AI](https://capgo.app/docs/plugins/ai-engineering/)

## Key features

- **Foldable ready**: tested on iPhone Duo and Pixel 9 Pro Fold. See [Foldables, tablets and split screen](#foldables-tablets-and-split-screen).
- **Picker modes**: `date`, `time`, `dateAndTime`, `countDownTimer`, `yearAndMonth` (iOS and web) and `range`.
- **Range picking**: `presentRange()` returns a start and end date.
- **Customization**: `locale`, light, dark, or system-following (`auto`) `theme`, and `minuteStep` for time pickers.
- **Control**: `present()` opens the picker and `hide()` closes it.
- **Platforms**: iOS, Android and Web. Native pickers on iOS and Android, browser fallback on web.

Native date, time, date-time, year-month, and range picker for Capacitor 9 on iOS, Android, and web.

This is Capgo's maintained alternative to `@capacitor-community/date-picker`. The main difference is maintenance speed: we listen to community reports, fix issues fast, and ship updates instead of leaving long-standing GitHub issues open.

## What We Fixed

- Capacitor 9 support.
- Web implementation with the same `present()` API.
- Programmatic `hide()`.
- Dialog title support.
- iOS rotation-safe layout.
- iOS locale handling for inline day/month labels.
- iOS `yearAndMonth` mode.
- No iOS force unwrap crash on invalid dates.
- ISO, Java/Unicode, and common Moment-style formats such as `YYYY-MM-DD`.
- Date-only timezone handling without one-day shifts.
- iOS `min` and `max` parsing with ISO strings.
- Android nested `android` options.
- Android `is24h`.
- Android dateAndTime keeps the chosen date when moving to time.
- Android dialog width/layout handling.
- Android UI-thread dialog handling so native dialogs open reliably from Capacitor calls.
- Minute steps for time pickers.
- Range selection via `presentRange()`.

## Demo

| iOS | Android |
| --- | --- |
| <img src="https://raw.githubusercontent.com/Cap-go/capacitor-date-picker/main/screenshots/demo/ios-date-picker-demo.webp" alt="Animated iOS demo showing the native date picker opening, selecting a date, and closing" width="320" /> | <img src="https://raw.githubusercontent.com/Cap-go/capacitor-date-picker/main/screenshots/demo/android-date-picker-demo.webp" alt="Animated Android demo showing the native date picker opening, selecting a date, and closing" width="320" /> |

## Screenshots

| iOS | Android |
| --- | --- |
| <img src="https://raw.githubusercontent.com/Cap-go/capacitor-date-picker/main/screenshots/ios-date-picker.png" alt="iOS native date picker" width="320" /> | <img src="https://raw.githubusercontent.com/Cap-go/capacitor-date-picker/main/screenshots/android-date-picker.png" alt="Android native date picker" width="320" /> |

## Compatibility

| Plugin version | Capacitor compatibility | Maintained |
| -------------- | ----------------------- | ---------- |
| v9.\*.\*       | v9.\*.\*                | ✅          |
| v8.\*.\*       | v8.\*.\*                | On demand   |

> **Note:** The major version of this plugin follows the major version of Capacitor. Use the version that matches your Capacitor installation (for example, plugin v9 for Capacitor 9).

## Migrating from v8 to v9

v9 of `@capgo/capacitor-date-picker` targets Capacitor 9. Update Capacitor and this plugin together, then sync the native projects:

```bash
npm install @capacitor/core@^9.0.0 @capacitor/cli@^9.0.0 @capacitor/ios@^9.0.0 @capacitor/android@^9.0.0 @capgo/capacitor-date-picker@^9.0.0
npx cap sync
```

Capacitor 9 needs Node.js 24+, iOS 16+ (Xcode 27) and Android minSdk 26 / compileSdk 37. Follow the official [Capacitor 9 update guide](https://capacitorjs.com/docs/updating/9-0) for the app side changes.

APIs that were deprecated in v8 are removed in v9:

- `steps` option: use `minuteStep`.

## Foldables, tablets and split screen

Pickers stay clear of foldable camera cutouts, are sized for wide screens, and re-lay out if the device folds or unfolds while a picker is open.

- **iPhone Duo**: tested on the iPhone Duo simulator (iOS 27.2) on the folded cover screen, the unfolded inner screen, and through a live fold and unfold.
- **Android foldables**: tested on a Pixel 9 Pro Fold emulator (Android 16) folded, unfolded and through a live fold. An open picker re-lays out to the new width.

## Install

You can use our AI-Assisted Setup to install the plugin. Add the Capgo skills to your AI tool using the following command:

```bash
npx skills add https://github.com/cap-go/capacitor-skills --skill capacitor-plugins
```

Then use the following prompt:

```text
Use the `capacitor-plugins` skill from `cap-go/capacitor-skills` to install the `@capgo/capacitor-date-picker` plugin in my project.
```

If you prefer Manual Setup, install the plugin by running the following commands and follow the platform-specific instructions below:

```bash
bun add @capgo/capacitor-date-picker
bunx cap sync
```

The modal picker (`present`, `presentRange`) works out of the box. For embedded pickers (`DatePickerSurface`), turn on Native Surface in your Capacitor config, then sync. Nothing else to install or edit: the sync hook adds the native code on iOS (Swift Package Manager) and Android. Apps using only the modal picker leave it off and ship no extra code.

```ts
import type { CapacitorConfig } from '@capacitor/cli';
import type { DatePickerConfig } from '@capgo/capacitor-date-picker';

const config: CapacitorConfig = {
  plugins: {
    DatePicker: {
      nativeSurface: true,
    } satisfies DatePickerConfig,
  },
};

export default config;
```

```sh
bunx cap sync
```

On iOS the sync hook configures Swift Package Manager, the Capacitor 9 default. CocoaPods apps opt in by hand: add the `NativeSurface` subspec and Native Surface to `ios/App/Podfile`, outside the generated `capacitor_pods` block, then run `bunx cap sync ios`:

```ruby
target 'App' do
  capacitor_pods
  pod 'CapgoCapacitorDatePicker/NativeSurface', :path => '../../node_modules/@capgo/capacitor-date-picker'
  pod 'CapgoCapacitorNativeSurface', :path => '../../node_modules/@capgo/capacitor-native-surface'
end
```

### Upgrading from 9.2.x or earlier

You can remove `@capgo/capacitor-native-surface` from your app's dependencies. If you use `DatePickerSurface`, set `plugins.DatePicker.nativeSurface: true` as shown above, then run `bunx cap sync`. CocoaPods apps also add the Podfile entries shown above.

Apps that load `dist/plugin.js` with a script tag need no extra script; the web code of native-surface is bundled in it.

## Usage

```ts
import { DatePicker } from '@capgo/capacitor-date-picker';

const result = await DatePicker.present({
  mode: 'date',
  date: '2026-05-27',
  min: '2026-01-01',
  max: '2026-12-31',
  format: 'yyyy-MM-dd',
  title: 'Select a date',
});

console.log(result.value);
```

```ts
const time = await DatePicker.present({
  mode: 'time',
  is24h: true,
  minuteStep: 15,
  format: 'HH:mm',
});
```

```ts
const range = await DatePicker.presentRange({
  start: '2026-05-01',
  end: '2026-05-27',
  format: 'yyyy-MM-dd',
  startTitle: 'Start date',
  endTitle: 'End date',
});

console.log(range.start, range.end);
```

### Embedded Inline & Canvas Mode (`DatePickerSurface`)

Embed a genuine native iOS `UIDatePicker` / Android `DatePicker` directly inside an HTML form (`mode: 'same-layer'`, powered by `@capgo/capacitor-native-surface` Mode B) or render it inside a DOM `<canvas>` with stacked alpha transparency (`mode: 'canvas'`, Mode A). Requires `plugins.DatePicker.nativeSurface: true` in your Capacitor config (see Install):

```ts
import { DatePickerSurface } from '@capgo/capacitor-date-picker';

// Mode B: inline native date picker embedded inside an HTML form container
const inlinePicker = new DatePickerSurface(document.querySelector('#picker-slot')!, {
  mode: 'same-layer',
  pickerMode: 'date',
  style: 'inline',
  date: '2026-05-27',
  theme: 'auto',
  onChange: ({ value }) => console.log('Selected:', value),
});
await inlinePicker.start();

// Mode A: native date picker streamed into a DOM <canvas> with stacked alpha
const canvasPicker = new DatePickerSurface(document.querySelector('canvas#picker-canvas')!, {
  mode: 'canvas',
  pickerMode: 'dateAndTime',
  style: 'wheels',
  alpha: true,
  onChange: ({ value }) => console.log('Canvas selected:', value),
});
await canvasPicker.start();
```

## Platform Notes

- iOS uses `UIDatePicker` with Auto Layout so the picker survives screen rotation.
- Android uses platform `DatePickerDialog` and `TimePickerDialog`; range selection is two native date selections.
- Web uses native browser inputs in a small modal wrapper.
- `minuteStep` is rounded to a platform-supported interval on iOS.

## API

<docgen-index>

* [`present(...)`](#present)
* [`presentRange(...)`](#presentrange)
* [`hide()`](#hide)
* [`getPluginVersion()`](#getpluginversion)
* [`addListener('datePickerChange', ...)`](#addlistenerdatepickerchange-)
* [`removeAllListeners()`](#removealllisteners)
* [Interfaces](#interfaces)
* [Type Aliases](#type-aliases)

</docgen-index>

<docgen-api>
<!--Update the source file JSDoc comments and rerun docgen to update the docs below-->

### present(...)

```typescript
present(options?: DatePickerOptions | undefined) => Promise<DatePickerResult>
```

Present the date picker.

| Param         | Type                                                            |
| ------------- | --------------------------------------------------------------- |
| **`options`** | <code><a href="#datepickeroptions">DatePickerOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#datepickerresult">DatePickerResult</a>&gt;</code>

--------------------


### presentRange(...)

```typescript
presentRange(options?: DatePickerRangeOptions | undefined) => Promise<DatePickerRangeResult>
```

Present a range picker. Native platforms use two native date selections;
web shows start and end controls in one dialog.

| Param         | Type                                                                      |
| ------------- | ------------------------------------------------------------------------- |
| **`options`** | <code><a href="#datepickerrangeoptions">DatePickerRangeOptions</a></code> |

**Returns:** <code>Promise&lt;<a href="#datepickerrangeresult">DatePickerRangeResult</a>&gt;</code>

--------------------


### hide()

```typescript
hide() => Promise<void>
```

Close the currently visible picker, if any.

--------------------


### getPluginVersion()

```typescript
getPluginVersion() => Promise<PluginVersionResult>
```

Returns the platform implementation version marker.

**Returns:** <code>Promise&lt;<a href="#pluginversionresult">PluginVersionResult</a>&gt;</code>

--------------------


### addListener('datePickerChange', ...)

```typescript
addListener(eventName: 'datePickerChange', listenerFunc: (event: DatePickerChangeEvent) => void) => Promise<PluginListenerHandle>
```

Subscribe to selection changes emitted by embedded native `DatePickerSurface` pickers.

| Param              | Type                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------- |
| **`eventName`**    | <code>'datePickerChange'</code>                                                             |
| **`listenerFunc`** | <code>(event: <a href="#datepickerchangeevent">DatePickerChangeEvent</a>) =&gt; void</code> |

**Returns:** <code>Promise&lt;<a href="#pluginlistenerhandle">PluginListenerHandle</a>&gt;</code>

--------------------


### removeAllListeners()

```typescript
removeAllListeners() => Promise<void>
```

Remove all listeners attached to this plugin.

--------------------


### Interfaces


#### DatePickerResult

| Prop        | Type                        | Description                                           |
| ----------- | --------------------------- | ----------------------------------------------------- |
| **`value`** | <code>string \| null</code> | Formatted value. Null means the picker was dismissed. |


#### DatePickerOptions

| Prop          | Type                                                                          | Description                                                   |
| ------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **`min`**     | <code>string</code>                                                           | Minimum selectable value.                                     |
| **`max`**     | <code>string</code>                                                           | Maximum selectable value.                                     |
| **`date`**    | <code>string</code>                                                           | Initial selected value.                                       |
| **`ios`**     | <code><a href="#datepickeriosoptions">DatePickerIosOptions</a></code>         | Platform-specific iOS options override top-level options.     |
| **`android`** | <code><a href="#datepickerandroidoptions">DatePickerAndroidOptions</a></code> | Platform-specific Android options override top-level options. |


#### DatePickerIosOptions

| Prop                    | Type                                                              | Description                                                                                                           | Default               |
| ----------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------- |
| **`style`**             | <code><a href="#datepickeriosstyle">DatePickerIosStyle</a></code> | iOS picker style.                                                                                                     | <code>"inline"</code> |
| **`titleFontColor`**    | <code>string</code>                                               |                                                                                                                       |                       |
| **`titleBgColor`**      | <code>string</code>                                               |                                                                                                                       |                       |
| **`bgColor`**           | <code>string</code>                                               |                                                                                                                       |                       |
| **`fontColor`**         | <code>string</code>                                               | Picker text color on iOS (applied via `UIDatePicker.tintColor` and `UILabel.textColor` in the picker view hierarchy). |                       |
| **`buttonBgColor`**     | <code>string</code>                                               |                                                                                                                       |                       |
| **`buttonFontColor`**   | <code>string</code>                                               |                                                                                                                       |                       |
| **`mergedDateAndTime`** | <code>boolean</code>                                              | Show date and time in one UIDatePicker when possible.                                                                 |                       |


#### DatePickerAndroidOptions

| Prop        | Type                                                        | Description                                               |
| ----------- | ----------------------------------------------------------- | --------------------------------------------------------- |
| **`theme`** | <code><a href="#datepickertheme">DatePickerTheme</a></code> | Android dialog theme resource name or built-in theme key. |


#### DatePickerRangeResult

| Prop        | Type                        | Description                                                 |
| ----------- | --------------------------- | ----------------------------------------------------------- |
| **`start`** | <code>string \| null</code> | Formatted start value. Null means the picker was dismissed. |
| **`end`**   | <code>string \| null</code> | Formatted end value. Null means the picker was dismissed.   |
| **`value`** | <code>string \| null</code> | Convenience "start/end" value when both dates are selected. |


#### DatePickerRangeOptions

| Prop             | Type                | Description                               |
| ---------------- | ------------------- | ----------------------------------------- |
| **`start`**      | <code>string</code> | Initial range start value.                |
| **`end`**        | <code>string</code> | Initial range end value.                  |
| **`startTitle`** | <code>string</code> | Title used while choosing the start date. |
| **`endTitle`**   | <code>string</code> | Title used while choosing the end date.   |


#### PluginVersionResult

| Prop          | Type                |
| ------------- | ------------------- |
| **`version`** | <code>string</code> |


#### PluginListenerHandle

| Prop         | Type                                      |
| ------------ | ----------------------------------------- |
| **`remove`** | <code>() =&gt; Promise&lt;void&gt;</code> |


#### DatePickerChangeEvent

Event payload emitted when an embedded native `DatePickerSurface` selection changes.

| Prop            | Type                | Description                                                   |
| --------------- | ------------------- | ------------------------------------------------------------- |
| **`surfaceId`** | <code>string</code> | Identifier of the surface or inline native view that changed. |
| **`value`**     | <code>string</code> | Formatted selected date/time string.                          |
| **`timestamp`** | <code>number</code> | Unix timestamp in milliseconds for the selected date/time.    |


### Type Aliases


#### DatePickerIosStyle

<code>'wheels' | 'inline' | 'compact' | 'automatic'</code>


#### DatePickerTheme

<code>'light' | 'dark' | 'auto' | string</code>

</docgen-api>
