# tymly-address-picker

[![Tymly Cardscript](https://img.shields.io/badge/tymly-cardscript-blue.svg)](https://tymly.io/)
[![npm (scoped)](https://img.shields.io/npm/v/@wmfs/tymly-address-picker.svg)](https://www.npmjs.com/package/@wmfs/tymly-address-picker)
[![Commitizen friendly](https://img.shields.io/badge/commitizen-friendly-brightgreen.svg)](http://commitizen.github.io/cz-cli/)
[![license](https://img.shields.io/github/license/mashape/apistatus.svg)](https://github.com/wmfs/tymly/blob/master/packages/concrete-paths/LICENSE)

> Tymly gazetteer address picker for the cardscript `Input.Address` element, as a Quasar component

States: search (as you type, or on Enter), results with Official/Temporary tags and UPRN, too many matches,
no matches, search unavailable, validation error, address chosen (with map), manual entry (with a draggable pin),
and a phone layout.

## <a name="install"></a>Install
```bash
$ npm install @wmfs/tymly-address-picker --save
```

## <a name="usage"></a>Usage

This package is a cardscript plugin: it owns everything about `Input.Address`, so the core cardscript packages know nothing about it.

- `lib/plugin`: the schema, builder, validation rules, default values and error summary fields (Node and browser)
- `lib/AddressPicker.vue` (the main export): the Quasar component the builder renders

Register both once at start-up, before any card is processed:

```js
import { registerPlugin } from '@wmfs/cardscript-schema' // or from @wmfs/tymly-cardscript-sdk
import addressPickerPlugin from '@wmfs/tymly-address-picker/lib/plugin'
import TymlyAddressPicker from '@wmfs/tymly-address-picker'

registerPlugin(addressPickerPlugin)

export default {
  components: { TymlyAddressPicker, ... }
}
```

Without `registerPlugin`, cards with `Input.Address` render nothing for it and get no validation or default values.

Then use `Input.Address` in a card template. `@wmfs/cardscript-to-quasar` renders it as `<tymly-address-picker>`:

```json
{ "type": "Input.Address", "id": "selectedUprn" }
```

### Props

| Prop | | |
| --- | --- | --- |
| `config` | required | Resolved settings, made by cardscript-to-quasar from the element |
| `model` | required | Card data. The picker reads it and emits `update` with the values to merge; it never changes it directly |
| `validation` | | `v$.data` from vuelidate |
| `invalidFields` | | Fields that failed on submit, with messages |
| `fieldErrorMessage` | | `(id, { title, ask }) => message`: the host's message for a field's current error. The builder passes the card's `fieldErrorMessage`, so the picker and the error summary say the same thing. The card's wording (`validation.message`, a manual field's `message`, `text.enterField`) reaches the host as validation messages. A postcode's own `message` covers both empty and not a postcode; without one the host words them. The `text` keys `checkThisField`, `checkField` and `postcodeInvalid` are only used by hosts without `fieldErrorMessage` |
| `spacingClass` | | Space above and below the question inside the panel (the cardscript `spacing` class). Set by the builder |
| `execute` | | `async ({ stateMachineName, input, sendResponse }) => ({ status, ctx })`. Defaults to `this.$tymly.executions.execute` (TymlySDK from `@wmfs/tymly-cardscript-sdk`) |
| `mapboxAccessToken` | | For the still map of the chosen address. Defaults to `process.env.MAPBOX_ACCESS_TOKEN`, as `@wmfs/quasar-map-mapbox` uses |

### Layout

The picker uses the host app's shared input layout, like every other input:

- One panel, as a `Container` (`q-card`), with the title, back link and notice inside it. Inside a `Container` the picker's panel loses its background, margin and padding, so it doesn't show twice. This is CSS (`.q-card__section .tap`), so it relies on `Container` rendering a `q-card-section`
- Label, hint and error: the host's `form-group`, `form-label`, `form-hint`, `form-error-message` and `visually-hidden` styles
- 44px bordered `q-input`s. The postcode box has `width: postcode` (`10` and `20` work too)
- Input ids are `cardscript-input-<id>`, so the error summary links to them. The summary lists the address search and the manual entry fields that have rules

### Events

`update (patch)`: values to merge into the card data.

### Element settings

All optional, see the `Input.Address` definition in `@wmfs/cardscript-schema`:
`idPrefix`, `title`, `subtitle`, `placeholder`, `searchEndpoint`, `detailsEndpoint` (`false` to turn off),
`searchFields`, `resultsPerPage`, `tooManyResults`, `searchAsYouType`, `allowGeoLocation`, `showMap`, `markerClick` (`confirm` or `select`), `markerActionLabel`, `markerShape` (`pin` or `dot`), `markerColor`, `selectedMarkerColor`, `showSelectedMarkerLabel`, `markerOutlineColor`, `currentLocationMarkerColor`, `popupActionColor`, `popupActionTextColor`, `popupSecondaryTextColor`,
`allowManualEntry`, `manualEntryTitle`, `manualEntryNotice`, `manualEntryFields`, `onSelectionEndpoint`, `validation`,
`text` (wording, below), `map` (props for the maps: see `@wmfs/quasar-map-mapbox`), `defaultCentre` (`{ latitude, longitude }`,
where the manual pin starts), `staticMapStyle` (Mapbox `owner/style`), `staticMapZoom`, `groupMarkersWithin` (results map: addresses within this many metres always share one pin, default 10, 0 = only the exact same spot; pins that would overlap at the current zoom are grouped too, and split as you zoom in).

The component has no endpoint names, area or wording of its own beyond these English defaults: the cardscript config
(`cardscript-to-quasar`) supplies Tymly's defaults.

### Wording (`text`)

Any key below can be replaced; `{name}` parts are filled in:
`backToSearch`, `optional`, `error`, `location`, `addPinHint`, `addPin`, `useMyLocation`, `stopUsingMyLocation`, `dragPinHint`,
`pinLabel`, `pinAt` ({lat}, {lng}), `movePinToMyLocation`, `removePin`, `locationUnavailable`, `change`, `changeHidden`, `keepAddress`, `keepAddressHidden` ({address}),
`loadingMap`, `mapAlt` ({address}), `uprn`, `maskingNumber`, `dataSource`, `classification`, `status`, `hierarchy`,
`partOf` ({parent}), `aParentProperty`, `propertiesUnder` ({count}, {properties}), `parentOf` ({count}, {properties}),
`property`, `properties`, `details`, `loadingDetails`, `detailsUnavailable`, `tryAgain`, `orSearch`, `search`, `cantFind`,
`searchUnavailable`, `searchUnavailableHint`, `searchUnavailableHintManual`, `tooMany` ({count}, {query}), `tooManyHint`,
`noMatches` ({query}), `noMatchesHint`, `searching`, `address`, `addresses`, `countAddresses` ({count}, {addresses}),
`resultsNearYou` ({results}), `resultsIn` ({results}, {postcode}), `resultsFound` ({results}),
`showingRange` ({first}, {last}, {total}), `hideMap`, `showOnMap`, `mapShowsPage` ({count}, {addresses}),
`selectMarkerChoose`, `selectMarkerSee`, `groupLabel` ({count}), `groupHere` ({count}), `andMore` ({name}, {count}),
`youAreHere`, `close`, `chooseThisAddress`, `chosen`, `scrollForMore`, `chooseTheAddress`, `temporary`, `checkThisField`,
`enterField` ({field}), `checkField` ({field}), `postcodeInvalid`.

### Data written (prefixed with `idPrefix_` when set)

| Key | |
| --- | --- |
| `<id>` | Selected UPRN |
| `addressLabel` | Label of the chosen address |
| `selectedAddress` | `{ uprn, label, line, locality, postcode, status, dataSource, dataSourceLabel, temporary, latitude, longitude, details, ... }` |
| `cannotFindAddress` | `true` when entered by hand |
| `addressLine1`, `addressLine2`, `townOrCity`, `county`, `postcode` (and any other `manualEntryFields`) | Manual entry |
| `latitude`, `longitude` | Pin from manual entry |

The search endpoint is given `{ filter, page, limit, fields?, useGeoLocation?, $GEOLOCATION? }` and should return
`{ totalHits, totalPages, page, results: [{ uprn, label, line, locality, postcode, reference, status, dataSource, dataSourceLabel, temporary, latitude, longitude }] }`.

Once an address is chosen, the details endpoint is given `{ uprn }` and should return
`{ found, maskingNumber, classification: { code, title, path }, status, hierarchy: { parentUprn, parentAddressLabel, siblingCount, childrenCount } }`.
The picker keeps them in `selectedAddress.details` and shows them as on the gazetteer property card.
If they fail or take longer than 15 seconds, it says they aren't available, with a link to try again.

Each result's tag shows `dataSourceLabel` (no tag when it's empty). `temporary` results get the highlighted tag.
`wmfs_addressPickerSearch_1_0` fills these from the gazetteer `data_source`, with labels from
`gazetteer-property-blueprint/shared/address-data-sources.json`.

## <a name="release"></a>Releasing

The plugin uses the `summaryFields` hook, and `registerPlugin` rejects keys it doesn't know. Release
`@wmfs/cardscript-schema` (with `summaryFields`) and `@wmfs/cardscript-to-quasar` before this package,
and update the host's `@wmfs/cardscript-schema` with it, or the host fails when it registers the plugin.

## <a name="test"></a>Testing

```bash
npm test       # the plugin, run through cardscript-to-quasar, cardscript-to-vuelidate and cardscript-extract-defaults
npm run lint   # the plugin only; the .vue file is linted with the app's eslint config
npx -p @wmfs/cardscript-attributes cardscript-check --mode schema --plugin ./lib/plugin   # schema matches the builder
```

## <a name="license"></a>License
[MIT](https://github.com/wmfs/tymly/blob/master/packages/concrete-paths/LICENSE)
