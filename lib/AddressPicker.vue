<!--
  Address picker for the cardscript Input.Address element (@wmfs/tymly-address-picker).

  Rendered by cardscript-to-quasar (lib/builders/Input.Address.js), which passes:
    config         resolved settings (see cardscript-to-quasar lib/utils/address-picker-config.js)
    model          the card data the picker reads and writes
    validation     v$.data from vuelidate
    invalidFields  fields that failed on submit, with messages
  Optional:
    fieldErrorMessage  (id, { title, ask }) => message: the host's message for a field's current error,
                   so the picker and the error summary say the same thing
    spacingClass   space above and below the question (cardscript spacing), as other inputs have
    execute        async ({ stateMachineName, input, sendResponse }) => ({ status, ctx }).
                   Defaults to this.$tymly.executions.execute (TymlySDK from @wmfs/tymly-cardscript-sdk).

  It never changes `model` directly: it emits `update` with the values to merge.

  Layout matches the other inputs (sc-35369): one panel like a Container, the host app's shared label,
  hint and error classes (form-group, form-label, form-hint, form-error-message), 44px bordered
  q-inputs. Inside a Container it drops its own panel.

  States follow the "Tymly unified UI" design board: search, results, too many matches,
  no matches, search unavailable, error, address chosen, manual entry, and a phone layout.
-->
<template>
  <q-card
    class="tap no-shadow q-my-md"
    :class="{ 'tap--phone': isPhone, 'tap--error': hasError }"
  >
    <q-card-section>
      <div :class="spacingClass">
        <div class="tap__body">
          <!-- Manual entry: back link, title and notice sit in the question (GOV.UK address pattern) -->
          <template v-if="isManual">
            <a
              href="#"
              class="tap__link tap__back"
              @click.prevent="backToSearch"
            >{{ t('backToSearch') }}</a>

            <fieldset class="tap__fieldset tap__manual">
              <legend class="form-label tap__legend">{{ config.manualEntryTitle }}</legend>

              <div
                v-if="config.manualEntryNotice"
                class="tap__banner tap__banner--change"
              >
                {{ config.manualEntryNotice }}
              </div>

              <div
                v-for="field in config.manualEntryFields"
                :id="`CARDSCRIPT_${field.id}`"
                :key="field.id"
                class="form-group tap__field"
                :class="{ 'form-group--error': fieldError(field.id) }"
              >
                <div class="form-label-row">
                  <label
                    :for="inputId(field.id)"
                    class="form-label"
                  >
                    {{ field.title }}
                    <span
                      v-if="!field.required"
                      class="tap__optional"
                    >{{ t('optional') }}</span>
                  </label>
                </div>
                <div
                  v-if="field.hint"
                  :id="inputId(field.id) + '-hint'"
                  class="form-hint"
                >{{ field.hint }}</div>
                <p
                  v-if="fieldError(field.id)"
                  :id="inputId(field.id) + '-error'"
                  class="form-error-message"
                >
                  <span class="visually-hidden">{{ t('error') }} </span>{{ fieldError(field.id) }}
                </p>
                <q-input
                  :for="inputId(field.id)"
                  :model-value="model[field.id]"
                  outlined
                  dense
                  hide-bottom-space
                  :class="widthClass(field)"
                  :autocomplete="field.autocomplete || 'off'"
                  :aria-invalid="fieldError(field.id) ? 'true' : 'false'"
                  :aria-describedby="describedBy(field)"
                  @update:model-value="v => update({ [field.id]: v || null })"
                  @blur="onFieldBlur(field)"
                />
              </div>

              <div
                v-if="config.showMap"
                class="form-group tap__field"
              >
                <div class="form-label-row">
                  <span class="form-label">
                    {{ t('location') }} <span class="tap__optional">{{ t('optional') }}</span>
                  </span>
                </div>

                <!-- No pin yet: nothing is saved until the user chooses to add one -->
                <template v-if="!hasManualPin">
                  <div class="form-hint">{{ t('addPinHint') }}</div>
                  <div class="tap__row">
                    <q-btn
                      class="tap__quiet-btn"
                      no-caps
                      unelevated
                      :label="t('addPin')"
                      @click="addPin"
                    />
                    <q-btn
                      v-if="config.allowGeoLocation"
                      class="tap__quiet-btn"
                      no-caps
                      unelevated
                      :loading="locating"
                      :label="t('useMyLocation')"
                      @click="pinMyLocation"
                    />
                  </div>
                </template>

                <!-- Pin added: drag it, move it to your location, or remove it -->
                <template v-else>
                  <div class="form-hint">{{ t('dragPinHint') }}</div>
                  <div class="tap__map">
                    <q-map
                      v-bind="config.map || {}"
                      :access-token="mapboxAccessToken"
                      :key="`manual-${manualMapKey}`"
                      :locked="false"
                      :draggable="true"
                      :centre-latitude="manualPin.latitude"
                      :centre-longitude="manualPin.longitude"
                    >
                      <q-map-circle
                        format="LatLon"
                        :latitude="manualPin.latitude"
                        :longitude="manualPin.longitude"
                        :showMarker="true"
                        :shape="config.markerShape"
                        :color="config.markerColor"
                        :outline-color="config.markerOutlineColor"
                        :label="t('pinLabel')"
                        @latitude="v => update({ [keys.latitude]: v })"
                        @longitude="v => update({ [keys.longitude]: v })"
                      />
                    </q-map>
                  </div>
                  <div class="tap__row q-mt-sm">
                    <span
                      class="tap__muted"
                      role="status"
                    >{{ t('pinAt', { lat: formatCoord(model[keys.latitude]), lng: formatCoord(model[keys.longitude]) }) }}</span>
                    <q-btn
                      v-if="config.allowGeoLocation"
                      class="tap__quiet-btn"
                      no-caps
                      unelevated
                      :loading="locating"
                      :label="t('movePinToMyLocation')"
                      @click="pinMyLocation"
                    />
                    <a
                      href="#"
                      class="tap__link"
                      @click.prevent="removePin"
                    >{{ t('removePin') }}</a>
                  </div>
                </template>

                <p
                  v-if="locationError"
                  class="tap__warning q-mt-sm"
                  role="status"
                >{{ locationError }}</p>
              </div>
            </fieldset>
          </template>

          <!-- Address chosen. The title stays above it, as the field's label -->
          <div v-else-if="isSelected">
            <!-- Change sits at the right of the title, where Cancel shows after clicking it -->
            <div
              v-if="config.title"
              class="form-label-row tap__title-row tap__selected-title"
            >
              <span class="form-label">{{ config.title }}</span>
              <a
                href="#"
                class="tap__link tap__change"
                @click.prevent="changeAddress"
              >{{ t('change') }}<span class="visually-hidden"> {{ t('changeHidden') }}</span></a>
            </div>
            <div class="tap__selected-head">
              <div class="tap__selected-text">
                <div class="tap__selected-line">{{ selected.line || selected.label }}</div>
                <div
                  v-if="selected.locality"
                  class="tap__muted"
                >{{ selected.locality }}</div>
              </div>
              <a
                v-if="!config.title"
                href="#"
                class="tap__link tap__change"
                @click.prevent="changeAddress"
              >{{ t('change') }}<span class="visually-hidden"> {{ t('changeHidden') }}</span></a>
            </div>

            <div class="tap__selected-body q-mt-md">
              <div
                v-if="config.showMap && selectedHasPoint && staticMapUrl && !staticMapFailed"
                class="tap__map tap__map--small tap__static-frame"
              >
                <span
                  v-if="!staticMapLoaded"
                  class="tap__static-loading"
                  aria-hidden="true"
                >{{ t('loadingMap') }}</span>
                <img
                  :key="staticMapUrl"
                  :src="staticMapUrl"
                  :alt="t('mapAlt', { address: selected.line || selected.label })"
                  class="tap__static-map"
                  :class="{ 'tap__static-map--loaded': staticMapLoaded }"
                  @load="staticMapLoaded = true"
                  @error="staticMapFailed = true"
                >
                <!-- Same pin as the selected marker on the results map. The map is centred on the address, so its tip sits in the middle -->
                <svg
                  v-if="staticMapLoaded"
                  class="tap__static-pin"
                  viewBox="0 0 30 40"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M15 1.5C7.5 1.5 1.5 7.4 1.5 14.8c0 9.9 13.5 23.7 13.5 23.7s13.5-13.8 13.5-23.7C28.5 7.4 22.5 1.5 15 1.5z"
                    :fill="config.selectedMarkerColor"
                    :stroke="config.markerOutlineColor"
                    stroke-width="2.5"
                  />
                  <circle cx="15" cy="15" r="5.5" :fill="config.markerOutlineColor" />
                </svg>
                <!-- Short label next to the pin, as on the results map. Hidden from screen readers: the heading above says the same -->
                <span
                  v-if="staticMapLoaded && staticPinLabel"
                  class="tap__static-label"
                  aria-hidden="true"
                  :style="{ color: config.selectedMarkerColor, '--tap-halo': config.markerOutlineColor }"
                >{{ staticPinLabel }}</span>
              </div>
              <dl class="tap__summary">
                <div>
                  <dt>{{ t('uprn') }}</dt>
                  <dd class="tap__mono">{{ details && details.maskingNumber ? selected.uprn : (selected.reference || selected.uprn) }}</dd>
                </div>
                <div v-if="details && details.maskingNumber">
                  <dt>{{ t('maskingNumber') }}</dt>
                  <dd class="tap__mono">{{ details.maskingNumber }}</dd>
                </div>
                <div v-if="selected.dataSourceLabel">
                  <dt>{{ t('dataSource') }}</dt>
                  <dd>
                    <span
                      class="tap__tag"
                      :class="selected.temporary ? 'tap__tag--info' : 'tap__tag--grey'"
                    >{{ selected.dataSourceLabel }}</span>
                  </dd>
                </div>
                <div v-if="details && details.classification">
                  <dt>{{ t('classification') }}</dt>
                  <dd>
                    {{ details.classification.title }} <span class="tap__mono tap__muted">({{ details.classification.code }})</span>
                    <span
                      v-if="details.classification.path"
                      class="tap__dd-sub"
                    >{{ details.classification.path }}</span>
                  </dd>
                </div>
                <div v-if="status">
                  <dt>{{ t('status') }}</dt>
                  <dd><span class="tap__tag tap__tag--ok">{{ status }}</span></dd>
                </div>
                <div v-if="hierarchy && hierarchy.parentUprn">
                  <dt>{{ t('hierarchy') }}</dt>
                  <dd>
                    {{ t('partOf', { parent: hierarchy.parentAddressLabel || t('aParentProperty') }) }}
                    <span class="tap__dd-sub"><span class="tap__mono">{{ t('uprn') }} {{ hierarchy.parentUprn }}</span> · {{ t('propertiesUnder', { count: hierarchy.siblingCount, properties: hierarchy.siblingCount === 1 ? t('property') : t('properties') }) }}</span>
                  </dd>
                </div>
                <div v-else-if="hierarchy && hierarchy.childrenCount > 0">
                  <dt>{{ t('hierarchy') }}</dt>
                  <dd>{{ t('parentOf', { count: hierarchy.childrenCount, properties: hierarchy.childrenCount === 1 ? t('property') : t('properties') }) }}</dd>
                </div>
                <div v-if="loadingDetails">
                  <dt class="visually-hidden">{{ t('details') }}</dt>
                  <dd
                    class="tap__muted tap__small"
                    role="status"
                  >{{ t('loadingDetails') }}</dd>
                </div>
                <div v-else-if="!details && detailsUnavailable === selected.uprn">
                  <dt class="visually-hidden">{{ t('details') }}</dt>
                  <dd
                    class="tap__muted tap__small"
                    role="status"
                  >
                    {{ t('detailsUnavailable') }}
                    <a
                      href="#"
                      class="tap__link"
                      @click.prevent="loadDetails(selected, { retry: true })"
                    >{{ t('tryAgain') }}</a>
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <!-- Search -->
          <div v-else>
            <q-btn
              v-if="isPhone && config.allowGeoLocation"
              class="tap__quiet-btn full-width q-mb-md"
              no-caps
              unelevated
              :loading="locating"
              :label="nearMe ? t('stopUsingMyLocation') : t('useMyLocation')"
              :aria-pressed="nearMe ? 'true' : 'false'"
              @click="toggleNearMe"
            />

            <div
              class="form-group"
              :class="{ 'form-group--error': hasError }"
            >
              <div class="form-label-row tap__title-row">
                <label
                  :for="inputId(config.id)"
                  class="form-label"
                >{{ isPhone && config.allowGeoLocation ? t('orSearch') : config.title }}</label>
                <!-- After "Change": back to the chosen address, in the same place as Change -->
                <a
                  v-if="changing && selected"
                  href="#"
                  class="tap__link tap__change"
                  @click.prevent="keepAddress"
                >{{ t('keepAddress') }}<span class="visually-hidden"> {{ t('keepAddressHidden', { address: selected.label }) }}</span></a>
              </div>
              <div
                v-if="config.subtitle"
                :id="inputId(config.id) + '-hint'"
                class="form-hint"
              >{{ config.subtitle }}</div>
              <p
                v-if="hasError"
                :id="inputId(config.id) + '-error'"
                class="form-error-message"
              >
                <span class="visually-hidden">{{ t('error') }} </span>{{ errorMessage }}
              </p>
              <div class="tap__search">
                <q-input
                  :for="inputId(config.id)"
                  :model-value="query"
                  type="search"
                  outlined
                  dense
                  hide-bottom-space
                  class="tap__search-input"
                  autocomplete="off"
                  :placeholder="config.placeholder"
                  :aria-invalid="hasError ? 'true' : 'false'"
                  :aria-describedby="searchDescribedBy"
                  @update:model-value="onType"
                  @keydown.enter.prevent="search(1)"
                />
                <q-btn
                  class="tap__search-btn"
                  no-caps
                  unelevated
                  :loading="searching"
                  :label="t('search')"
                  @click="search(1)"
                />
              </div>
            </div>

            <div
              v-if="!isPhone && (config.allowGeoLocation || (config.allowManualEntry && !hasSearched))"
              class="tap__row q-mt-md"
            >
              <q-btn
                v-if="config.allowGeoLocation"
                class="tap__quiet-btn"
                no-caps
                unelevated
                :loading="locating"
                :label="nearMe ? t('stopUsingMyLocation') : t('useMyLocation')"
                :aria-pressed="nearMe ? 'true' : 'false'"
                @click="toggleNearMe"
              />
              <a
                v-if="config.allowManualEntry && !hasSearched"
                href="#"
                class="tap__link"
                @click.prevent="enterManually"
              >{{ t('cantFind') }}</a>
            </div>

            <p
              v-if="locationError"
              class="tap__warning q-mt-md"
              role="status"
            >{{ locationError }}</p>

            <!-- Search unavailable -->
            <div
              v-if="searchFailed"
              class="tap__banner tap__banner--change q-mt-md"
              role="status"
            >
              <b>{{ t('searchUnavailable') }}</b>
              <div>{{ config.allowManualEntry ? t('searchUnavailableHintManual') : t('searchUnavailableHint') }}</div>
              <q-btn
                class="tap__quiet-btn q-mt-sm"
                no-caps
                unelevated
                :label="t('tryAgain')"
                @click="goToPage(page)"
              />
            </div>

            <!-- Too many matches -->
            <div
              v-else-if="tooMany"
              class="tap__banner tap__banner--change q-mt-md"
              role="status"
            >
              <b>{{ t('tooMany', { count: config.tooManyResults, query: lastQuery }) }}</b>
              <div>{{ t('tooManyHint') }}</div>
            </div>

            <!-- No matches -->
            <div
              v-else-if="hasSearched && totalHits === 0 && !searching"
              class="tap__banner tap__banner--change q-mt-md"
              role="status"
            >
              <b>{{ t('noMatches', { query: lastQuery }) }}</b>
              <div>{{ t('noMatchesHint') }}</div>
            </div>

            <!-- Results -->
            <div
              v-else-if="results.length > 0"
              class="tap__results"
              :class="{ 'tap__results--busy': searching }"
              :aria-busy="searching ? 'true' : 'false'"
            >
              <div class="tap__row tap__results-head q-mt-md">
                <p
                  class="tap__count"
                  role="status"
                >{{ searching ? t('searching') : resultsSummary }}</p>
                <a
                  v-if="config.showMap && resultsWithPoints.length > 0"
                  href="#"
                  class="tap__link tap__small"
                  :aria-expanded="showResultsMap ? 'true' : 'false'"
                  @click.prevent="showResultsMap = !showResultsMap"
                >{{ showResultsMap ? t('hideMap') : t('showOnMap') }}</a>
              </div>

              <p
                v-if="showResultsMap"
                class="tap__muted tap__small q-mt-sm q-mb-none"
              >{{ mapHint }}</p>
              <div
                v-if="showResultsMap"
                class="tap__map q-mt-sm"
              >
                <q-map
                  v-bind="config.map || {}"
                  :access-token="mapboxAccessToken"
                  :key="`results-${page}-${lastQuery}`"
                  :locked="true"
                  :draggable="true"
                  :focus-on="mapFocus"
                  @zoom="mapZoom = $event"
                >
                  <!-- One pin per spot: addresses at the same point (e.g. units in one building) share a pin with a count -->
                  <q-map-circle
                    v-for="g in resultGroups"
                    :key="g.key"
                    format="LatLon"
                    :latitude="g.latitude"
                    :longitude="g.longitude"
                    :showMarker="true"
                    :locked="true"
                    :shape="config.markerShape"
                    :color="config.markerColor"
                    :selected="groupSelected(g)"
                    :selected-color="config.selectedMarkerColor"
                    :selected-label="config.showSelectedMarkerLabel === false ? '' : groupLabel(g)"
                    :outline-color="config.markerOutlineColor"
                    :popup-action-color="config.popupActionColor"
                    :popup-action-text-color="config.popupActionTextColor"
                    :popup-secondary-text-color="config.popupSecondaryTextColor"
                    :marker-label="g.items.length > 1 ? t('groupLabel', { count: g.items.length }) : ''"
                    :hover-label="g.items.length > 1 ? t('groupHere', { count: g.items.length }) : (g.items[0].line || g.items[0].label)"
                    @click="openPanel(g)"
                  />
                  <q-map-circle
                    v-if="nearMe && nearMePosition"
                    format="LatLon"
                    :latitude="nearMePosition.lat"
                    :longitude="nearMePosition.lng"
                    :showMarker="true"
                    :locked="true"
                    :color="config.currentLocationMarkerColor"
                    :outline-color="config.markerOutlineColor"
                    :label="t('youAreHere')"
                  />
                </q-map>
                <!-- Details of the marker the user clicked, in a panel over the left of the map (like Google Maps) -->
                <div
                  v-if="panel"
                  class="tap__map-panel"
                  role="region"
                  :aria-label="panelTitle"
                  :style="panelHeight ? { maxHeight: `${panelHeight}px` } : null"
                >
                  <div class="tap__map-panel-head">
                    <div class="tap__map-panel-title">{{ panelTitle }}</div>
                    <button
                      type="button"
                      class="tap__map-panel-close"
                      :aria-label="t('close')"
                      @click="closePanel"
                    >
                      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
                    </button>
                  </div>
                  <ul
                    ref="panelList"
                    class="tap__map-panel-list"
                    @scroll="checkPanelScroll"
                  >
                    <li
                      v-for="r in panel.items"
                      :key="r.uprn"
                      class="tap__map-panel-item"
                      :class="{ 'tap__map-panel-item--chosen': r.uprn === model[keys.uprn] }"
                    >
                      <div class="tap__map-panel-line">{{ r.line || r.label }}</div>
                      <div
                        v-if="r.locality"
                        class="tap__muted tap__small"
                      >{{ r.locality }}</div>
                      <div class="tap__muted tap__small">
                        {{ t('uprn') }} <span class="tap__mono">{{ r.uprn }}</span>
                        <span
                          v-if="r.dataSourceLabel"
                          class="tap__tag q-ml-xs"
                          :class="r.temporary ? 'tap__tag--info' : 'tap__tag--grey'"
                        >{{ r.dataSourceLabel }}</span>
                      </div>
                      <button
                        type="button"
                        class="tap__map-panel-choose"
                        :style="{ background: config.popupActionColor, color: config.popupActionTextColor }"
                        :aria-label="`${config.markerActionLabel || t('chooseThisAddress')}: ${r.label}`"
                        @click="choosePanelItem(r)"
                      >{{ r.uprn === model[keys.uprn] ? t('chosen') : (config.markerActionLabel || t('chooseThisAddress')) }}</button>
                    </li>
                  </ul>
                  <!-- Says there is more below until the list is scrolled to the end -->
                  <div
                    v-if="panelMore"
                    class="tap__map-panel-more"
                    aria-hidden="true"
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
                    {{ t('scrollForMore') }}
                  </div>
                </div>
              </div>

              <fieldset class="tap__fieldset q-mt-sm">
                <legend class="visually-hidden">{{ t('chooseTheAddress') }}</legend>
                <div class="tap__list">
                  <label
                    v-for="r in results"
                    :key="r.uprn"
                    class="tap__option"
                    :class="{ 'tap__option--selected': r.uprn === model[keys.uprn] }"
                  >
                    <input
                      type="radio"
                      :name="inputId(config.id) + '-choice'"
                      :value="r.uprn"
                      :checked="r.uprn === model[keys.uprn]"
                      @click="choose(r)"
                    >
                    <span class="tap__option-text">
                      <span class="tap__option-line">{{ r.line || r.label }}</span>
                      <span class="tap__option-meta">
                        <template v-if="r.locality">{{ r.locality }} · </template><span class="tap__mono">{{ t('uprn') }} {{ r.uprn }}</span>
                      </span>
                    </span>
                    <span
                      v-if="r.dataSourceLabel"
                      class="tap__tag"
                      :class="r.temporary ? 'tap__tag--info' : 'tap__tag--grey'"
                      :title="r.dataSource"
                    >{{ r.temporary && isPhone ? t('temporary') : r.dataSourceLabel }}</span>
                  </label>
                </div>
              </fieldset>

              <div
                v-if="totalPages > 1"
                class="tap__row q-mt-sm"
              >
                <span class="tap__muted tap__small">{{ t('showingRange', { first: firstShown, last: lastShown, total: totalHits }) }}</span>
                <q-pagination
                  :model-value="page"
                  class="tap__pagination"
                  :max="totalPages"
                  :max-pages="isPhone ? 3 : 5"
                  direction-links
                  boundary-links
                  :disable="searching"
                  @update:model-value="goToPage"
                />
              </div>
            </div>

            <div
              v-if="config.allowManualEntry && (hasSearched || isPhone)"
              class="q-mt-md"
            >
              <a
                href="#"
                class="tap__link"
                @click.prevent="enterManually"
              >{{ t('cantFind') }}</a>
            </div>
          </div>
        </div>
      </div>
    </q-card-section>
  </q-card>
</template>

<script>
import QMap from '@wmfs/quasar-map-mapbox'
import template from 'lodash.template'

// Centre of Great Britain: where the manual entry pin starts when the config has no defaultCentre
// and the user's location isn't known
const DEFAULT_CENTRE = { latitude: 54.0, longitude: -2.5 }

// Pins closer than this on screen (px) overlap, so they share a pin
const GROUP_PIXELS = 28

// Metres per screen pixel at a Mapbox zoom level and latitude
function metresPerPixel (zoom, latitude) {
  return 40075016.686 * Math.cos(Number(latitude) * Math.PI / 180) / (512 * Math.pow(2, Number(zoom)))
}

// Rough distance in metres between two { latitude, longitude } points (fine for a few hundred metres)
function metresApart (a, b) {
  const lat = (Number(a.latitude) + Number(b.latitude)) / 2 * Math.PI / 180
  const dy = (Number(a.latitude) - Number(b.latitude)) * 111320
  const dx = (Number(a.longitude) - Number(b.longitude)) * 111320 * Math.cos(lat)
  return Math.sqrt(dx * dx + dy * dy)
}
const MIN_TYPED_LENGTH = 3
const TYPING_DELAY_MS = 500

export default {
  name: 'TymlyAddressPicker',
  components: {
    QMap,
    QMapCircle: QMap.components.QMapCircle
  },
  props: {
    config: { type: Object, required: true },
    model: { type: Object, required: true },
    validation: { type: Object, default: null },
    invalidFields: { type: Object, default: null },
    execute: { type: Function, default: null },
    // The host's message for a field's current error: (id, { title, ask }) => message.
    // The error summary uses it too, so both say the same thing
    fieldErrorMessage: { type: Function, default: null },
    // Space above and below the question, as other inputs have (cardscript spacing class, e.g. space-py-2)
    spacingClass: { type: String, default: null },
    // Defaults to process.env.MAPBOX_ACCESS_TOKEN, as @wmfs/quasar-map-mapbox uses
    mapboxAccessToken: { type: String, default: null }
  },
  emits: ['update'],
  data () {
    return {
      // Marker whose popup is open: it shows as the selected pin while the user looks at it
      focusedUprn: null,
      mapZoom: null,
      // Marker clicked on the results map: { key, items }, shown in the panel over the map
      panel: null,
      panelHeight: null,
      panelMore: false,
      // Moves the results map so the clicked marker isn't hidden behind the panel
      mapFocus: null,
      query: '',
      lastQuery: '',
      searching: false,
      searchFailed: false,
      hasSearched: false,
      results: [],
      totalHits: 0,
      totalPages: 0,
      page: 1,
      nearMe: false,
      nearMePosition: null,
      showResultsMap: false,
      changing: false,
      locating: false,
      locationError: null,
      manualMapKey: 0,
      typingTimer: null,
      searchCount: 0,
      loadingDetails: false,
      detailsUnavailable: null,
      staticMapFailed: false,
      staticMapLoaded: false
    }
  },
  computed: {
    // The marker drawn as the selected pin: the one being looked at, otherwise the chosen address
    highlightedUprn () {
      return this.focusedUprn || this.model[this.keys.uprn]
    },
    keys () {
      return this.config.keys
    },
    isPhone () {
      return this.$q.screen.lt.sm
    },
    isManual () {
      return this.model[this.keys.cannotFindAddress] === true
    },
    selected () {
      const uprn = this.model[this.keys.uprn]
      if (uprn === null || uprn === undefined || uprn === '') return null
      const stored = this.model[this.keys.selectedAddress]
      if (stored && String(stored.uprn) === String(uprn)) return stored
      // A draft or prefilled card may only have the UPRN and label
      return { uprn: String(uprn), label: this.model[this.keys.addressLabel] || String(uprn) }
    },
    isSelected () {
      return this.selected !== null && !this.changing
    },
    details () {
      return (this.selected && this.selected.details) || null
    },
    hierarchy () {
      return this.details && this.details.hierarchy
    },
    status () {
      return (this.details && this.details.status) || (this.selected && this.selected.status) || null
    },
    // Still image for the chosen address: lighter than a live map, and it's what the design shows
    // Same short label as the selected pin on the results map
    staticPinLabel () {
      if (this.config.showSelectedMarkerLabel === false || !this.selected) return ''
      const text = String(this.selected.line || String(this.selected.label || '').split(',')[0]).trim()
      return text.length > 22 ? text.slice(0, 21).trimEnd() + '…' : text
    },
    staticMapUrl () {
      if (!this.selectedHasPoint) return null
      const token = this.mapboxAccessToken || mapboxToken()
      if (!token) return null
      const { latitude, longitude } = this.selected
      const at = `${longitude},${latitude}`
      // Style (Mapbox "owner/style") and zoom can be set with staticMapStyle and staticMapZoom
      const style = /^[\w-]+\/[\w-]+$/.test(this.config.staticMapStyle || '') ? this.config.staticMapStyle : 'mapbox/streets-v11'
      const zoom = Number(this.config.staticMapZoom) > 0 && Number(this.config.staticMapZoom) <= 22 ? Number(this.config.staticMapZoom) : 16
      return `https://api.mapbox.com/styles/v1/${style}/static/${at},${zoom},0/600x340@2x?access_token=${encodeURIComponent(token)}`
    },
    mapHint () {
      const shown = this.resultsWithPoints.length
      const onPage = this.totalHits > shown
        ? this.t('mapShowsPage', { count: shown, addresses: shown === 1 ? this.t('address') : this.t('addresses') }) + ' '
        : ''
      const action = this.config.markerClick === 'select'
        ? this.t('selectMarkerChoose')
        : this.t('selectMarkerSee')
      return onPage + action
    },
    selectedHasPoint () {
      return this.selected && isNumber(this.selected.latitude) && isNumber(this.selected.longitude)
    },
    tooMany () {
      return this.hasSearched && !this.nearMe && this.totalHits > this.config.tooManyResults
    },
    panelTitle () {
      if (!this.panel) return ''
      const n = this.panel.items.length
      return n > 1 ? this.t('groupHere', { count: n }) : (this.panel.items[0].line || this.panel.items[0].label)
    },
    // Results on this page grouped by spot, so stacked addresses show as one pin with a count
    resultGroups () {
      const groups = new Map()
      // Addresses close enough for their pins to overlap at the map's zoom share one pin with a count,
      // so a pin can't hide another one behind it. Zoom in and they split up. Always grouped:
      // within groupMarkersWithin metres (e.g. units in a building or shops in an arcade)
      const within = Number(this.config.groupMarkersWithin) >= 0 ? Number(this.config.groupMarkersWithin) : 10
      const points = this.resultsWithPoints
      const overlap = (Number(this.mapZoom) > 0 && points.length)
        ? GROUP_PIXELS * metresPerPixel(this.mapZoom, points[0].latitude)
        : 0
      const radius = Math.max(within, overlap)
      for (const r of points) {
        const near = [...groups.values()].find(g => metresApart(g, r) <= radius)
        if (near) {
          near.items.push(r)
          continue
        }
        const key = `${Number(r.latitude).toFixed(6)},${Number(r.longitude).toFixed(6)}`
        groups.set(key, { key, latitude: r.latitude, longitude: r.longitude, items: [r] })
      }
      return [...groups.values()]
    },
    resultsWithPoints () {
      return this.results.filter(r => isNumber(r.latitude) && isNumber(r.longitude))
    },
    firstShown () {
      return (this.page - 1) * this.config.resultsPerPage + 1
    },
    lastShown () {
      return Math.min(this.page * this.config.resultsPerPage, this.totalHits)
    },
    resultsSummary () {
      const n = this.totalHits
      const what = this.t('countAddresses', { count: n, addresses: n === 1 ? this.t('address') : this.t('addresses') })
      if (this.nearMe) return this.t('resultsNearYou', { results: what })
      const postcode = this.results.length && this.results[0].postcode
      if (postcode && normalise(this.lastQuery) === normalise(postcode)) return this.t('resultsIn', { results: what, postcode })
      return this.t('resultsFound', { results: what })
    },
    hasError () {
      const v = this.validation && this.validation[this.config.id]
      return !!(v && v.$error)
    },
    errorMessage () {
      const fromHost = this.hostMessage(this.config.id, { title: this.config.title, ask: 'select' })
      if (fromHost) return fromHost
      const invalid = this.invalidFields && this.invalidFields[this.config.id]
      if (invalid && Array.isArray(invalid.messages) && invalid.messages.length) return invalid.messages.join(' ')
      return this.config.validation.message
    },
    searchDescribedBy () {
      return [
        this.config.subtitle ? this.inputId(this.config.id) + '-hint' : null,
        this.hasError ? this.inputId(this.config.id) + '-error' : null
      ].filter(Boolean).join(' ') || null
    },
    hasManualPin () {
      return isNumber(this.model[this.keys.latitude]) && isNumber(this.model[this.keys.longitude])
    },
    manualPin () {
      if (this.hasManualPin) {
        return { latitude: this.model[this.keys.latitude], longitude: this.model[this.keys.longitude] }
      }
      const geo = this.model.$GEOLOCATION
      if (geo && isNumber(geo.lat) && isNumber(geo.lng)) return { latitude: geo.lat, longitude: geo.lng }
      const centre = this.config.defaultCentre
      if (centre && isNumber(Number(centre.latitude)) && isNumber(Number(centre.longitude))) {
        return { latitude: Number(centre.latitude), longitude: Number(centre.longitude) }
      }
      return DEFAULT_CENTRE
    }
  },
  watch: {
    // Regrouped as the map zooms: an open panel follows the pin its first address is now in
    resultGroups (groups) {
      if (!this.panel) return
      const first = this.panel.items[0]
      const group = first && groups.find(g => g.items.some(r => r.uprn === first.uprn))
      if (!group) return this.clearMapFocus()
      this.panel = { key: group.key, items: group.items }
      this.$nextTick(() => this.checkPanelScroll())
    },
    page () {
      this.focusedUprn = null
      this.panel = null
    },
    lastQuery () {
      this.focusedUprn = null
      this.panel = null
    },
    // Drafts and prefilled cards may have an address without details yet
    'selected.uprn': {
      handler () {
        this.staticMapFailed = false
        this.staticMapLoaded = false
        if (this.selected && !this.details) this.loadDetails(this.selected)
      },
      immediate: true
    }
  },
  mounted () {
    window.addEventListener('resize', this.onResize)
  },
  beforeUnmount () {
    clearTimeout(this.typingTimer)
    window.removeEventListener('resize', this.onResize)
  },
  methods: {
    // Wording: config.text overrides any of DEFAULT_TEXT; {name} placeholders are filled from vars
    t (key, vars = {}) {
      const custom = this.config.text && typeof this.config.text[key] === 'string' ? this.config.text[key] : null
      const text = custom !== null ? custom : (DEFAULT_TEXT[key] || key)
      return text.replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : ''))
    },
    // Same ids as other inputs, so the error summary's links and focusField find them
    inputId (id) {
      return `cardscript-input-${id}`
    },
    hostMessage (id, field) {
      if (typeof this.fieldErrorMessage !== 'function') return null
      try {
        return this.fieldErrorMessage(id, field) || null
      } catch (err) {
        console.log('Address picker could not get the error message for', id, err)
        return null
      }
    },
    // Shared input widths: postcode, 10 or 20 characters ("short" is the old name for postcode)
    widthClass (field) {
      const width = field.width === 'short' ? 'postcode' : String(field.width || '')
      return ['postcode', '10', '20'].includes(width) ? `input-width-${width}` : null
    },
    runExecution (options) {
      if (this.execute) return this.execute(options)
      if (this.$tymly && this.$tymly.executions) return this.$tymly.executions.execute(options)
      throw new Error('Address picker needs an execute prop or this.$tymly (TymlySDK)')
    },
    // markerClick 'select': clicking the marker chooses the address.
    // 'confirm' (default): it shows the address with a button to choose it.
    // The chosen address in a group, if any
    groupHighlighted (group) {
      return group.items.find(r => r.uprn === this.highlightedUprn) || null
    },
    // A group is drawn as the red pin when it holds the chosen address or its panel is open
    groupSelected (group) {
      return (this.panel && this.panel.key === group.key) || this.groupHighlighted(group) !== null
    },
    groupLabel (group) {
      const r = this.groupHighlighted(group)
      const more = group.items.length - 1
      if (!r) return group.items.length > 1 ? this.t('groupLabel', { count: group.items.length }) : (group.items[0].line || group.items[0].label)
      const name = r.line || r.label
      return more > 0 ? this.t('andMore', { name, count: more }) : name
    },
    // Clicking a marker: 'select' chooses a single address straight away; otherwise its details open in the panel
    openPanel (group) {
      if (this.config.markerClick === 'select' && group.items.length === 1) return this.choose(group.items[0])
      this.panel = { key: group.key, items: group.items }
      this.focusedUprn = group.items.length === 1 ? group.items[0].uprn : null
      this.$nextTick(() => {
        this.sizePanel()
        if (this.$refs.panelList) this.$refs.panelList.scrollTop = 0
        this.checkPanelScroll()
        this.focusMarker(group)
      })
    },
    // Centre the marker in the part of the map the panel doesn't cover: to its right, or below it on a phone
    focusMarker (group) {
      const panel = this.$el && this.$el.querySelector('.tap__map-panel')
      const gap = 12
      const base = { longitude: Number(group.longitude), latitude: Number(group.latitude), at: Date.now() }
      if (!panel) return
      this.mapFocus = this.isPhone
        ? { ...base, paddingTop: Math.min(panel.offsetHeight + gap * 2, Math.max(0, (this.panelHeight || 0) - 60)) }
        : { ...base, paddingLeft: panel.offsetWidth + gap * 2 }
    },
    // Keep the panel inside the map itself (not over the Streets / Satellite buttons under it)
    sizePanel () {
      const map = this.$el && this.$el.querySelector('.tap__map .mapboxgl-map')
      this.panelHeight = map ? Math.max(160, map.clientHeight - 24) : null
    },
    onResize () {
      if (!this.panel) return
      this.sizePanel()
      this.checkPanelScroll()
    },
    checkPanelScroll () {
      const list = this.$refs.panelList
      this.panelMore = !!list && list.scrollTop + list.clientHeight < list.scrollHeight - 4
    },
    closePanel () {
      this.panel = null
      this.focusedUprn = null
      this.mapFocus = { at: Date.now() }
    },
    choosePanelItem (result) {
      this.panel = null
      this.focusedUprn = null
      this.choose(result)
    },
    markerProps (result) {
      if (this.config.markerClick === 'select') {
        return { onClick: () => this.choose(result) }
      }
      return {
        label: [result.line || result.label, result.locality],
        popupActionLabel: this.config.markerActionLabel || this.t('chooseThisAddress'),
        onPopupAction: () => this.choose(result),
        // Clicking a marker makes it the red pin and the previous one goes back to blue;
        // closing its popup without choosing goes back to the chosen address
        onClick: () => { this.focusedUprn = result.uprn },
        onPopupClose: () => { if (this.focusedUprn === result.uprn) this.focusedUprn = null }
      }
    },
    update (patch) {
      this.$emit('update', patch)
    },
    onFieldBlur (field) {
      if (field.postcode) {
        const value = this.model[field.id]
        const formatted = formatPostcode(value)
        if (formatted !== value) this.update({ [field.id]: formatted })
      }
      this.touch(field.id)
    },
    touch (id) {
      const v = this.validation && this.validation[id]
      if (v && typeof v.$touch === 'function') v.$touch()
    },
    // The host's message when it has fieldErrorMessage (the card's wording reaches it through the
    // validation messages); the picker's own wording below is only for hosts without it
    fieldError (id) {
      const v = this.validation && this.validation[id]
      if (!v || !v.$error) return null
      const field = this.config.manualEntryFields.find(f => f.id === id)
      const fromHost = this.hostMessage(id, { title: field ? field.title : '', ask: 'enter' })
      if (fromHost) return fromHost
      if (!field) {
        const invalid = this.invalidFields && this.invalidFields[id]
        return invalid && Array.isArray(invalid.messages) && invalid.messages.length ? invalid.messages.join(' ') : this.t('checkThisField')
      }
      const failed = name => v[name] && v[name].$invalid
      if ((failed('required') || failed('requiredIf')) && !this.model[id]) {
        return field.message || this.t('enterField', { field: field.title.toLowerCase() })
      }
      if (failed('postcode')) return this.t('postcodeInvalid')
      return field.message || this.t('checkField', { field: field.title.toLowerCase() })
    },
    describedBy (field) {
      return [
        field.hint ? this.inputId(field.id) + '-hint' : null,
        this.fieldError(field.id) ? this.inputId(field.id) + '-error' : null
      ].filter(Boolean).join(' ') || null
    },
    formatCoord (v) {
      return Number(v).toFixed(5)
    },
    onType (value) {
      this.query = value || ''
      clearTimeout(this.typingTimer)
      if (!this.config.searchAsYouType) return
      if (this.query.trim().length < MIN_TYPED_LENGTH) return
      this.typingTimer = setTimeout(() => this.search(1), TYPING_DELAY_MS)
    },
    async search (page = 1, { nearMe = false, position = null } = {}) {
      clearTimeout(this.typingTimer)

      const query = nearMe ? '' : this.query.trim()
      if (!nearMe && query.length === 0) return

      // Ignore replies to older searches if the user has carried on typing
      const searchId = ++this.searchCount

      this.searching = true
      this.searchFailed = false
      this.nearMe = nearMe
      if (nearMe && position) this.nearMePosition = position

      const input = {
        filter: query,
        page,
        limit: this.config.resultsPerPage
      }
      if (this.config.searchFields) input.fields = this.config.searchFields
      if (nearMe && position) {
        input.useGeoLocation = true
        input.$GEOLOCATION = position
      }

      try {
        const res = await this.runExecution({
          stateMachineName: this.config.searchEndpoint,
          input,
          sendResponse: 'COMPLETE'
        })

        if (searchId !== this.searchCount) return

        if (res.status !== 'SUCCEEDED') throw new Error(`Search ended with status ${res.status}`)

        const ctx = res.ctx || {}
        this.results = Array.isArray(ctx.results) ? ctx.results : []
        this.totalHits = ctx.totalHits || 0
        this.totalPages = ctx.totalPages || 0
        this.page = ctx.page || page
        this.lastQuery = query
        this.hasSearched = true
      } catch (err) {
        if (searchId !== this.searchCount) return
        console.log('Address picker search failed', err)
        this.searchFailed = true
        this.hasSearched = true
        this.results = []
      } finally {
        if (searchId === this.searchCount) this.searching = false
      }
    },
    async getPosition () {
      this.locating = true
      this.locationError = null
      try {
        const position = await getCurrentPosition({ timeout: 10000 })
        return { lat: position.coords.latitude, lng: position.coords.longitude }
      } catch {
        this.locationError = this.t('locationUnavailable')
        return null
      } finally {
        this.locating = false
      }
    },
    async searchNearMe () {
      const position = await this.getPosition()
      if (!position) return
      this.query = ''
      await this.search(1, { nearMe: true, position })
    },
    toggleNearMe () {
      if (this.nearMe) return this.stopNearMe()
      return this.searchNearMe()
    },
    // Back to an empty search, ready to type an address
    stopNearMe () {
      this.searchCount++
      this.searching = false
      this.nearMe = false
      this.nearMePosition = null
      this.hasSearched = false
      this.searchFailed = false
      this.results = []
      this.totalHits = 0
      this.totalPages = 0
      this.page = 1
      this.lastQuery = ''
      this.showResultsMap = false
      this.$nextTick(() => {
        const input = document.getElementById(this.inputId(this.config.id))
        if (input) input.focus()
      })
    },
    // Pages and "Try again" stay in the current mode (near you, or the typed search)
    goToPage (page) {
      if (this.nearMe && this.nearMePosition) {
        return this.search(page, { nearMe: true, position: this.nearMePosition })
      }
      if (!this.query.trim() && this.lastQuery) this.query = this.lastQuery
      return this.search(page)
    },
    // Drops the pin where the map would centre (your location if known, otherwise config.defaultCentre)
    // so the user can drag it to the property
    addPin () {
      const { latitude, longitude } = this.manualPin
      this.locationError = null
      this.update({ [this.keys.latitude]: latitude, [this.keys.longitude]: longitude })
      this.manualMapKey++
    },
    removePin () {
      this.locationError = null
      this.update({ [this.keys.latitude]: null, [this.keys.longitude]: null })
    },
    async pinMyLocation () {
      const position = await this.getPosition()
      if (!position) return
      this.update({ [this.keys.latitude]: position.lat, [this.keys.longitude]: position.lng })
      this.manualMapKey++
    },
    async choose (result) {
      this.changing = false
      this.clearMapFocus()
      // Picking the address that's already chosen just goes back to it
      if (this.selected && String(this.selected.uprn) === String(result.uprn)) return
      this.update({
        [this.keys.uprn]: result.uprn,
        [this.keys.addressLabel]: result.label,
        [this.keys.selectedAddress]: { ...result },
        [this.keys.cannotFindAddress]: false
      })
      this.touch(this.config.id)
      await Promise.all([
        this.loadDetails(result),
        this.runSelectionEndpoint(result)
      ])
    },
    async loadDetails (address, { retry = false } = {}) {
      const endpoint = this.config.detailsEndpoint
      if (!endpoint || !address || this.loadingDetails === address.uprn) return
      if (!retry && this.detailsUnavailable === address.uprn) return

      this.loadingDetails = address.uprn
      this.detailsUnavailable = null
      let available = false
      try {
        const res = await withTimeout(this.runExecution({
          stateMachineName: endpoint,
          input: { uprn: address.uprn },
          sendResponse: 'COMPLETE'
        }), DETAILS_TIMEOUT_MS)

        if (res.status !== 'SUCCEEDED' || !res.ctx) throw new Error(`Details ended with status ${res.status}`)
        available = true

        // found: false means the gazetteer has nothing more to show, which isn't an error
        if (res.ctx.found === false) return

        const details = {
          maskingNumber: res.ctx.maskingNumber || null,
          classification: res.ctx.classification || null,
          status: res.ctx.status || null,
          hierarchy: res.ctx.hierarchy || null
        }
        // Only keep them if the user hasn't picked something else meanwhile
        if (String(this.model[this.keys.uprn]) === String(address.uprn)) {
          const current = this.model[this.keys.selectedAddress] || address
          // A prefilled card may only have the UPRN and label: fill in the rest
          // (position, data source, address lines) from the gazetteer, keeping what's already known
          const fromGazetteer = res.ctx.address || {}
          this.update({
            [this.keys.selectedAddress]: { ...fromGazetteer, ...withoutEmpty(current), details }
          })
        }
      } catch (err) {
        console.log('Address picker could not load property details', endpoint, err)
      } finally {
        if (this.loadingDetails === address.uprn) this.loadingDetails = false
        if (!available) this.detailsUnavailable = address.uprn
      }
    },
    async runSelectionEndpoint (result) {
      const endpoint = this.config.onSelectionEndpoint
      if (!endpoint || !endpoint.name) return

      let input = { ...this.model, uprn: result.uprn }
      if (endpoint.params) {
        input = {}
        for (const [key, value] of Object.entries(endpoint.params)) {
          input[key] = typeof value === 'string'
            ? template(value, { interpolate: /{{([\s\S]+?)}}/g })({ data: { ...this.model, [this.keys.uprn]: result.uprn } }) || null
            : value
        }
      }

      try {
        const res = await this.runExecution({
          stateMachineName: endpoint.name,
          input,
          sendResponse: 'COMPLETE'
        })
        if (res.status === 'SUCCEEDED' && res.ctx) this.update(res.ctx)
      } catch (err) {
        console.log('Address picker selection endpoint failed', endpoint.name, err)
      }
    },
    // Back to the search. If nothing has been searched yet (e.g. a prefilled card),
    // search for the current UPRN so it shows ticked, with the text selected so typing replaces it.
    changeAddress () {
      this.changing = true
      this.clearMapFocus()
      if (!this.hasSearched && this.selected && this.selected.uprn) {
        this.query = String(this.selected.uprn)
        this.search(1)
      }
      this.$nextTick(() => {
        const input = document.getElementById(this.inputId(this.config.id))
        if (input) {
          input.focus()
          input.select()
        }
      })
    },
    // Back to the chosen address without picking another
    keepAddress () {
      this.changing = false
      this.clearMapFocus()
    },
    // Forget the marker being looked at (and its panel), so only the chosen address is drawn red
    clearMapFocus () {
      this.panel = null
      this.focusedUprn = null
    },
    enterManually () {
      this.changing = false
      this.update({
        [this.keys.cannotFindAddress]: true,
        [this.keys.uprn]: null,
        [this.keys.addressLabel]: null,
        [this.keys.selectedAddress]: null
      })
    },
    backToSearch () {
      this.update({ [this.keys.cannotFindAddress]: false })
    }
  }
}

const DETAILS_TIMEOUT_MS = 15000

// Every piece of wording the picker shows. Any can be replaced with the config's text setting (Input.Address "text")
const DEFAULT_TEXT = {
  backToSearch: '‹ Back to address search',
  optional: '(optional)',
  error: 'Error:',
  location: 'Location',
  addPinHint: 'Add a pin to show where the property is.',
  addPin: 'Add a pin on the map',
  useMyLocation: 'Use my current location',
  stopUsingMyLocation: 'Stop using my location',
  dragPinHint: 'Drag the pin to the property.',
  pinLabel: 'Property',
  pinAt: 'Pin at {lat}, {lng}',
  movePinToMyLocation: 'Move pin to my location',
  removePin: 'Remove pin',
  locationUnavailable: 'Your location is not available. Check location is allowed in your browser settings.',
  change: 'Change',
  keepAddress: 'Keep current address',
  keepAddressHidden: '({address})',
  changeHidden: 'address',
  loadingMap: 'Loading map…',
  mapAlt: 'Map showing {address}',
  uprn: 'UPRN',
  maskingNumber: 'Masking number',
  dataSource: 'Data source',
  classification: 'Classification',
  status: 'Status',
  hierarchy: 'Hierarchy',
  partOf: 'Part of {parent}',
  aParentProperty: 'a parent property',
  propertiesUnder: '{count} {properties} under it',
  parentOf: 'Parent of {count} {properties}',
  property: 'property',
  properties: 'properties',
  details: 'Details',
  loadingDetails: 'Loading property details…',
  detailsUnavailable: 'Property details aren\'t available right now.',
  tryAgain: 'Try again',
  orSearch: 'Or search for the address',
  search: 'Search',
  cantFind: 'I can\'t find the address',
  searchUnavailable: 'Search is unavailable',
  searchUnavailableHint: 'Try again in a moment.',
  searchUnavailableHintManual: 'Try again in a moment, or enter the address by hand.',
  tooMany: 'More than {count} addresses match "{query}"',
  tooManyHint: 'Add more of the address, for example a full postcode, a street name or a building number.',
  noMatches: 'No addresses match "{query}"',
  noMatchesHint: 'Check the spelling, or try a postcode, street name or UPRN.',
  searching: 'Searching…',
  address: 'address',
  addresses: 'addresses',
  countAddresses: '{count} {addresses}',
  resultsNearYou: '{results} near you',
  resultsIn: '{results} in {postcode}',
  resultsFound: '{results} found',
  showingRange: 'Showing {first} to {last} of {total}. Or add a building number to narrow it down.',
  hideMap: 'Hide map',
  showOnMap: 'Show on map',
  mapShowsPage: 'The map shows the {count} {addresses} on this page.',
  selectMarkerChoose: 'Select a marker to choose that address.',
  selectMarkerSee: 'Select a marker to see the address.',
  groupLabel: '{count} addresses',
  groupHere: '{count} addresses here',
  andMore: '{name} and {count} more',
  youAreHere: 'You are here',
  close: 'Close',
  chooseThisAddress: 'Choose this address',
  chosen: 'Chosen',
  scrollForMore: 'Scroll for more',
  chooseTheAddress: 'Choose the address',
  temporary: 'Temporary',
  checkThisField: 'Check this field',
  enterField: 'Enter {field}',
  checkField: 'Check {field}',
  postcodeInvalid: 'Enter a real postcode, like SW1A 1AA'
}

// "sw1a  1aa" -> "SW1A 1AA". Anything that isn't postcode-shaped is left in capitals for validation to flag.
function formatPostcode (value) {
  if (typeof value !== 'string') return value
  const compact = value.replace(/\s+/g, '').toUpperCase()
  if (!compact) return null
  return /^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$/.test(compact)
    ? `${compact.slice(0, -3)} ${compact.slice(-3)}`
    : compact
}

function withTimeout (promise, ms) {
  let timer
  return Promise.race([
    promise,
    new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`No answer after ${ms / 1000} seconds`)), ms)
    })
  ]).finally(() => clearTimeout(timer))
}

function mapboxToken () {
  try {
    return process.env.MAPBOX_ACCESS_TOKEN || null
  } catch {
    return null
  }
}

function getCurrentPosition (options) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return reject(new Error('Geolocation is not supported'))
    navigator.geolocation.getCurrentPosition(resolve, reject, options)
  })
}

function withoutEmpty (obj) {
  return Object.fromEntries(Object.entries(obj || {}).filter(([, v]) => v !== null && v !== undefined && v !== ''))
}

function isNumber (v) {
  return typeof v === 'number' && Number.isFinite(v)
}

function normalise (s) {
  return String(s || '').replace(/\s/g, '').toUpperCase()
}
</script>

<style scoped>
.tap {
  --tap-ink: #0b0c0c;
  --tap-ink-2: #505a5f;
  --tap-ink-3: #626a6e;
  --tap-line: #dedcd7;
  --tap-panel: #ffffff;
  --tap-link: #1d70b8;
  --tap-link-hover: #003078;
  --tap-accent: var(--q-primary);
  --tap-accent-soft: #e8f1f8;
  --tap-danger: #d4351c;
  --tap-danger-ink: #aa2a16;
  --tap-warn-soft: #fff4dc;
  --tap-warn: #8a5300;
  --tap-ok-soft: #e7f3ec;
  --tap-ok: #005a30;
  --tap-neutral-soft: #efeeea;
  --tap-focus: #ffdd00;
  color: var(--tap-ink);
}

/* One panel, as a Container (q-card no-shadow q-my-md, q-card-section). The label, hint, error and
   input styles are the host app's shared ones (form-group, form-label, form-hint, form-error-message) */

/* Inside a Container: the Container is the panel */
.q-card__section .tap { margin: 0; background: transparent; box-shadow: none; }
.q-card__section .tap > .q-card__section { padding: 0; }

/* No line under the question: the panel shows where it ends, as for other inputs */
.tap__body {
  display: flex;
  flex-direction: column;
}

.tap__manual { margin-top: var(--space-4, 16px); }
.tap__legend { display: block; padding: 0; margin-bottom: var(--space-4, 16px); }
.tap__manual .tap__banner { margin-bottom: var(--space-4, 16px); }
.tap__field + .tap__field { margin-top: var(--space-4, 16px); }
.tap__optional { font-weight: 400; color: var(--tap-ink-2); }

/* Search box with the Search button joined to its right */
.tap__search { display: flex; margin-top: var(--space-1, 4px); }
.tap__search-input { flex: 1; min-width: 0; }
.tap__search-input :deep(.q-field__control),
.tap__search-input :deep(.q-field__control:before) {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}
.tap__search-btn {
  min-height: var(--touch-target, 44px);
  border: 2px solid var(--colour-border-input, var(--tap-ink));
  border-left: 0;
  border-radius: 0 var(--radius-input, 0) var(--radius-input, 0) 0;
  background: var(--tap-neutral-soft);
  color: var(--tap-ink);
  font-weight: 600;
}
.form-group--error .tap__search-btn { border-color: var(--colour-danger, var(--tap-danger)); }

.tap__quiet-btn {
  background: var(--tap-neutral-soft);
  color: var(--tap-ink);
  font-weight: 600;
  min-height: 40px;
}

.tap__row { display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center; }
.tap__results-head { align-items: baseline; }
.tap__results-head .tap__link { margin-left: auto; }
.tap__count { margin: 0; font-weight: 700; }
.tap__muted { color: var(--tap-ink-2); }
.tap__small { font-size: 14px; }
.tap__mono { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace; }

.tap__link { color: var(--tap-link); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.tap__link:hover { color: var(--tap-link-hover); }
.tap__link:focus { outline: none; background: var(--tap-focus); color: var(--tap-ink); box-shadow: 0 4px 0 var(--tap-ink); text-decoration: none; }
.tap__back { font-size: 15px; }
.tap__change { margin-left: auto; font-weight: 600; }

.tap__banner {
  border-left: 5px solid var(--tap-warn);
  background: var(--tap-warn-soft);
  padding: 12px 16px;
}
.tap__banner b { display: block; margin-bottom: 2px; }
.tap__warning { margin: 0; color: var(--tap-warn); font-weight: 600; }

.tap__fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
.tap__list { border: 1px solid var(--tap-line); border-radius: 10px; overflow: hidden; }
.tap__option {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 11px 14px;
  cursor: pointer;
  background: var(--tap-panel);
}
.tap__option + .tap__option { border-top: 1px solid var(--tap-line); }
.tap__option:hover { background: #fafaf8; }
.tap__option--selected,
.tap__option--selected:hover { background: var(--tap-accent-soft); box-shadow: inset 4px 0 0 var(--tap-accent); }
.tap__option input { width: 22px; height: 22px; margin: 1px 0 0; accent-color: var(--tap-ink); flex: none; }
.tap__option-text { min-width: 0; flex: 1; }
.tap__option-line { display: block; font-weight: 600; }
.tap__option-meta { display: block; color: var(--tap-ink-3); font-size: 13px; }

.tap__tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}
.tap__tag--grey { background: var(--tap-neutral-soft); color: var(--tap-ink-2); }
.tap__tag--info { background: var(--tap-accent-soft); color: var(--tap-accent); }
.tap__tag--ok { background: var(--tap-ok-soft); color: var(--tap-ok); }

.tap__selected-head { display: flex; align-items: flex-start; gap: 12px; }
.tap__selected-title { margin-bottom: 12px; }
.tap__title-row { display: flex; align-items: baseline; gap: 12px; }
.tap__selected-text { min-width: 0; }
.tap__selected-line { font-weight: 700; font-size: 19px; margin-bottom: 2px; }
.tap__selected-body { display: flex; flex-wrap: wrap; gap: 16px; }
.tap__selected-body .tap__map { flex: 1 1 260px; }
.tap__summary { flex: 1 1 260px; margin: 0; }
.tap__summary > div {
  display: grid;
  grid-template-columns: 110px 1fr;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid var(--tap-line);
}
.tap__summary dt { font-weight: 700; }
.tap__summary dd { margin: 0; }
.tap__dd-sub { display: block; color: var(--tap-ink-3); font-size: 13px; }

.tap__map { position: relative; border-radius: 10px; overflow: hidden; }
.tap__map-panel {
  position: absolute; z-index: 2; left: 12px; top: 12px; width: min(320px, calc(100% - 24px)); max-height: calc(100% - 72px);
  display: flex; flex-direction: column; background: var(--tap-panel); border-radius: 8px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25); overflow: hidden;
}
.tap__map-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 12px 12px 16px; border-bottom: 1px solid var(--tap-line); }
.tap__map-panel-title { font-weight: 700; font-size: 17px; }
.tap__map-panel-close { flex: 0 0 auto; width: 36px; height: 36px; display: grid; place-items: center; border: 0; border-radius: 50%; background: transparent; color: var(--tap-ink); cursor: pointer; }
.tap__map-panel-close:hover { background: var(--tap-neutral-soft); }
.tap__map-panel-close:focus-visible, .tap__map-panel-choose:focus-visible { outline: 3px solid var(--tap-focus); outline-offset: 0; }
.tap__map-panel-list { list-style: none; margin: 0; padding: 0; overflow-y: auto; }
.tap__map-panel-item { padding: 10px 16px; border-top: 1px solid var(--tap-line); display: flex; flex-direction: column; gap: 2px; }
.tap__map-panel-item:first-child { border-top: 0; }
.tap__map-panel-item--chosen { background: var(--tap-accent-soft); }
.tap__map-panel-line { font-weight: 700; }
.tap__map-panel-choose { margin-top: 6px; min-height: 36px; border: 0; border-radius: 4px; font: inherit; font-weight: 600; cursor: pointer; box-shadow: 0 2px 0 rgba(0, 0, 0, 0.3); }
.tap__map-panel-more {
  display: flex; align-items: center; justify-content: center; gap: 6px; padding: 6px; font-size: 13px; font-weight: 600; color: var(--tap-ink-2, #505a5f);
  border-top: 1px solid var(--tap-line); background: var(--tap-panel); box-shadow: 0 -8px 12px -6px rgba(0, 0, 0, 0.15);
}
.tap--phone .tap__map-panel { left: 0; right: 0; width: auto; border-radius: 8px; }
/* Keeps the map's space while the image loads (600 x 340) */
.tap__static-frame {
  position: relative;
  aspect-ratio: 600 / 340;
  background: var(--tap-neutral-soft);
  border: 1px solid var(--tap-line);
  border-radius: 10px;
}
.tap__static-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--tap-ink-2);
  font-size: 13px;
}
.tap__static-map { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 0.2s; }
.tap__static-map--loaded { opacity: 1; }
.tap__static-pin { position: absolute; left: 50%; bottom: 50%; width: 30px; height: 40px; transform: translateX(-50%); pointer-events: none; }
.tap__static-label {
  position: absolute; left: calc(50% + 18px); bottom: calc(50% + 14px); max-width: calc(50% - 24px);
  font-size: 14px; font-weight: 600; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none;
  text-shadow: -2px 0 var(--tap-halo, #fff), 2px 0 var(--tap-halo, #fff), 0 -2px var(--tap-halo, #fff), 0 2px var(--tap-halo, #fff),
    -1px -1px var(--tap-halo, #fff), 1px 1px var(--tap-halo, #fff), -1px 1px var(--tap-halo, #fff), 1px -1px var(--tap-halo, #fff);
}
.tap__results { transition: opacity 0.15s; }
.tap__results--busy { opacity: 0.5; pointer-events: none; }
.tap__map :deep(.q-card) { margin-bottom: 0; }

.tap__pagination { margin-left: auto; }
.tap--phone .tap__pagination { margin-left: 0; }

</style>
