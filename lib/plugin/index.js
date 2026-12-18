// Cardscript plugin for Input.Address (sc-34960). Register it once at start-up, before cards are processed:
//
//   const { registerPlugin } = require('@wmfs/cardscript-schema')
//   registerPlugin(require('@wmfs/tymly-address-picker/lib/plugin'))
//
// and register the <tymly-address-picker> Vue component (the package's main export) with the app.

module.exports = {
  name: '@wmfs/tymly-address-picker',
  elements: {
    'Input.Address': {
      schema: require('./schema.json'),
      builder: require('./builder'),
      defaults: require('./defaults'),
      validation: require('./validation'),
      summaryFields: require('./summary-fields'),
      component: 'tymly-address-picker'
    }
  }
}

module.exports.addressPickerConfig = require('./address-picker-config')
