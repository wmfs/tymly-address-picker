// Input.Address: renders the <tymly-address-picker> Vue component (../AddressPicker.vue),
// which searches the gazetteer, shows results, the chosen address and manual entry.
// helpers come from @wmfs/cardscript-to-quasar, so data paths work inside card lists and API lookups.

const addressPickerConfig = require('./address-picker-config')

module.exports = function addressPickerBuilder (definition, options, helpers) {
  const { ComponentBuilder, applyComponentId, applySpacing, applySeparator } = helpers
  const { id, spacing, separator } = definition

  const builder = new ComponentBuilder(definition)
  const div = builder.addTag('div')
  applyComponentId(div, id)

  const dataPath = div.getDataPath()
  const config = addressPickerConfig(definition)

  div
    .addChildTag('tymly-address-picker')
    .addAttribute(':config', toAttribute(config))
    .addAttribute(':model', dataPath)
    .addAttribute(':validation', 'v$.data')
    .addAttribute(':invalid-fields', 'invalidFields')
    .addAttribute('@update', `patch => Object.assign(${dataPath}, patch)`)

  applySpacing({ spacing, source: div })
  applySeparator({ separator, source: div })

  return builder.compile()
}

// JSON is valid JavaScript; escape it so it can sit inside a double-quoted attribute.
function toAttribute (obj) {
  return JSON.stringify(obj)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
}
