// Validation rules for Input.Address. The picker writes several values, so the rules cover the
// selected UPRN and, when the user enters the address by hand, the manual entry fields.

const addressPickerConfig = require('./address-picker-config')

module.exports = function addressPickerValidation (element) {
  const { keys, validation, allowManualEntry, manualEntryFields, text } = addressPickerConfig(element)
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
    const message = fieldMessage(field, text)
    if (message) messages[field.id] = message
  }
  return { rules, messages }
}

// The host shows these messages above the field and in the error summary, so the card's wording
// (field message, text.enterField) is used in both. A message covers every error on its field, so a
// postcode only gets one when the card sets it: otherwise the host says "Enter postcode" when it's
// empty and "Enter a real postcode" when it isn't one.
function fieldMessage (field, text) {
  if (typeof field.message === 'string' && field.message.trim()) return field.message.trim()
  if (field.postcode || !field.required) return null
  const template = text.enterField || 'Enter {field}'
  return template.replace(/\{field\}/g, field.title.toLowerCase())
}
