// The inputs Input.Address validates, in order, for the error summary at the top of the card
// (cardscript-to-quasar): the address search, then the manual entry fields with rules.
// Only fields in error show, so the summary lists the search or the manual fields, never both.

const addressPickerConfig = require('./address-picker-config')

module.exports = function addressPickerSummaryFields (element) {
  const { id, title, manualEntryFields } = addressPickerConfig(element)
  return [
    { id, title, ask: 'select' },
    ...manualEntryFields
      .filter(field => field.required || field.postcode)
      .map(field => ({ id: field.id, title: field.title, ask: 'enter' }))
  ]
}
