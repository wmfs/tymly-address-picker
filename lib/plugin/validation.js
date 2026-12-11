// Validation rules for Input.Address. The picker writes several values, so the rules cover the
// selected UPRN and, when the user enters the address by hand, the manual entry fields.

const addressPickerConfig = require('./address-picker-config')

module.exports = function addressPickerValidation (element) {
  const { keys, validation, allowManualEntry, manualEntryFields } = addressPickerConfig(element)
  const rules = {}
  const messages = {}
  if (!validation.required && !validation.requiredIf) return { rules, messages }

  const notManual = `data.${keys.cannotFindAddress} !== true`
  const isManual = `data.${keys.cannotFindAddress} === true`
  const when = condition => validation.requiredIf ? `${condition} && (${validation.requiredIf})` : condition

  if (allowManualEntry) rules[element.id] = { requiredIf: when(notManual) }
  else if (validation.requiredIf) rules[element.id] = { requiredIf: validation.requiredIf }
  else rules[element.id] = { required: true }
  messages[element.id] = validation.message

  for (const field of manualEntryFields) {
    if (!field.required && !field.postcode) continue
    rules[field.id] = {}
    if (field.required) rules[field.id].requiredIf = when(isManual)
    if (field.postcode) rules[field.id].postcode = true
    if (field.required && !field.postcode) messages[field.id] = field.message || `Enter ${field.title.toLowerCase()}`
  }
  return { rules, messages }
}
