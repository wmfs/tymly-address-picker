/* eslint-env mocha */

// The Input.Address plugin run through the core cardscript packages, as the app does.
// These tests moved here from cardscript-to-quasar, cardscript-to-vuelidate and cardscript-extract-defaults.

const { expect } = require('chai')
const { registerPlugin, unregisterPlugin, validateForm } = require('@wmfs/cardscript-schema')
const cardscriptToQuasar = require('@wmfs/cardscript-to-quasar')
const converter = require('@wmfs/cardscript-to-vuelidate')
const extractDefaults = require('@wmfs/cardscript-extract-defaults')
const plugin = require('./../lib/plugin')

const card = element => ({ type: 'AdaptiveCard', version: '1.0', body: [element] })

describe('Input.Address plugin', () => {
  before(() => registerPlugin(plugin))
  after(() => unregisterPlugin(plugin.name))

  describe('builder', () => {
    it('renders the address picker component with its settings', () => {
      const { template } = cardscriptToQuasar(card({ type: 'Input.Address', id: 'selectedUprn', title: 'Where is the property?' }))
      expect(template).to.contain('id="CARDSCRIPT_selectedUprn"')
      expect(template).to.contain('<tymly-address-picker')
      expect(template).to.contain(':model="data"')
      expect(template).to.contain('@update="patch => Object.assign(data, patch)"')
      expect(template).to.contain('&quot;title&quot;:&quot;Where is the property?&quot;')
      expect(template).to.not.contain('"title"')
    })

    it('wraps the picker in showWhen', () => {
      const { template } = cardscriptToQuasar(card({ type: 'Input.Address', id: 'uprn', showWhen: 'data.isReady === true' }))
      expect(template).to.contain('<template v-if="data.isReady === true">')
    })
  })

  describe('validation', () => {
    it('requires an address unless the user enters it by hand', () => {
      const [vuelidate, messages] = converter(card({ id: 'selectedUprn', type: 'Input.Address' }))
      expect(vuelidate.selectedUprn.requiredIf.$validator).to.be.a('function')
      expect(vuelidate.addressLine1.requiredIf.$validator).to.be.a('function')
      expect(vuelidate.postcode.requiredIf.$validator).to.be.a('function')
      expect(vuelidate.postcode.postcode.$validator).to.be.a('function')
      expect(vuelidate.addressLine2).to.eql(undefined)
      expect(messages.selectedUprn).to.eql('Choose an address, or select "I can\'t find the address"')
      expect(messages.addressLine1).to.eql('Enter address line 1')
    })

    it('prefixes the manual entry fields with idPrefix', () => {
      const [vuelidate] = converter(card({ id: 'home_selectedUprn', idPrefix: 'home', type: 'Input.Address' }))
      expect(vuelidate.home_addressLine1.requiredIf.$validator).to.be.a('function')
      expect(vuelidate.addressLine1).to.eql(undefined)
    })

    it('is required outright when manual entry is off', () => {
      const [vuelidate, messages] = converter(card({ id: 'uprn', type: 'Input.Address', allowManualEntry: false }))
      expect(vuelidate.uprn.required.$validator).to.be.a('function')
      expect(vuelidate.addressLine1).to.eql(undefined)
      expect(messages.uprn).to.eql('Choose an address')
    })

    it('can be made optional', () => {
      const [vuelidate] = converter(card({ id: 'uprn', type: 'Input.Address', validation: { required: false } }))
      expect(vuelidate.uprn).to.eql(undefined)
      expect(vuelidate.addressLine1).to.eql(undefined)
    })
  })

  describe('defaults', () => {
    it('starts every value the picker writes', async () => {
      const { rootView } = await extractDefaults(card({ type: 'Input.Address', id: 'inputAddress' }))
      expect(rootView).to.include({
        inputAddress: null,
        addressLabel: null,
        selectedAddress: null,
        cannotFindAddress: false,
        latitude: null,
        longitude: null,
        addressLine1: null,
        addressLine2: null,
        townOrCity: null,
        county: null,
        postcode: null
      })
    })
  })

  describe('schema', () => {
    it('validates Input.Address once registered', () => {
      expect(validateForm(card({ type: 'Input.Address', id: 'uprn', showWhen: 'data.x' })).elementsValid).to.equal(true)
      const result = validateForm(card({ type: 'Input.Address', id: 'uprn', title: 3 }))
      expect(result.errors.map(e => `${e.property} ${e.message}`)).to.include('instance.body[0].title is not of a type(s) string')
    })
  })
})
