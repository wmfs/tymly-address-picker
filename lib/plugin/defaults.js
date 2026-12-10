// Starting values for everything Input.Address writes to the card data.

const addressPickerConfig = require('./address-picker-config')

module.exports = function addressPickerDefaults (element) {
  const { keys, manualEntryFields } = addressPickerConfig(element)
  const values = {
    [keys.uprn]: null,
    [keys.addressLabel]: null,
    [keys.selectedAddress]: null,
    [keys.cannotFindAddress]: false,
    [keys.latitude]: null,
    [keys.longitude]: null
  }
  for (const field of manualEntryFields) values[field.id] = null
  return values
}
